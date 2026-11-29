import { Prisma, ServiceStatus, TimelineEventType } from '@prisma/client';

export interface DueEvaluation {
  isMileageDue: boolean;
  isDateDue: boolean;
  isDue: boolean;
  reason: string | null;
  nextDueDate: Date;
  nextDueOdometer: number;
}

export function evaluateVehicleDue(vehicle: {
  currentOdometer: number;
  lastServiceOdometer: number;
  mileageIntervalKm: number;
  lastServiceDate: Date;
  dateIntervalDays: number;
}, now: Date = new Date()): DueEvaluation {
  const nextDueOdometer = vehicle.lastServiceOdometer + vehicle.mileageIntervalKm;
  const nextDueDate = new Date(vehicle.lastServiceDate.getTime() + vehicle.dateIntervalDays * 86_400_000);

  const isMileageDue = vehicle.currentOdometer >= nextDueOdometer;
  const isDateDue = now >= nextDueDate;
  const isDue = isMileageDue || isDateDue;

  let reason: string | null = null;
  if (isMileageDue && isDateDue) {
    reason = `Both mileage (${vehicle.currentOdometer.toLocaleString()} >= ${nextDueOdometer.toLocaleString()} km) and date interval reached`;
  } else if (isMileageDue) {
    reason = `Mileage interval reached (${vehicle.currentOdometer.toLocaleString()} >= ${nextDueOdometer.toLocaleString()} km)`;
  } else if (isDateDue) {
    reason = `Date interval reached (due ${nextDueDate.toISOString().slice(0, 10)})`;
  }

  return { isMileageDue, isDateDue, isDue, reason, nextDueDate, nextDueOdometer };
}

export function isServiceRecordOverdue(
  record: { status: ServiceStatus; dueDate: Date },
  gracePeriodDays: number,
  now: Date = new Date()
): boolean {
  if (record.status !== ServiceStatus.DUE) return false;
  const overdueThreshold = new Date(record.dueDate.getTime() + gracePeriodDays * 86_400_000);
  return now > overdueThreshold;
}

/**
 * Ensures that if an active (non-archived) vehicle has reached its date or mileage interval
 * and does NOT already have an open (DUE, BOOKED, IN_SERVICE) service record, a DUE record
 * is automatically created with an immutable CREATED timeline event.
 */
export async function ensureDueRecordIfNeeded(
  tx: Prisma.TransactionClient,
  vehicleId: string,
  actorId: string
): Promise<boolean> {
  const vehicle = await tx.vehicle.findUnique({ where: { id: vehicleId } });
  if (!vehicle || vehicle.isArchived) return false;

  const evaluation = evaluateVehicleDue(vehicle);
  if (!evaluation.isDue) return false;

  const openRecord = await tx.serviceRecord.findFirst({
    where: {
      vehicleId,
      status: { in: [ServiceStatus.DUE, ServiceStatus.BOOKED, ServiceStatus.IN_SERVICE] },
    },
  });

  if (openRecord) return false;

  const created = await tx.serviceRecord.create({
    data: {
      vehicleId,
      description: `Scheduled maintenance: ${evaluation.reason}`,
      status: ServiceStatus.DUE,
      dueDate: new Date(),
      createdById: actorId,
    },
  });

  await tx.serviceTimelineEvent.create({
    data: {
      serviceRecordId: created.id,
      actorId,
      eventType: TimelineEventType.CREATED,
      newValue: ServiceStatus.DUE,
      note: evaluation.reason ?? 'Automatically flagged due by maintenance schedule',
    },
  });

  return true;
}
