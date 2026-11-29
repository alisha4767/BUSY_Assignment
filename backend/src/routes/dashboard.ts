import { Router } from 'express';
import { Role, ServiceStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { isServiceRecordOverdue } from '../lib/dueEngine';

const router = Router();

function getStartOfWeek(date: Date): Date {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  const day = d.getUTCDay(); // 0 = Sun, 1 = Mon
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d;
}

router.get('/', requireAuth, async (req, res) => {
  const user = req.user!;
  const now = new Date();
  const isManager = user.role === Role.FLEET_MANAGER;

  const recordWhere = isManager
    ? {}
    : { assignments: { some: { technicianId: user.id } } };

  const [records, technicians] = await Promise.all([
    prisma.serviceRecord.findMany({
      where: recordWhere,
      include: {
        vehicle: {
          select: {
            id: true,
            registrationNumber: true,
            isArchived: true,
            gracePeriodDays: true,
          },
        },
        assignments: {
          select: { technicianId: true },
        },
      },
    }),
    prisma.user.findMany({
      where: { role: Role.TECHNICIAN },
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  const activeVehicleRecords = records.filter((r) => !r.vehicle.isArchived);

  const vehiclesDue = new Set(
    activeVehicleRecords.filter((r) => r.status === ServiceStatus.DUE).map((r) => r.vehicleId)
  ).size;

  const vehiclesInService = new Set(
    activeVehicleRecords.filter((r) => r.status === ServiceStatus.IN_SERVICE).map((r) => r.vehicleId)
  ).size;

  const vehiclesOverdue = new Set(
    activeVehicleRecords
      .filter((r) => isServiceRecordOverdue(r, r.vehicle.gracePeriodDays, now))
      .map((r) => r.vehicleId)
  ).size;

  const currentWeekStart = getStartOfWeek(now);
  const completedThisWeek = records.filter(
    (r) => r.status === ServiceStatus.COMPLETED && r.completedAt && r.completedAt >= currentWeekStart
  ).length;

  // Breakdown by status
  const statusCounts: Record<ServiceStatus, number> = {
    [ServiceStatus.DUE]: 0,
    [ServiceStatus.BOOKED]: 0,
    [ServiceStatus.IN_SERVICE]: 0,
    [ServiceStatus.COMPLETED]: 0,
  };
  for (const r of records) {
    statusCounts[r.status]++;
  }
  const byStatus = Object.entries(statusCounts).map(([status, count]) => ({ status, count }));

  // Breakdown by technician
  const techMap = new Map<string, { id: string; name: string; active: number; completed: number; total: number }>();
  for (const t of technicians) {
    techMap.set(t.id, { id: t.id, name: t.name, active: 0, completed: 0, total: 0 });
  }
  for (const r of records) {
    for (const a of r.assignments) {
      const entry = techMap.get(a.technicianId);
      if (entry) {
        entry.total++;
        if (r.status === ServiceStatus.COMPLETED) {
          entry.completed++;
        } else {
          entry.active++;
        }
      }
    }
  }
  const byTechnician = Array.from(techMap.values());

  // Services completed per week over the last 8 weeks
  const weeklyCompleted: { weekLabel: string; weekStart: string; count: number }[] = [];
  for (let i = 7; i >= 0; i--) {
    const start = new Date(currentWeekStart.getTime() - i * 7 * 86_400_000);
    const end = new Date(start.getTime() + 7 * 86_400_000);
    const count = records.filter(
      (r) =>
        r.status === ServiceStatus.COMPLETED &&
        r.completedAt &&
        r.completedAt >= start &&
        r.completedAt < end
    ).length;

    const weekLabel = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    weeklyCompleted.push({
      weekLabel,
      weekStart: start.toISOString().slice(0, 10),
      count,
    });
  }

  res.json({
    kpis: {
      vehiclesDue,
      vehiclesInService,
      completedThisWeek,
      vehiclesOverdue,
    },
    byStatus,
    byTechnician,
    weeklyCompleted,
  });
});

export default router;
