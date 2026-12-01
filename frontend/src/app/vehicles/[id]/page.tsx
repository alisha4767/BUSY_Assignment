'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Save, Gauge, Wrench, History } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';
import { ServiceRecord, Vehicle } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';

interface VehicleDetail extends Vehicle {
  serviceRecords: ServiceRecord[];
  odometerLogs: {
    id: string;
    reading: number;
    source: string;
    createdAt: string;
    recordedBy: { id: string; name: string };
  }[];
}

export default function VehicleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { refreshAlerts } = useAuth();
  const [vehicle, setVehicle] = useState<VehicleDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOdo, setEditOdo] = useState('');
  const [editDateInt, setEditDateInt] = useState('');
  const [editMileInt, setEditMileInt] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ vehicle: VehicleDetail }>(`/api/vehicles/${id}`);
      setVehicle(data.vehicle);
      setEditOdo(String(data.vehicle.currentOdometer));
      setEditDateInt(String(data.vehicle.dateIntervalDays));
      setEditMileInt(String(data.vehicle.mileageIntervalKm));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load vehicle');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    setError(null);
    try {
      await apiFetch(`/api/vehicles/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          currentOdometer: Number(editOdo),
          dateIntervalDays: Number(editDateInt),
          mileageIntervalKm: Number(editMileInt),
        }),
      });
      setSaveMsg('Vehicle settings & odometer updated.');
      await load();
      await refreshAlerts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="mb-5">
        <Link
          href="/vehicles"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Fleet Vehicles
        </Link>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
      ) : !vehicle ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          {error || 'Vehicle not found.'}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold text-slate-900">{vehicle.registrationNumber}</h1>
                {vehicle.isArchived && (
                  <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    Archived
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-500">
                {vehicle.make} {vehicle.model} • Last service:{' '}
                {vehicle.lastServiceDate.slice(0, 10)} at{' '}
                {vehicle.lastServiceOdometer.toLocaleString()} km
              </p>
            </div>
            {vehicle.dueEvaluation?.isDue && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800">
                {vehicle.dueEvaluation.reason}
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {error}
            </div>
          )}
          {saveMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
              {saveMsg}
            </div>
          )}

          {/* Edit Intervals & Odometer */}
          <form
            onSubmit={handleSave}
            className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
          >
            <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
              <Gauge className="h-4 w-4 text-indigo-600" /> Odometer &amp; Service Intervals
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Current Odometer (km)
                </label>
                <input
                  type="number"
                  min={0}
                  value={editOdo}
                  onChange={(e) => setEditOdo(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Date Interval (days)
                </label>
                <input
                  type="number"
                  min={1}
                  value={editDateInt}
                  onChange={(e) => setEditDateInt(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Mileage Interval (km)
                </label>
                <input
                  type="number"
                  min={1}
                  value={editMileInt}
                  onChange={(e) => setEditMileInt(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>

          {/* Service History */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
              <Wrench className="h-4 w-4 text-indigo-600" /> Service History ({vehicle.serviceRecords.length})
            </h2>
            {vehicle.serviceRecords.length === 0 ? (
              <p className="text-sm text-slate-500">No service records yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {vehicle.serviceRecords.map((sr) => (
                  <Link
                    key={sr.id}
                    href={`/services/${sr.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5 transition hover:bg-slate-50/70 px-2 rounded-xl"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{sr.description}</div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        Due: {sr.dueDate.slice(0, 10)}
                        {sr.scheduledDate ? ` • Scheduled: ${sr.scheduledDate.slice(0, 10)}` : ''}
                        {sr.completedAt ? ` • Completed: ${sr.completedAt.slice(0, 10)}` : ''}
                      </div>
                    </div>
                    <StatusBadge status={sr.status} isOverdue={sr.isOverdue} />
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Odometer Logs */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
              <History className="h-4 w-4 text-indigo-600" /> Recent Odometer Readings
            </h2>
            <div className="space-y-2">
              {vehicle.odometerLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2 text-xs"
                >
                  <span className="font-bold text-slate-900">
                    {log.reading.toLocaleString()} km
                  </span>
                  <span className="text-slate-500">
                    {log.source} • by {log.recordedBy.name} • {log.createdAt.slice(0, 10)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
