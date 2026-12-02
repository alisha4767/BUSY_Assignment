import { Router } from 'express';
import { z } from 'zod';
import { OdometerSource, Role, ServiceStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireManager } from '../middleware/auth';
import { ensureDueRecordIfNeeded, evaluateVehicleDue, isServiceRecordOverdue } from '../lib/dueEngine';

const router = Router();

const createVehicleSchema = z.object({
  registrationNumber: z.string().trim().min(2, 'Registration number is required').max(30),
  make: z.string().trim().min(1, 'Make is required').max(50),
  model: z.string().trim().min(1, 'Model is required').max(50),
  currentOdometer: z.number().int().min(0, 'Odometer cannot be negative'),
  dateIntervalDays: z.number().int().min(1, 'Date interval must be at least 1 day'),
  mileageIntervalKm: z.number().int().min(1, 'Mileage interval must be at least 1 km'),
  gracePeriodDays: z.number().int().min(0).default(7),
  lastServiceDate: z.string().datetime().optional(),
  lastServiceOdometer: z.number().int().min(0).optional(),
});

const updateVehicleSchema = z.object({
  registrationNumber: z.string().trim().min(2).max(30).optional(),
  make: z.string().trim().min(1).max(50).optional(),
  model: z.string().trim().min(1).max(50).optional(),
  currentOdometer: z.number().int().min(0).optional(),
  dateIntervalDays: z.number().int().min(1).optional(),
  mileageIntervalKm: z.number().int().min(1).optional(),
  gracePeriodDays: z.number().int().min(0).optional(),
});

// Vehicle options for service record filter dropdowns (role-scoped)
router.get('/options', requireAuth, async (req, res) => {
  const user = req.user!;
  if (user.role === Role.FLEET_MANAGER) {
    const vehicles = await prisma.vehicle.findMany({
      select: { id: true, registrationNumber: true, make: true, model: true, isArchived: true },
      orderBy: { registrationNumber: 'asc' },
    });
    res.json({ vehicles });
    return;
  }

  // Technicians only see vehicles that have service records assigned to them
  const vehicles = await prisma.vehicle.findMany({
    where: {
      serviceRecords: {
        some: {
          assignments: {
            some: { technicianId: user.id },
          },
        },
      },
    },
    select: { id: true, registrationNumber: true, make: true, model: true, isArchived: true },
    orderBy: { registrationNumber: 'asc' },
  });
  res.json({ vehicles });
});

