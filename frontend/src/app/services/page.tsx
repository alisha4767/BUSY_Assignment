'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Plus,
  Download,
  ChevronLeft,
  ChevronRight,
  X,
  Wrench,
  Calendar,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch, downloadCsvExport } from '@/lib/api';
import { ServiceRecord, ServiceStatus, TechnicianOption } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';

interface VehicleOption {
  id: string;
  registrationNumber: string;
  make: string;
  model: string;
  isArchived: boolean;
}

export default function ServicesPage() {
  const { user, refreshAlerts } = useAuth();
  const isManager = user?.role === 'FLEET_MANAGER';

  const [records, setRecords] = useState<ServiceRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Server-side query state
  const [search, setSearch] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [status, setStatus] = useState('');
  const [technicianId, setTechnicianId] = useState('');
  const [sortBy, setSortBy] = useState<'updatedAt' | 'scheduledDate' | 'status'>('updatedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [technicians, setTechnicians] = useState<TechnicianOption[]>([]);

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [newVehicleId, setNewVehicleId] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newTechIds, setNewTechIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const [vRes, tRes] = await Promise.all([
          apiFetch<{ vehicles: VehicleOption[] }>('/api/vehicles/options'),
          apiFetch<{ technicians: TechnicianOption[] }>('/api/auth/technicians'),
        ]);
        setVehicles(vRes.vehicles);
        setTechnicians(tRes.technicians);
      } catch {
        // ignore
      }
    };
    loadOptions();
  }, []);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        sortBy,
        sortOrder,
      });
      if (search.trim()) params.set('search', search.trim());
      if (vehicleId) params.set('vehicleId', vehicleId);
      if (status) params.set('status', status);
      if (technicianId) params.set('technicianId', technicianId);

      const data = await apiFetch<{
        records: ServiceRecord[];
        total: number;
        totalPages: number;
      }>(`/api/service-records?${params}`);

      setRecords(data.records);
      setTotal(data.total);
      setTotalPages(data.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load service records');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, sortBy, sortOrder, search, vehicleId, status, technicianId]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      await apiFetch('/api/service-records', {
        method: 'POST',
        body: JSON.stringify({
          vehicleId: newVehicleId,
          description: newDescription,
          technicianIds: newTechIds,
        }),
      });
      setShowCreate(false);
      setNewVehicleId('');
      setNewDescription('');
      setNewTechIds([]);
      setPage(1);
      await loadRecords();
      await refreshAlerts();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create record');
    } finally {
      setCreating(false);
    }
  };

  const toggleTechSelection = (id: string) => {
    setNewTechIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Service Records</h1>
          <p className="text-sm text-slate-500">
            {isManager
              ? 'Server-side search, filtering, and lifecycle tracking across the entire fleet.'
              : 'All maintenance records currently assigned to you.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => downloadCsvExport().catch((err) => setError(err.message))}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>

          {isManager && (
            <button
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              New Service Record
            </button>
          )}
        </div>
      </div>

      {/* Filters & Sorting */}
      <div className="mb-6 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search description or reg #..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-sm outline-none focus:border-indigo-500 focus:bg-white"
          />
        </div>

        <select
          value={vehicleId}
          onChange={(e) => {
            setVehicleId(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
        >
          <option value="">All Vehicles</option>
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.registrationNumber} ({v.make})
            </option>
          ))}
        </select>

        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
        >
          <option value="">All Statuses</option>
          {(['DUE', 'BOOKED', 'IN_SERVICE', 'COMPLETED'] as ServiceStatus[]).map((s) => (
            <option key={s} value={s}>
              {s.replace('_', ' ')}
            </option>
          ))}
        </select>

        {isManager ? (
          <select
            value={technicianId}
            onChange={(e) => {
              setTechnicianId(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          >
            <option value="">All Technicians</option>
            {technicians.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        ) : (
          <div className="flex items-center rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-500">
            Assigned to: {user?.name}
          </div>
        )}

        <select
          value={`${sortBy}:${sortOrder}`}
          onChange={(e) => {
            const [field, dir] = e.target.value.split(':') as [
              'updatedAt' | 'scheduledDate' | 'status',
              'asc' | 'desc',
            ];
            setSortBy(field);
            setSortOrder(dir);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
        >
          <option value="updatedAt:desc">Sort: Last Updated (Newest)</option>
          <option value="updatedAt:asc">Sort: Last Updated (Oldest)</option>
          <option value="scheduledDate:asc">Sort: Scheduled Date (Earliest)</option>
          <option value="scheduledDate:desc">Sort: Scheduled Date (Latest)</option>
          <option value="status:asc">Sort: Status (A–Z)</option>
        </select>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Results */}
      {loading ? (
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
      ) : records.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
          <Wrench className="mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">No matching service records found.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {records.map((rec, idx) => (
            <motion.div
              key={rec.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.025 }}
            >
              <Link
                href={`/services/${rec.id}`}
                className="block rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs transition hover:border-indigo-300 hover:shadow-md"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-800">
                        {rec.vehicle.registrationNumber}
                      </span>
                      <span className="text-xs text-slate-500">
                        {rec.vehicle.make} {rec.vehicle.model}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-slate-900">{rec.description}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {rec.scheduledDate
                          ? `Scheduled: ${rec.scheduledDate.slice(0, 10)}`
                          : `Due since: ${rec.dueDate.slice(0, 10)}`}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {rec.assignments.length > 0
                          ? rec.assignments.map((a) => a.technician.name).join(', ')
                          : 'Unassigned'}
                      </span>
                    </div>
                  </div>
                  <StatusBadge status={rec.status} isOverdue={rec.isOverdue} />
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      )}

      {/* Pagination */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-600 shadow-xs">
        <div>
          Total matches: <span className="font-bold text-slate-900">{total}</span> (Page{' '}
          <span className="font-bold text-slate-900">{page}</span> of{' '}
          <span className="font-bold text-slate-900">{totalPages}</span>)
        </div>
        <div className="flex items-center gap-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Prev
          </button>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Next <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Create Service Record Modal */}
      <AnimatePresence>
        {showCreate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowCreate(false)}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="relative z-10 w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">New Service Record</h2>
                <button
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Vehicle
                  </label>
                  <select
                    required
                    value={newVehicleId}
                    onChange={(e) => setNewVehicleId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="">Select a vehicle...</option>
                    {vehicles
                      .filter((v) => !v.isArchived)
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.registrationNumber} — {v.make} {v.model}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Work Description
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Describe required inspection, repair, or scheduled maintenance..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                    Assign Technicians (Optional)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {technicians.map((t) => {
                      const selected = newTechIds.includes(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => toggleTechSelection(t.id)}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            selected
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {t.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {createError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {createError}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
                  >
                    {creating ? 'Creating...' : 'Create Record'}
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
