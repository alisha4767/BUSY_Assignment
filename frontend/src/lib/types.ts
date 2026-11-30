export type Role = 'FLEET_MANAGER' | 'TECHNICIAN';

export type ServiceStatus = 'DUE' | 'BOOKED' | 'IN_SERVICE' | 'COMPLETED';

export type TimelineEventType =
  | 'CREATED'
  | 'STATUS_CHANGED'
  | 'TECHNICIAN_ASSIGNED'
  | 'TECHNICIAN_UNASSIGNED'
  | 'DESCRIPTION_UPDATED'
  | 'NOTE_ADDED';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface TechnicianOption {
  id: string;
  name: string;
  email: string;
}

export interface DueEvaluation {
  isMileageDue: boolean;
  isDateDue: boolean;
  isDue: boolean;
  reason: string | null;
  nextDueDate: string;
  nextDueOdometer: number;
}

export interface Vehicle {
  id: string;
  registrationNumber: string;
  make: string;
  model: string;
  currentOdometer: number;
  dateIntervalDays: number;
  mileageIntervalKm: number;
  gracePeriodDays: number;
  lastServiceDate: string;
  lastServiceOdometer: number;
  isArchived: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  dueEvaluation?: DueEvaluation;
  activeServiceStatus?: ServiceStatus | null;
  activeServiceRecordId?: string | null;
  isOverdue?: boolean;
}

export interface ServiceAssignment {
  id: string;
  serviceRecordId: string;
  technicianId: string;
  assignedAt: string;
  technician: {
    id: string;
    name: string;
    email: string;
  };
}

export interface ServiceTimelineEvent {
  id: string;
  serviceRecordId: string;
  actorId: string;
  eventType: TimelineEventType;
  oldValue: string | null;
  newValue: string | null;
  note: string | null;
  createdAt: string;
  actor: {
    id: string;
    name: string;
    role: Role;
  };
}

export interface ServiceRecord {
  id: string;
  vehicleId: string;
  description: string;
  status: ServiceStatus;
  dueDate: string;
  scheduledDate: string | null;
  startedAt: string | null;
  completedAt: string | null;
  completedOdometer: number | null;
  createdAt: string;
  updatedAt: string;
  isOverdue?: boolean;
  vehicle: {
    id: string;
    registrationNumber: string;
    make: string;
    model: string;
    currentOdometer: number;
    gracePeriodDays: number;
    isArchived: boolean;
  };
  assignments: ServiceAssignment[];
  createdBy?: { id: string; name: string };
  timelineEvents?: ServiceTimelineEvent[];
}

export interface OverdueAlert {
  serviceRecordId: string;
  vehicleId: string;
  registrationNumber: string;
  makeModel: string;
  description: string;
  dueDate: string;
  gracePeriodDays: number;
  daysOverdue: number;
}

export interface DashboardData {
  kpis: {
    vehiclesDue: number;
    vehiclesInService: number;
    completedThisWeek: number;
    vehiclesOverdue: number;
  };
  byStatus: { status: ServiceStatus; count: number }[];
  byTechnician: { id: string; name: string; active: number; completed: number; total: number }[];
  weeklyCompleted: { weekLabel: string; weekStart: string; count: number }[];
}

export interface CsvUploadResponse {
  summary: {
    totalRows: number;
    updatedCount: number;
    rejectedCount: number;
  };
  report: {
    rowNumber: number;
    identifier: string;
    readingRaw: string;
    status: 'UPDATED' | 'REJECTED';
    reason: string;
    newDueCreated?: boolean;
  }[];
}
