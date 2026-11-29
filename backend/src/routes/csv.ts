import { Router } from 'express';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import { OdometerSource, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireManager } from '../middleware/auth';
import { ensureDueRecordIfNeeded } from '../lib/dueEngine';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });

interface CsvRowReport {
  rowNumber: number;
  identifier: string;
  readingRaw: string;
  status: 'UPDATED' | 'REJECTED';
  reason: string;
  newDueCreated?: boolean;
}

// Goal 7A: Bulk odometer CSV upload with per-row partial success/rejection report
router.post('/odometer', requireAuth, requireManager, upload.single('file'), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Please upload a CSV file.' });
    return;
  }

  let rows: Record<string, string>[];
  try {
    rows = parse(req.file.buffer.toString('utf-8'), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });
  } catch {
    res.status(400).json({ error: 'Could not parse CSV file. Ensure valid CSV headers and formatting.' });
    return;
  }

  if (rows.length === 0) {
    res.status(400).json({ error: 'CSV file contains no data rows.' });
    return;
  }

  const report: CsvRowReport[] = [];
  let updatedCount = 0;
  let rejectedCount = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNumber = i + 2; // 1-indexed + header row

    const identifier = (
      row.registration_number ||
      row.registrationNumber ||
      row.vehicle ||
      row.reg ||
      ''
    )
      .trim()
      .toUpperCase();

    const readingRaw = (row.odometer || row.reading || row.mileage || '').trim();
    const reading = Number(readingRaw);

    if (!identifier) {
      rejectedCount++;
      report.push({
        rowNumber,
        identifier: '(empty)',
        readingRaw,
        status: 'REJECTED',
        reason: 'Missing vehicle registration identifier.',
      });
      continue;
    }

    if (!readingRaw || !Number.isInteger(reading) || reading < 0) {
      rejectedCount++;
      report.push({
        rowNumber,
        identifier,
        readingRaw,
        status: 'REJECTED',
        reason: `Invalid odometer reading "${readingRaw}". Must be a non-negative integer.`,
      });
      continue;
    }

    const vehicle = await prisma.vehicle.findUnique({ where: { registrationNumber: identifier } });
    if (!vehicle) {
      rejectedCount++;
      report.push({
        rowNumber,
        identifier,
        readingRaw,
        status: 'REJECTED',
        reason: `Vehicle "${identifier}" not found.`,
      });
      continue;
    }

    if (reading < vehicle.currentOdometer) {
      rejectedCount++;
      report.push({
        rowNumber,
        identifier,
        readingRaw,
        status: 'REJECTED',
        reason: `Reading (${reading.toLocaleString()} km) is lower than current odometer (${vehicle.currentOdometer.toLocaleString()} km).`,
      });
      continue;
    }

    const newDueCreated = await prisma.$transaction(async (tx) => {
      await tx.vehicle.update({
        where: { id: vehicle.id },
        data: { currentOdometer: reading },
      });

      await tx.odometerLog.create({
        data: {
          vehicleId: vehicle.id,
          reading,
          source: OdometerSource.CSV_BULK,
          recordedById: req.user!.id,
        },
      });

      return ensureDueRecordIfNeeded(tx, vehicle.id, req.user!.id);
    });

    updatedCount++;
    report.push({
      rowNumber,
      identifier,
      readingRaw,
      status: 'UPDATED',
      reason: newDueCreated
        ? `Updated to ${reading.toLocaleString()} km (service now Due!)`
        : `Updated to ${reading.toLocaleString()} km`,
      newDueCreated,
    });
  }

  res.json({
    summary: {
      totalRows: rows.length,
      updatedCount,
      rejectedCount,
    },
    report,
  });
});

// Goal 7B: Export service history as CSV
router.get('/service-history', requireAuth, async (req, res) => {
  const user = req.user!;
  const records = await prisma.serviceRecord.findMany({
    where:
      user.role === Role.TECHNICIAN
        ? { assignments: { some: { technicianId: user.id } } }
        : undefined,
    include: {
      vehicle: true,
      assignments: {
        include: { technician: { select: { name: true, email: true } } },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  const csvData = stringify(
    records.map((r) => ({
      record_id: r.id,
      vehicle_registration: r.vehicle.registrationNumber,
      vehicle_make_model: `${r.vehicle.make} ${r.vehicle.model}`,
      description: r.description,
      status: r.status,
      due_date: r.dueDate.toISOString().slice(0, 10),
      scheduled_date: r.scheduledDate ? r.scheduledDate.toISOString().slice(0, 10) : '',
      started_at: r.startedAt ? r.startedAt.toISOString().slice(0, 10) : '',
      completed_at: r.completedAt ? r.completedAt.toISOString().slice(0, 10) : '',
      completed_odometer_km: r.completedOdometer ?? '',
      assigned_technicians: r.assignments.map((a) => a.technician.name).join('; '),
      last_updated: r.updatedAt.toISOString(),
    })),
    { header: true }
  );

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="service-history.csv"');
  res.send(csvData);
});

export default router;
