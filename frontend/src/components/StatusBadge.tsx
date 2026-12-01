'use client';

import { ServiceStatus } from '@/lib/types';

const STATUS_STYLES: Record<ServiceStatus, { label: string; classes: string; dot: string }> = {
  DUE: {
    label: 'Due',
    classes: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500',
  },
  BOOKED: {
    label: 'Booked',
    classes: 'bg-sky-50 text-sky-700 border-sky-200',
    dot: 'bg-sky-500',
  },
  IN_SERVICE: {
    label: 'In Service',
    classes: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dot: 'bg-indigo-500',
  },
  COMPLETED: {
    label: 'Completed',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
  },
};

export function StatusBadge({
  status,
  isOverdue = false,
}: {
  status: ServiceStatus;
  isOverdue?: boolean;
}) {
  const cfg = STATUS_STYLES[status];
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.classes}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
        {cfg.label}
      </span>
      {isOverdue && (
        <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 animate-pulse">
          OVERDUE
        </span>
      )}
    </span>
  );
}
