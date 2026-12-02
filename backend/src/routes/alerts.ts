import { Router } from 'express';
import { Role, ServiceStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireManager } from '../middleware/auth';
import { isServiceRecordOverdue } from '../lib/dueEngine';

const router = Router();

// List active (non-dismissed) overdue alerts
router.get('/', requireAuth, async (req, res) => {
  const user = req.user!;
  const now = new Date();

  const dueRecords = await prisma.serviceRecord.findMany({
    where: {
      status: ServiceStatus.DUE,
      vehicle: { isArchived: false },
      alertDismissal: null,
      ...(user.role === Role.TECHNICIAN
        ? { assignments: { some: { technicianId: user.id } } }
        : {}),
    },
    include: {
      vehicle: {
        select: {
          id: true,
          registrationNumber: true,
          make: true,
          model: true,
          currentOdometer: true,
          gracePeriodDays: true,
        },
      },
    },
    orderBy: { dueDate: 'asc' },
  });

  const alerts = dueRecords
    .filter((r) => isServiceRecordOverdue(r, r.vehicle.gracePeriodDays, now))
    .map((r) => {
      const daysSinceDue = Math.floor((now.getTime() - r.dueDate.getTime()) / 86_400_000);
      return {
        serviceRecordId: r.id,
        vehicleId: r.vehicleId,
        registrationNumber: r.vehicle.registrationNumber,
        makeModel: `${r.vehicle.make} ${r.vehicle.model}`,
        description: r.description,
        dueDate: r.dueDate,
        gracePeriodDays: r.vehicle.gracePeriodDays,
        daysOverdue: Math.max(1, daysSinceDue - r.vehicle.gracePeriodDays),
      };
    });

  res.json({ count: alerts.length, alerts });
});

// Dismiss an overdue alert for that vehicle's current overdue service record (Fleet Manager only)
router.post('/:serviceRecordId/dismiss', requireAuth, requireManager, async (req, res) => {
  const serviceRecordId = String(req.params.serviceRecordId);
  const record = await prisma.serviceRecord.findUnique({
    where: { id: serviceRecordId },
    include: { vehicle: true },
  });

  if (!record) {
    res.status(404).json({ error: 'Service record not found.' });
    return;
  }

  if (!isServiceRecordOverdue(record, record.vehicle.gracePeriodDays)) {
    res.status(400).json({ error: 'Only overdue service records can be dismissed.' });
    return;
  }

  const existing = await prisma.alertDismissal.findUnique({
    where: { serviceRecordId: record.id },
  });

  if (existing) {
    res.json({ dismissal: existing });
    return;
  }

  const dismissal = await prisma.alertDismissal.create({
    data: {
      vehicleId: record.vehicleId,
      serviceRecordId: record.id,
      dismissedById: req.user!.id,
    },
  });

  res.status(201).json({ dismissal });
});

export default router;