// List fleet vehicles (Fleet Manager only)
router.get('/', requireAuth, requireManager, async (req, res) => {
  const showArchived = req.query.archived === 'true';
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

  // Evaluate date-based due triggers for active vehicles
  const activeVehicles = await prisma.vehicle.findMany({
    where: { isArchived: false },
    select: { id: true },
  });
  await prisma.$transaction(async (tx) => {
    for (const v of activeVehicles) {
      await ensureDueRecordIfNeeded(tx, v.id, req.user!.id);
    }
  });

  const vehicles = await prisma.vehicle.findMany({
    where: {
      isArchived: showArchived,
      ...(search
        ? {
            OR: [
              { registrationNumber: { contains: search, mode: 'insensitive' } },
              { make: { contains: search, mode: 'insensitive' } },
              { model: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    include: {
      serviceRecords: {
        where: { status: { in: [ServiceStatus.DUE, ServiceStatus.BOOKED, ServiceStatus.IN_SERVICE] } },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
    orderBy: { registrationNumber: 'asc' },
  });

  const now = new Date();
  const enriched = vehicles.map((v) => {
    const dueEval = evaluateVehicleDue(v, now);
    const activeRecord = v.serviceRecords[0] ?? null;
    const isOverdue = activeRecord ? isServiceRecordOverdue(activeRecord, v.gracePeriodDays, now) : false;
    return {
      ...v,
      dueEvaluation: dueEval,
      activeServiceStatus: activeRecord?.status ?? null,
      activeServiceRecordId: activeRecord?.id ?? null,
      isOverdue,
    };
  });

  res.json({ vehicles: enriched });
});

// Get single vehicle with full service history and odometer logs (Fleet Manager only)
router.get('/:id', requireAuth, requireManager, async (req, res) => {
  const vehicleId = String(req.params.id);
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    include: {
      serviceRecords: {
        include: {
          assignments: {
            include: { technician: { select: { id: true, name: true, email: true } } },
          },
          createdBy: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
      odometerLogs: {
        include: { recordedBy: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 25,
      },
    },
  });

  if (!vehicle) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }

  const now = new Date();
  const dueEvaluation = evaluateVehicleDue(vehicle, now);
  const serviceRecords = vehicle.serviceRecords.map((sr) => ({
    ...sr,
    isOverdue: isServiceRecordOverdue(sr, vehicle.gracePeriodDays, now),
  }));

  res.json({ vehicle: { ...vehicle, serviceRecords, dueEvaluation } });
});

// Create vehicle (Fleet Manager only)
router.post('/', requireAuth, requireManager, async (req, res) => {
  const parsed = createVehicleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid vehicle payload' });
    return;
  }

  const data = parsed.data;
  const reg = data.registrationNumber.toUpperCase();
  const existing = await prisma.vehicle.findUnique({ where: { registrationNumber: reg } });
  if (existing) {
    res.status(409).json({ error: `Vehicle with registration ${reg} already exists.` });
    return;
  }

  const lastServiceOdometer = data.lastServiceOdometer ?? data.currentOdometer;
  if (lastServiceOdometer > data.currentOdometer) {
    res.status(400).json({ error: 'Last service odometer cannot exceed current odometer.' });
    return;
  }

  const vehicle = await prisma.$transaction(async (tx) => {
    const created = await tx.vehicle.create({
      data: {
        registrationNumber: reg,
        make: data.make,
        model: data.model,
        currentOdometer: data.currentOdometer,
        dateIntervalDays: data.dateIntervalDays,
        mileageIntervalKm: data.mileageIntervalKm,
        gracePeriodDays: data.gracePeriodDays,
        lastServiceDate: data.lastServiceDate ? new Date(data.lastServiceDate) : new Date(),
        lastServiceOdometer,
      },
    });

    await tx.odometerLog.create({
      data: {
        vehicleId: created.id,
        reading: data.currentOdometer,
        source: OdometerSource.MANUAL,
        recordedById: req.user!.id,
      },
    });

    await ensureDueRecordIfNeeded(tx, created.id, req.user!.id);
    return created;
  });

  res.status(201).json({ vehicle });
});

// Update vehicle (Fleet Manager only)
router.patch('/:id', requireAuth, requireManager, async (req, res) => {
  const parsed = updateVehicleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload' });
    return;
  }

  const vehicleId = String(req.params.id);
  const existing = await prisma.vehicle.findUnique({ where: { id: vehicleId } });
  if (!existing) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }

  const data = parsed.data;
  if (data.currentOdometer !== undefined && data.currentOdometer < existing.currentOdometer) {
    res.status(400).json({
      error: `Odometer reading (${data.currentOdometer} km) cannot be lower than current reading (${existing.currentOdometer} km).`,
    });
    return;
  }

  if (data.registrationNumber) {
    const upperReg = data.registrationNumber.toUpperCase();
    const conflict = await prisma.vehicle.findFirst({
      where: { registrationNumber: upperReg, NOT: { id: existing.id } },
    });
    if (conflict) {
      res.status(409).json({ error: `Registration ${upperReg} is already used by another vehicle.` });
      return;
    }
    data.registrationNumber = upperReg;
  }

  const updated = await prisma.$transaction(async (tx) => {
    const v = await tx.vehicle.update({
      where: { id: existing.id },
      data,
    });

    if (data.currentOdometer !== undefined && data.currentOdometer > existing.currentOdometer) {
      await tx.odometerLog.create({
        data: {
          vehicleId: v.id,
          reading: data.currentOdometer,
          source: OdometerSource.MANUAL,
          recordedById: req.user!.id,
        },
      });
    }

    await ensureDueRecordIfNeeded(tx, v.id, req.user!.id);
    return v;
  });

  res.json({ vehicle: updated });
});

// Archive vehicle (Fleet Manager only)
router.post('/:id/archive', requireAuth, requireManager, async (req, res) => {
  const vehicleId = String(req.params.id);
  const existing = await prisma.vehicle.findUnique({ where: { id: vehicleId } });
  if (!existing) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }
  const vehicle = await prisma.vehicle.update({
    where: { id: existing.id },
    data: { isArchived: true, archivedAt: new Date() },
  });
  res.json({ vehicle });
});

// Restore archived vehicle (Fleet Manager only)
router.post('/:id/restore', requireAuth, requireManager, async (req, res) => {
  const vehicleId = String(req.params.id);
  const existing = await prisma.vehicle.findUnique({ where: { id: vehicleId } });
  if (!existing) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }
  const vehicle = await prisma.$transaction(async (tx) => {
    const v = await tx.vehicle.update({
      where: { id: existing.id },
      data: { isArchived: false, archivedAt: null },
    });
    await ensureDueRecordIfNeeded(tx, v.id, req.user!.id);
    return v;
  });
  res.json({ vehicle });
});

export default router;
