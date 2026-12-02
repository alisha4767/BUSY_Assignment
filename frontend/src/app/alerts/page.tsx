'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { AlertTriangle, BellOff, CheckCircle2, ArrowRight } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';
import { OverdueAlert } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';

export default function AlertsPage() {
  const { user, refreshAlerts } = useAuth();
  const isManager = user?.role === 'FLEET_MANAGER';

  const [alerts, setAlerts] = useState<OverdueAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dismissingId, setDismissingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ alerts: OverdueAlert[] }>('/api/alerts');
      setAlerts(data.alerts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load alerts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDismiss = async (serviceRecordId: string) => {
    setDismissingId(serviceRecordId);
    setError(null);
    try {
      await apiFetch(`/api/alerts/${serviceRecordId}/dismiss`, { method: 'POST' });
      await load();
      await refreshAlerts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not dismiss alert');
    } finally {
      setDismissingId(null);
    }
  };

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Overdue Service Alerts</h1>
        <p className="text-sm text-slate-500">
          Vehicles whose Due service record exceeded their grace period without being booked.
          Dismissed alerts return automatically if the vehicle becomes overdue again on a future
          service cycle.
        </p>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
      ) : alerts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50/50 py-16 text-center">
          <CheckCircle2 className="mb-3 h-10 w-10 text-emerald-500" />
          <p className="text-sm font-bold text-emerald-900">All clear! No active overdue alerts.</p>
          <p className="mt-1 text-xs text-emerald-700">
            All overdue vehicles are either booked or dismissed for the current cycle.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {alerts.map((a, idx) => (
            <motion.div
              key={a.serviceRecordId}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: idx * 0.04 }}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-start gap-3.5">
                <div className="rounded-xl bg-rose-50 p-2.5 text-rose-600">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-slate-900">
                      {a.registrationNumber}
                    </span>
                    <span className="text-xs text-slate-500">{a.makeModel}</span>
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                      {a.daysOverdue}d past {a.gracePeriodDays}d grace period
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{a.description}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Became due on {a.dueDate.slice(0, 10)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href={`/services/${a.serviceRecordId}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  Book / View <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                {isManager && (
                  <button
                    disabled={dismissingId === a.serviceRecordId}
                    onClick={() => handleDismiss(a.serviceRecordId)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <BellOff className="h-3.5 w-3.5" />
                    {dismissingId === a.serviceRecordId ? 'Dismissing...' : 'Dismiss'}
                  </button>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
