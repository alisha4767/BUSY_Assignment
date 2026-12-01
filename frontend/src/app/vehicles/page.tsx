'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Search,
  Archive,
  RotateCcw,
  Gauge,
  Calendar,
  ChevronRight,
  X,
  Truck,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';
import { Vehicle } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';

export default function VehiclesPage() {
  const { user, refreshAlerts } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [form, setForm] = useState({
    registrationNumber: '',
    make: '',
    model: '',
    currentOdometer: '0',
    dateIntervalDays: '90',
    mileageIntervalKm: '10000',
    gracePeriodDays: '7',
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadVehicles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        archived: String(showArchived),
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      const data = await apiFetch<{ vehicles: Vehicle[] }>(`/api/vehicles?${params}`);
      setVehicles(data.vehicles);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load vehicles');
    } finally {
      setLoading(false);
    }
  }, [showArchived, search]);

  useEffect(() => {
    if (user?.role === 'FLEET_MANAGER') {
      loadVehicles();
    }
  }, [user, loadVehicles]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/vehicles', {
        method: 'POST',
        body: JSON.stringify({
          registrationNumber: form.registrationNumber,
          make: form.make,
          model: form.model,
          currentOdometer: Number(form.currentOdometer),
          dateIntervalDays: Number(form.dateIntervalDays),
          mileageIntervalKm: Number(form.mileageIntervalKm),
          gracePeriodDays: Number(form.gracePeriodDays),
        }),
      });
      setShowCreateModal(false);
      setForm({
        registrationNumber: '',
        make: '',
        model: '',
        currentOdometer: '0',
        dateIntervalDays: '90',
        mileageIntervalKm: '10000',
        gracePeriodDays: '7',
      });
      await loadVehicles();
      await refreshAlerts();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create vehicle');
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchiveToggle = async (v: Vehicle) => {
    try {
      await apiFetch(`/api/vehicles/${v.id}/${v.isArchived ? 'restore' : 'archive'}`, {
        method: 'POST',
      });
      await loadVehicles();
      await refreshAlerts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    }
  };

  if (user && user.role !== 'FLEET_MANAGER') {
    return (
      <AppShell>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
          Only Fleet Managers can access the full fleet vehicle directory. Use{' '}
          <Link href="/services" className="font-semibold underline">
            Service Records
          </Link>{' '}
          to view vehicles assigned to you.
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Fleet Vehicles</h1>
          <p className="text-sm text-slate-500">
            Manage registration, odometer readings, and date/mileage maintenance intervals.
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          Add Vehicle
        </button>
      </div>

      {/* Controls */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search registration, make, or model..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white"
          />
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
          <button
            onClick={() => setShowArchived(false)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              !showArchived ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Active Fleet
          </button>
          <button
            onClick={() => setShowArchived(true)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              showArchived ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Archived
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-44 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
      ) : vehicles.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
          <Truck className="mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">
            No {showArchived ? 'archived' : 'active'} vehicles found.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {vehicles.map((v, idx) => (
            <motion.div
              key={v.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.03 }}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:border-indigo-300 hover:shadow-md"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/vehicles/${v.id}`}
                      className="text-base font-bold text-slate-900 hover:text-indigo-600"
                    >
                      {v.registrationNumber}
                    </Link>
                    <p className="text-xs font-medium text-slate-500">
                      {v.make} {v.model}
                    </p>
                  </div>
                  {v.activeServiceStatus && (
                    <StatusBadge status={v.activeServiceStatus} isOverdue={v.isOverdue} />
                  )}
                </div>

                <div className="mt-4 space-y-2 text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-slate-500">
                      <Gauge className="h-3.5 w-3.5" /> Current Odometer
                    </span>
                    <span className="font-semibold text-slate-900">
                      {v.currentOdometer.toLocaleString()} km
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-slate-500">
                      <Calendar className="h-3.5 w-3.5" /> Intervals
                    </span>
                    <span className="font-medium text-slate-800">
                      {v.dateIntervalDays}d / {v.mileageIntervalKm.toLocaleString()} km
                    </span>
                  </div>
                  {v.dueEvaluation && (
                    <div className="rounded-xl bg-slate-50 p-2.5 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Next Due Odo:</span>
                        <span className="font-semibold text-slate-800">
                          {v.dueEvaluation.nextDueOdometer.toLocaleString()} km
                        </span>
                      </div>
                      <div className="mt-0.5 flex justify-between">
                        <span className="text-slate-500">Next Due Date:</span>
                        <span className="font-semibold text-slate-800">
                          {v.dueEvaluation.nextDueDate.slice(0, 10)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <button
                  onClick={() => handleArchiveToggle(v)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  {v.isArchived ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" /> Restore
                    </>
                  ) : (
                    <>
                      <Archive className="h-3.5 w-3.5" /> Archive
                    </>
                  )}
                </button>
                <Link
                  href={`/vehicles/${v.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-500"
                >
                  Details &amp; History <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Create Vehicle Modal */}
      <AnimatePresence>
        {showCreateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowCreateModal(false)}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="relative z-10 w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">Add New Vehicle</h2>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleCreate} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Registration #
                    </label>
                    <input
                      required
                      value={form.registrationNumber}
                      onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
                      placeholder="VAN-105"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Make</label>
                    <input
                      required
                      value={form.make}
                      onChange={(e) => setForm({ ...form, make: e.target.value })}
                      placeholder="Ford"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Model</label>
                    <input
                      required
                      value={form.model}
                      onChange={(e) => setForm({ ...form, model: e.target.value })}
                      placeholder="Transit"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Current Odometer (km)
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={form.currentOdometer}
                      onChange={(e) => setForm({ ...form, currentOdometer: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Grace Period (days)
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={form.gracePeriodDays}
                      onChange={(e) => setForm({ ...form, gracePeriodDays: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Date Interval (days)
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={form.dateIntervalDays}
                      onChange={(e) => setForm({ ...form, dateIntervalDays: e.target.value })}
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
                      required
                      value={form.mileageIntervalKm}
                      onChange={(e) => setForm({ ...form, mileageIntervalKm: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {formError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {formError}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
                  >
                    {submitting ? 'Saving...' : 'Create Vehicle'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </AppShell>
  );
}
