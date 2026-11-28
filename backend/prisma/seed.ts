import 'dotenv/config';
import bcrypt from 'bcryptjs';
import {
  OdometerSource,
  PrismaClient,
  Role,
  ServiceStatus,
  TimelineEventType,
} from '@prisma/client';

const prisma = new PrismaClient();

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 86_400_000);
}

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 86_400_000);
}

async function main() {
  console.log('Seeding Fleet Maintenance database...');

  // Clear existing data in dependency order
  await prisma.alertDismissal.deleteMany();
  await prisma.serviceTimelineEvent.deleteMany();
  await prisma.serviceAssignment.deleteMany();
  await prisma.serviceRecord.deleteMany();
  await prisma.odometerLog.deleteMany();
  await prisma.vehicle.deleteMany();
  await prisma.user.deleteMany();

  const managerHash = await bcrypt.hash('Manager@123', 10);
  const techHash = await bcrypt.hash('Tech@123', 10);

  const manager = await prisma.user.create({
    data: {
      email: 'manager@fleetflow.demo',
      passwordHash: managerHash,
      name: 'Elena Vance',
      role: Role.FLEET_MANAGER,
    },
  });

  const [techAlex, techPriya, techCarlos] = await Promise.all([
    prisma.user.create({
      data: {
        email: 'alex@fleetflow.demo',
        passwordHash: techHash,
        name: 'Alex Rivera',
        role: Role.TECHNICIAN,
      },
    }),
    prisma.user.create({
      data: {
        email: 'priya@fleetflow.demo',
        passwordHash: techHash,
        name: 'Priya Nair',
        role: Role.TECHNICIAN,
      },
    }),
    prisma.user.create({
      data: {
        email: 'carlos@fleetflow.demo',
        passwordHash: techHash,
        name: 'Carlos Mendez',
        role: Role.TECHNICIAN,
      },
    }),
  ]);

  const van101 = await prisma.vehicle.create({
    data: {
      registrationNumber: 'VAN-101',
      make: 'Ford',
      model: 'Transit 250',
      currentOdometer: 44800,
      dateIntervalDays: 90,
      mileageIntervalKm: 10000,
      gracePeriodDays: 7,
      lastServiceDate: daysAgo(105),
      lastServiceOdometer: 34200,
    },
  });

  const van102 = await prisma.vehicle.create({
    data: {
      registrationNumber: 'VAN-102',
      make: 'Mercedes-Benz',
      model: 'Sprinter 2500',
      currentOdometer: 61500,
      dateIntervalDays: 90,
      mileageIntervalKm: 12000,
      gracePeriodDays: 5,
      lastServiceDate: daysAgo(98),
      lastServiceOdometer: 49200,
    },
  });

  const van103 = await prisma.vehicle.create({
    data: {
      registrationNumber: 'VAN-103',
      make: 'RAM',
      model: 'ProMaster 1500',
      currentOdometer: 28900,
      dateIntervalDays: 120,
      mileageIntervalKm: 10000,
      gracePeriodDays: 7,
      lastServiceDate: daysAgo(45),
      lastServiceOdometer: 23500,
    },
  });

  const trk201 = await prisma.vehicle.create({
    data: {
      registrationNumber: 'TRK-201',
      make: 'Isuzu',
      model: 'NPR-HD',
      currentOdometer: 97200,
      dateIntervalDays: 60,
      mileageIntervalKm: 8000,
      gracePeriodDays: 7,
      lastServiceDate: daysAgo(65),
      lastServiceOdometer: 89000,
    },
  });

  const trk202 = await prisma.vehicle.create({
    data: {
      registrationNumber: 'TRK-202',
      make: 'Hino',
      model: '195 Box Truck',
      currentOdometer: 112400,
      dateIntervalDays: 90,
      mileageIntervalKm: 10000,
      gracePeriodDays: 7,
      lastServiceDate: daysAgo(70),
      lastServiceOdometer: 102000,
    },
  });

  const van104 = await prisma.vehicle.create({
    data: {
      registrationNumber: 'VAN-104',
      make: 'Ford',
      model: 'E-Transit',
      currentOdometer: 18400,
      dateIntervalDays: 180,
      mileageIntervalKm: 15000,
      gracePeriodDays: 10,
      lastServiceDate: daysAgo(20),
      lastServiceOdometer: 17000,
    },
  });

  const trk203 = await prisma.vehicle.create({
    data: {
      registrationNumber: 'TRK-203',
      make: 'Freightliner',
      model: 'M2 106',
      currentOdometer: 145600,
      dateIntervalDays: 60,
      mileageIntervalKm: 10000,
      gracePeriodDays: 7,
      lastServiceDate: daysAgo(3),
      lastServiceOdometer: 145100,
    },
  });

  const oldVan = await prisma.vehicle.create({
    data: {
      registrationNumber: 'VAN-099',
      make: 'Chevrolet',
      model: 'Express 2500',
      currentOdometer: 210400,
      dateIntervalDays: 90,
      mileageIntervalKm: 10000,
      gracePeriodDays: 7,
      lastServiceDate: daysAgo(150),
      lastServiceOdometer: 205000,
      isArchived: true,
      archivedAt: daysAgo(30),
    },
  });

  // Initial odometer logs
  for (const v of [van101, van102, van103, trk201, trk202, van104, trk203, oldVan]) {
    await prisma.odometerLog.create({
      data: {
        vehicleId: v.id,
        reading: v.currentOdometer,
        source: OdometerSource.MANUAL,
        recordedById: manager.id,
        createdAt: daysAgo(2),
      },
    });
  }

  // 1. Overdue record on VAN-101 (due 15 days ago, grace 7 days -> overdue!)
  const recOverdue1 = await prisma.serviceRecord.create({
    data: {
      vehicleId: van101.id,
      description: '10,000 km scheduled oil, filter & brake pad inspection',
      status: ServiceStatus.DUE,
      dueDate: daysAgo(15),
      createdById: manager.id,
      createdAt: daysAgo(15),
    },
  });
  await prisma.serviceTimelineEvent.createMany({
    data: [
      {
        serviceRecordId: recOverdue1.id,
        actorId: manager.id,
        eventType: TimelineEventType.CREATED,
        newValue: ServiceStatus.DUE,
        note: 'Mileage interval reached (44,800 >= 44,200 km)',
        createdAt: daysAgo(15),
      },
    ],
  });

  // 2. Overdue record on VAN-102 (due 10 days ago, grace 5 days -> overdue!)
  const recOverdue2 = await prisma.serviceRecord.create({
    data: {
      vehicleId: van102.id,
      description: 'Sprinter B-service: fluid flush, belt check & DPF diagnostics',
      status: ServiceStatus.DUE,
      dueDate: daysAgo(10),
      createdById: manager.id,
      createdAt: daysAgo(10),
    },
  });
  await prisma.serviceAssignment.create({
    data: {
      serviceRecordId: recOverdue2.id,
      technicianId: techAlex.id,
      assignedById: manager.id,
    },
  });
  await prisma.serviceTimelineEvent.createMany({
    data: [
      {
        serviceRecordId: recOverdue2.id,
        actorId: manager.id,
        eventType: TimelineEventType.CREATED,
        newValue: ServiceStatus.DUE,
        note: 'Date interval reached',
        createdAt: daysAgo(10),
      },
      {
        serviceRecordId: recOverdue2.id,
        actorId: manager.id,
        eventType: TimelineEventType.TECHNICIAN_ASSIGNED,
        newValue: `${techAlex.name} (${techAlex.email})`,
        createdAt: daysAgo(9),
      },
    ],
  });

  // 3. Due (within grace period) on VAN-103
  const recDue = await prisma.serviceRecord.create({
    data: {
      vehicleId: van103.id,
      description: 'Driver reported front suspension knock + tire rotation',
      status: ServiceStatus.DUE,
      dueDate: daysAgo(2),
      createdById: manager.id,
      createdAt: daysAgo(2),
    },
  });
  await prisma.serviceTimelineEvent.create({
    data: {
      serviceRecordId: recDue.id,
      actorId: manager.id,
      eventType: TimelineEventType.CREATED,
      newValue: ServiceStatus.DUE,
      note: 'Created by fleet manager after driver report',
      createdAt: daysAgo(2),
    },
  });

  // 4. Booked record on TRK-201
  const recBooked = await prisma.serviceRecord.create({
    data: {
      vehicleId: trk201.id,
      description: '8,000 km diesel service, fuel filter & liftgate hydraulics check',
      status: ServiceStatus.BOOKED,
      dueDate: daysAgo(6),
      scheduledDate: daysFromNow(2),
      createdById: manager.id,
      createdAt: daysAgo(6),
    },
  });
  await prisma.serviceAssignment.createMany({
    data: [
      { serviceRecordId: recBooked.id, technicianId: techPriya.id, assignedById: manager.id },
      { serviceRecordId: recBooked.id, technicianId: techCarlos.id, assignedById: manager.id },
    ],
  });
  await prisma.serviceTimelineEvent.createMany({
    data: [
      {
        serviceRecordId: recBooked.id,
        actorId: manager.id,
        eventType: TimelineEventType.CREATED,
        newValue: ServiceStatus.DUE,
        createdAt: daysAgo(6),
      },
      {
        serviceRecordId: recBooked.id,
        actorId: manager.id,
        eventType: TimelineEventType.TECHNICIAN_ASSIGNED,
        newValue: `${techPriya.name} (${techPriya.email})`,
        createdAt: daysAgo(5),
      },
      {
        serviceRecordId: recBooked.id,
        actorId: manager.id,
        eventType: TimelineEventType.TECHNICIAN_ASSIGNED,
        newValue: `${techCarlos.name} (${techCarlos.email})`,
        createdAt: daysAgo(5),
      },
      {
        serviceRecordId: recBooked.id,
        actorId: manager.id,
        eventType: TimelineEventType.STATUS_CHANGED,
        oldValue: ServiceStatus.DUE,
        newValue: ServiceStatus.BOOKED,
        note: 'Booked bay #2 for scheduled maintenance',
        createdAt: daysAgo(4),
      },
    ],
  });

  // 5. In Service record on TRK-202
  const recInService = await prisma.serviceRecord.create({
    data: {
      vehicleId: trk202.id,
      description: 'Transmission fluid replacement & rear axle seal repair',
      status: ServiceStatus.IN_SERVICE,
      dueDate: daysAgo(8),
      scheduledDate: daysAgo(1),
      startedAt: daysAgo(1),
      createdById: manager.id,
      createdAt: daysAgo(8),
    },
  });
  await prisma.serviceAssignment.createMany({
    data: [
      { serviceRecordId: recInService.id, technicianId: techAlex.id, assignedById: manager.id },
      { serviceRecordId: recInService.id, technicianId: techPriya.id, assignedById: manager.id },
    ],
  });
  await prisma.serviceTimelineEvent.createMany({
    data: [
      {
        serviceRecordId: recInService.id,
        actorId: manager.id,
        eventType: TimelineEventType.CREATED,
        newValue: ServiceStatus.DUE,
        createdAt: daysAgo(8),
      },
      {
        serviceRecordId: recInService.id,
        actorId: manager.id,
        eventType: TimelineEventType.STATUS_CHANGED,
        oldValue: ServiceStatus.DUE,
        newValue: ServiceStatus.BOOKED,
        createdAt: daysAgo(5),
      },
      {
        serviceRecordId: recInService.id,
        actorId: techAlex.id,
        eventType: TimelineEventType.STATUS_CHANGED,
        oldValue: ServiceStatus.BOOKED,
        newValue: ServiceStatus.IN_SERVICE,
        note: 'Vehicle lifted on bay #1; draining transmission fluid',
        createdAt: daysAgo(1),
      },
      {
        serviceRecordId: recInService.id,
        actorId: techPriya.id,
        eventType: TimelineEventType.NOTE_ADDED,
        note: 'Ordered replacement rear axle gasket; expected this afternoon',
        createdAt: daysAgo(0),
      },
    ],
  });

  // 6. Historical Completed records across the last 8 weeks (for Dashboard 8-week chart)
  const historicalSpecs = [
    { vehicle: trk203, tech: techCarlos, daysBack: 2, desc: 'Full 10,000 km inspection & air brake adjustment', odo: 145100 },
    { vehicle: van104, tech: techPriya, daysBack: 4, desc: 'EV battery thermal loop & cabin filter service', odo: 17000 },
    { vehicle: van103, tech: techAlex, daysBack: 11, desc: 'Routine oil change & wiper replacement', odo: 23500 },
    { vehicle: trk201, tech: techCarlos, daysBack: 18, desc: 'Alternator belt & coolant flush', odo: 89000 },
    { vehicle: van101, tech: techAlex, daysBack: 25, desc: 'Tire alignment & brake fluid bleed', odo: 34200 },
    { vehicle: trk202, tech: techPriya, daysBack: 32, desc: '100,000 km major service & injector cleaning', odo: 102000 },
    { vehicle: oldVan, tech: techCarlos, daysBack: 39, desc: 'Pre-retirement safety & emissions inspection', odo: 205000 },
    { vehicle: van102, tech: techAlex, daysBack: 46, desc: 'Sprinter A-service & rear brake pads', odo: 49200 },
    { vehicle: trk203, tech: techPriya, daysBack: 52, desc: 'DEF tank sensor replacement & oil service', odo: 135000 },
  ];

  for (const item of historicalSpecs) {
    const completedAt = daysAgo(item.daysBack);
    const rec = await prisma.serviceRecord.create({
      data: {
        vehicleId: item.vehicle.id,
        description: item.desc,
        status: ServiceStatus.COMPLETED,
        dueDate: daysAgo(item.daysBack + 5),
        scheduledDate: daysAgo(item.daysBack + 2),
        startedAt: daysAgo(item.daysBack + 1),
        completedAt,
        completedOdometer: item.odo,
        createdById: manager.id,
        createdAt: daysAgo(item.daysBack + 5),
      },
    });
    await prisma.serviceAssignment.create({
      data: {
        serviceRecordId: rec.id,
        technicianId: item.tech.id,
        assignedById: manager.id,
        assignedAt: daysAgo(item.daysBack + 4),
      },
    });
    await prisma.serviceTimelineEvent.createMany({
      data: [
        {
          serviceRecordId: rec.id,
          actorId: manager.id,
          eventType: TimelineEventType.CREATED,
          newValue: ServiceStatus.DUE,
          createdAt: daysAgo(item.daysBack + 5),
        },
        {
          serviceRecordId: rec.id,
          actorId: manager.id,
          eventType: TimelineEventType.STATUS_CHANGED,
          oldValue: ServiceStatus.DUE,
          newValue: ServiceStatus.BOOKED,
          createdAt: daysAgo(item.daysBack + 3),
        },
        {
          serviceRecordId: rec.id,
          actorId: item.tech.id,
          eventType: TimelineEventType.STATUS_CHANGED,
          oldValue: ServiceStatus.BOOKED,
          newValue: ServiceStatus.IN_SERVICE,
          createdAt: daysAgo(item.daysBack + 1),
        },
        {
          serviceRecordId: rec.id,
          actorId: item.tech.id,
          eventType: TimelineEventType.STATUS_CHANGED,
          oldValue: ServiceStatus.IN_SERVICE,
          newValue: ServiceStatus.COMPLETED,
          note: `Completed at ${item.odo.toLocaleString()} km`,
          createdAt: completedAt,
        },
      ],
    });
  }

  console.log('Seed completed successfully!');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
