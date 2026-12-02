import { Router } from 'express';
import { z } from 'zod';
import { OdometerSource, Prisma, Role, ServiceStatus, TimelineEventType } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireManager } from '../middleware/auth';
import { isServiceRecordOverdue } from '../lib/dueEngine';

const router = Router();

const createRecordSchema = z.object({
  vehicleId: z.string().uuid('Valid vehicleId is required'),
  description: z.string().trim().min(3, 'Description must be at least 3 characters').max(500),
  technicianIds: z.array(z.string().uuid()).optional(),
});

const updateDescriptionSchema = z.object({
  description: z.string().trim().min(3, 'Description must be at least 3 characters').max(500),
});

const addNoteSchema = z.object({
  note: z.string().trim().min(1, 'Note cannot be empty').max(1000),
});

const assignTechSchema = z.object({
  technicianId: z.string().uuid('Valid technicianId is required'),
});

const transitionSchema = z.object({
  targetStatus: z.nativeEnum(ServiceStatus),
  scheduledDate: z.string().optional(),
  technicianIds: z.array(z.string().uuid()).optional(),
  completedOdometer: z.number().int().min(0).optional(),
  note: z.string().trim().max(500).optional(),
});

const ALLOWED_TRANSITIONS: Record<ServiceStatus, ServiceStatus[]> = {
  [ServiceStatus.DUE]: [ServiceStatus.BOOKED],
  [ServiceStatus.BOOKED]: [ServiceStatus.IN_SERVICE],
  [ServiceStatus.IN_SERVICE]: [ServiceStatus.COMPLETED],
  [ServiceStatus.COMPLETED]: [],
};

async function canAccessRecord(recordId: string, userId: string, role: Role): Promise<boolean> {
  if (role === Role.FLEET_MANAGER) return true;
  const assignment = await prisma.serviceAssignment.findUnique({
    where: {
      serviceRecordId_technicianId: {
        serviceRecordId: recordId,
        technicianId: userId,
      },
    },
  });
  return Boolean(assignment);
}

// Server-side search, filter, sort, and pagination (Goal 6)
router.get('/', requireAuth, async (req, res) => {
  const user = req.user!;
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const vehicleId = typeof req.query.vehicleId === 'string' && req.query.vehicleId ? req.query.vehicleId : undefined;
  const statusParam = typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined;
  const technicianId =
    typeof req.query.technicianId === 'string' && req.query.technicianId ? req.query.technicianId : undefined;

  const sortBy =
    req.query.sortBy === 'scheduledDate' || req.query.sortBy === 'status' || req.query.sortBy === 'updatedAt'
      ? req.query.sortBy
      : 'updatedAt';
  const sortOrder: Prisma.SortOrder = req.query.sortOrder === 'asc' ? 'asc' : 'desc';

  const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
  const pageSize = Math.min(50, Math.max(1, parseInt(String(req.query.pageSize || '10'), 10) || 10));

  const where: Prisma.ServiceRecordWhereInput = {};

  if (user.role === Role.TECHNICIAN) {
    where.assignments = { some: { technicianId: user.id } };
  } else if (technicianId) {
    where.assignments = { some: { technicianId } };
  }

  if (vehicleId) {
    where.vehicleId = vehicleId;
  }

  if (statusParam && Object.values(ServiceStatus).includes(statusParam as ServiceStatus)) {
    where.status = statusParam as ServiceStatus;
  }

  if (search) {
    where.OR = [
      { description: { contains: search, mode: 'insensitive' } },
      { vehicle: { registrationNumber: { contains: search, mode: 'insensitive' } } },
    ];
  }

  const orderBy: Prisma.ServiceRecordOrderByWithRelationInput =
    sortBy === 'scheduledDate'
      ? { scheduledDate: sortOrder }
      : sortBy === 'status'
      ? { status: sortOrder }
      : { updatedAt: sortOrder };

  const [total, records] = await Promise.all([
    prisma.serviceRecord.count({ where }),
    prisma.serviceRecord.findMany({
      where,
      include: {
        vehicle: {
          select: {
            id: true,
            registrationNumber: true,
            make: true,
            model: true,
            currentOdometer: true,
            gracePeriodDays: true,
            isArchived: true,
          },
        },
        assignments: {
          include: { technician: { select: { id: true, name: true, email: true } } },
        },
        createdBy: { select: { id: true, name: true } },
      },
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const now = new Date();
  const enriched = records.map((r) => ({
    ...r,
    isOverdue: isServiceRecordOverdue(r, r.vehicle.gracePeriodDays, now),
  }));

  res.json({
    records: enriched,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  });
});

// Create service record (Fleet Manager only)
router.post('/', requireAuth, requireManager, async (req, res) => {
  const parsed = createRecordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid service record payload' });
    return;
  }

  const vehicle = await prisma.vehicle.findUnique({ where: { id: parsed.data.vehicleId } });
  if (!vehicle) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }

  const techIds = Array.from(new Set(parsed.data.technicianIds ?? []));
  let techs: { id: string; name: string; email: string }[] = [];
  if (techIds.length > 0) {
    techs = await prisma.user.findMany({
      where: { id: { in: techIds }, role: Role.TECHNICIAN },
      select: { id: true, name: true, email: true },
    });
    if (techs.length !== techIds.length) {
      res.status(400).json({ error: 'One or more selected users are not valid technicians.' });
      return;
    }
  }

  const record = await prisma.$transaction(async (tx) => {
    const created = await tx.serviceRecord.create({
      data: {
        vehicleId: vehicle.id,
        description: parsed.data.description,
        status: ServiceStatus.DUE,
        dueDate: new Date(),
        createdById: req.user!.id,
      },
    });

    await tx.serviceTimelineEvent.create({
      data: {
        serviceRecordId: created.id,
        actorId: req.user!.id,
        eventType: TimelineEventType.CREATED,
        newValue: ServiceStatus.DUE,
        note: `Created service record for ${vehicle.registrationNumber}`,
      },
    });

    for (const tech of techs) {
      await tx.serviceAssignment.create({
        data: {
          serviceRecordId: created.id,
          technicianId: tech.id,
          assignedById: req.user!.id,
        },
      });
      await tx.serviceTimelineEvent.create({
        data: {
          serviceRecordId: created.id,
          actorId: req.user!.id,
          eventType: TimelineEventType.TECHNICIAN_ASSIGNED,
          newValue: `${tech.name} (${tech.email})`,
        },
      });
    }

    return created;
  });

  res.status(201).json({ record });
});

// Get service record detail + immutable timeline
router.get('/:id', requireAuth, async (req, res) => {
  const recordId = String(req.params.id);
  const allowed = await canAccessRecord(recordId, req.user!.id, req.user!.role);
  if (!allowed) {
    res.status(403).json({ error: 'Forbidden: You are not assigned to this service record.' });
    return;
  }

  const record = await prisma.serviceRecord.findUnique({
    where: { id: recordId },
    include: {
      vehicle: true,
      createdBy: { select: { id: true, name: true, email: true } },
      assignments: {
        include: {
          technician: { select: { id: true, name: true, email: true } },
          assignedBy: { select: { id: true, name: true } },
        },
        orderBy: { assignedAt: 'asc' },
      },
      timelineEvents: {
        include: { actor: { select: { id: true, name: true, role: true } } },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!record) {
    res.status(404).json({ error: 'Service record not found.' });
    return;
  }

  res.json({
    record: {
      ...record,
      isOverdue: isServiceRecordOverdue(record, record.vehicle.gracePeriodDays),
    },
  });
});

// Update work description (Fleet Manager or assigned Technician)
router.patch('/:id', requireAuth, async (req, res) => {
  const recordId = String(req.params.id);
  const allowed = await canAccessRecord(recordId, req.user!.id, req.user!.role);
  if (!allowed) {
    res.status(403).json({ error: 'Forbidden: Only assigned technicians or a fleet manager can update this record.' });
    return;
  }

  const parsed = updateDescriptionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid description' });
    return;
  }

  const existing = await prisma.serviceRecord.findUnique({ where: { id: recordId } });
  if (!existing) {
    res.status(404).json({ error: 'Service record not found.' });
    return;
  }

  if (existing.description === parsed.data.description) {
    res.json({ record: existing });
    return;
  }

  const updated = await prisma.$transaction(async (tx) => {
    const rec = await tx.serviceRecord.update({
      where: { id: existing.id },
      data: { description: parsed.data.description },
    });

    await tx.serviceTimelineEvent.create({
      data: {
        serviceRecordId: existing.id,
        actorId: req.user!.id,
        eventType: TimelineEventType.DESCRIPTION_UPDATED,
        oldValue: existing.description,
        newValue: parsed.data.description,
      },
    });

    return rec;
  });

  res.json({ record: updated });
});

// Append immutable note (Fleet Manager or assigned Technician)
router.post('/:id/notes', requireAuth, async (req, res) => {
  const recordId = String(req.params.id);
  const allowed = await canAccessRecord(recordId, req.user!.id, req.user!.role);
  if (!allowed) {
    res.status(403).json({ error: 'Forbidden: You are not assigned to this service record.' });
    return;
  }

  const parsed = addNoteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid note' });
    return;
  }

  const existing = await prisma.serviceRecord.findUnique({ where: { id: recordId } });
  if (!existing) {
    res.status(404).json({ error: 'Service record not found.' });
    return;
  }

  const event = await prisma.serviceTimelineEvent.create({
    data: {
      serviceRecordId: existing.id,
      actorId: req.user!.id,
      eventType: TimelineEventType.NOTE_ADDED,
      note: parsed.data.note,
    },
    include: { actor: { select: { id: true, name: true, role: true } } },
  });

  // Touch updatedAt on record
  await prisma.serviceRecord.update({
    where: { id: existing.id },
    data: { updatedAt: new Date() },
  });

  res.status(201).json({ event });
});

// Assign technician (Fleet Manager only)
router.post('/:id/assignments', requireAuth, requireManager, async (req, res) => {
  const recordId = String(req.params.id);
  const parsed = assignTechSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid technicianId' });
    return;
  }

  const [record, technician] = await Promise.all([
    prisma.serviceRecord.findUnique({ where: { id: recordId } }),
    prisma.user.findUnique({ where: { id: parsed.data.technicianId } }),
  ]);

  if (!record) {
    res.status(404).json({ error: 'Service record not found.' });
    return;
  }
  if (!technician || technician.role !== Role.TECHNICIAN) {
    res.status(400).json({ error: 'Selected user is not a technician.' });
    return;
  }

  const existing = await prisma.serviceAssignment.findUnique({
    where: {
      serviceRecordId_technicianId: {
        serviceRecordId: record.id,
        technicianId: technician.id,
      },
    },
  });

  if (existing) {
    res.status(409).json({ error: `${technician.name} is already assigned to this service record.` });
    return;
  }

  const assignment = await prisma.$transaction(async (tx) => {
    const created = await tx.serviceAssignment.create({
      data: {
        serviceRecordId: record.id,
        technicianId: technician.id,
        assignedById: req.user!.id,
      },
      include: { technician: { select: { id: true, name: true, email: true } } },
    });

    await tx.serviceTimelineEvent.create({
      data: {
        serviceRecordId: record.id,
        actorId: req.user!.id,
        eventType: TimelineEventType.TECHNICIAN_ASSIGNED,
        newValue: `${technician.name} (${technician.email})`,
      },
    });

    await tx.serviceRecord.update({ where: { id: record.id }, data: { updatedAt: new Date() } });
    return created;
  });

  res.status(201).json({ assignment });
});

// Unassign technician (Fleet Manager only)
router.delete('/:id/assignments/:technicianId', requireAuth, requireManager, async (req, res) => {
  const recordId = String(req.params.id);
  const technicianId = String(req.params.technicianId);
  const existing = await prisma.serviceAssignment.findUnique({
    where: {
      serviceRecordId_technicianId: {
        serviceRecordId: recordId,
        technicianId,
      },
    },
    include: { technician: { select: { id: true, name: true, email: true } } },
  });

  if (!existing) {
    res.status(404).json({ error: 'Assignment not found.' });
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.serviceAssignment.delete({ where: { id: existing.id } });
    await tx.serviceTimelineEvent.create({
      data: {
        serviceRecordId: recordId,
        actorId: req.user!.id,
        eventType: TimelineEventType.TECHNICIAN_UNASSIGNED,
        oldValue: `${existing.technician.name} (${existing.technician.email})`,
      },
    });
    await tx.serviceRecord.update({ where: { id: recordId }, data: { updatedAt: new Date() } });
  });

  res.json({ ok: true });
});

// Strict Service Lifecycle Transition (Goal 4)
router.post('/:id/transition', requireAuth, async (req, res) => {
  const recordId = String(req.params.id);
  const allowed = await canAccessRecord(recordId, req.user!.id, req.user!.role);
  if (!allowed) {
    res.status(403).json({ error: 'Forbidden: Only assigned technicians or a fleet manager can transition this record.' });
    return;
  }

  const parsed = transitionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid transition payload' });
    return;
  }

  const record = await prisma.serviceRecord.findUnique({
    where: { id: recordId },
    include: {
      vehicle: true,
      assignments: true,
    },
  });

  if (!record) {
    res.status(404).json({ error: 'Service record not found.' });
    return;
  }

  const { targetStatus, scheduledDate, technicianIds, completedOdometer, note } = parsed.data;
  const validNext = ALLOWED_TRANSITIONS[record.status];

  if (!validNext.includes(targetStatus)) {
    res.status(400).json({
      error: `Illegal status transition: Cannot move from ${record.status} directly to ${targetStatus}. Allowed next step: ${
        validNext.length > 0 ? validNext.join(', ') : 'None (record is already COMPLETED)'
      }.`,
    });
    return;
  }

  if (targetStatus === ServiceStatus.BOOKED) {
    if (!scheduledDate) {
      res.status(400).json({ error: 'Booking requires a scheduled date.' });
      return;
    }
    const parsedDate = new Date(scheduledDate);
    if (Number.isNaN(parsedDate.getTime())) {
      res.status(400).json({ error: 'Invalid scheduled date.' });
      return;
    }

    const extraTechIds = Array.from(new Set(technicianIds ?? []));
    if (extraTechIds.length > 0 && req.user!.role !== Role.FLEET_MANAGER) {
      res.status(403).json({ error: 'Forbidden: Only fleet managers can assign technicians during booking.' });
      return;
    }

    const totalAssignedAfter = new Set([
      ...record.assignments.map((a) => a.technicianId),
      ...extraTechIds,
    ]).size;

    if (totalAssignedAfter === 0) {
      res.status(400).json({ error: 'Booking requires at least one assigned technician.' });
      return;
    }

    let extraTechs: { id: string; name: string; email: string }[] = [];
    if (extraTechIds.length > 0) {
      extraTechs = await prisma.user.findMany({
        where: { id: { in: extraTechIds }, role: Role.TECHNICIAN },
        select: { id: true, name: true, email: true },
      });
      if (extraTechs.length !== extraTechIds.length) {
        res.status(400).json({ error: 'One or more selected technicians are invalid.' });
        return;
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      for (const tech of extraTechs) {
        const already = record.assignments.some((a) => a.technicianId === tech.id);
        if (!already) {
          await tx.serviceAssignment.create({
            data: {
              serviceRecordId: record.id,
              technicianId: tech.id,
              assignedById: req.user!.id,
            },
          });
          await tx.serviceTimelineEvent.create({
            data: {
              serviceRecordId: record.id,
              actorId: req.user!.id,
              eventType: TimelineEventType.TECHNICIAN_ASSIGNED,
              newValue: `${tech.name} (${tech.email})`,
            },
          });
        }
      }

      const rec = await tx.serviceRecord.update({
        where: { id: record.id },
        data: {
          status: ServiceStatus.BOOKED,
          scheduledDate: parsedDate,
        },
      });

      await tx.serviceTimelineEvent.create({
        data: {
          serviceRecordId: record.id,
          actorId: req.user!.id,
          eventType: TimelineEventType.STATUS_CHANGED,
          oldValue: record.status,
          newValue: ServiceStatus.BOOKED,
          note: note || `Booked for ${parsedDate.toISOString().slice(0, 10)}`,
        },
      });

      return rec;
    });

    res.json({ record: updated });
    return;
  }

  if (targetStatus === ServiceStatus.IN_SERVICE) {
    const updated = await prisma.$transaction(async (tx) => {
      const rec = await tx.serviceRecord.update({
        where: { id: record.id },
        data: {
          status: ServiceStatus.IN_SERVICE,
          startedAt: new Date(),
        },
      });

      await tx.serviceTimelineEvent.create({
        data: {
          serviceRecordId: record.id,
          actorId: req.user!.id,
          eventType: TimelineEventType.STATUS_CHANGED,
          oldValue: record.status,
          newValue: ServiceStatus.IN_SERVICE,
          note: note || 'Vehicle entered service bay',
        },
      });

      return rec;
    });

    res.json({ record: updated });
    return;
  }

  if (targetStatus === ServiceStatus.COMPLETED) {
    const finalOdometer = completedOdometer ?? record.vehicle.currentOdometer;
    if (finalOdometer < record.vehicle.currentOdometer) {
      res.status(400).json({
        error: `Completion odometer (${finalOdometer} km) cannot be lower than vehicle's current odometer (${record.vehicle.currentOdometer} km).`,
      });
      return;
    }

    const completedAt = new Date();

    const updated = await prisma.$transaction(async (tx) => {
      const rec = await tx.serviceRecord.update({
        where: { id: record.id },
        data: {
          status: ServiceStatus.COMPLETED,
          completedAt,
          completedOdometer: finalOdometer,
        },
      });

      // Reset both date and mileage intervals from completion date and odometer
      await tx.vehicle.update({
        where: { id: record.vehicleId },
        data: {
          currentOdometer: finalOdometer,
          lastServiceDate: completedAt,
          lastServiceOdometer: finalOdometer,
        },
      });

      if (finalOdometer > record.vehicle.currentOdometer) {
        await tx.odometerLog.create({
          data: {
            vehicleId: record.vehicleId,
            reading: finalOdometer,
            source: OdometerSource.SERVICE_COMPLETION,
            recordedById: req.user!.id,
          },
        });
      }

      await tx.serviceTimelineEvent.create({
        data: {
          serviceRecordId: record.id,
          actorId: req.user!.id,
          eventType: TimelineEventType.STATUS_CHANGED,
          oldValue: record.status,
          newValue: ServiceStatus.COMPLETED,
          note:
            note ||
            `Service completed at ${finalOdometer.toLocaleString()} km; date and mileage intervals reset`,
        },
      });

      return rec;
    });

    res.json({ record: updated });
  }
});

export default router;
