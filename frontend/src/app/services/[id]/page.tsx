'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Send,
  UserPlus,
  UserMinus,
  Edit3,
  ShieldAlert,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';
import { ServiceRecord, ServiceStatus, TechnicianOption } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';

const LIFECYCLE_STEPS: ServiceStatus[] = ['DUE', 'BOOKED', 'IN_SERVICE', 'COMPLETED'];

export default function ServiceRecordDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, refreshAlerts } = useAuth();
  const isManager = user?.role === 'FLEET_MANAGER';

  const [record, setRecord] = useState<ServiceRecord | null>(null);
  const [technicians, setTechnicians] = useState<TechnicianOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Description edit
  const [editingDesc, setEditingDesc] = useState(false);
  const [descValue, setDescValue] = useState('');

  // Lifecycle transition inputs
  const [scheduledDate, setScheduledDate] = useState(
    new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  );
  const [completedOdometer, setCompletedOdometer] = useState('');
  const [transitionNote, setTransitionNote] = useState('');
  const [transitioning, setTransitioning] = useState(false);

  // Add note
  const [noteInput, setNoteInput] = useState('');
  const [addingNote, setAddingNote] = useState(false);

  // Assign technician
  const [selectedTechId, setSelectedTechId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [recRes, techRes] = await Promise.all([
        apiFetch<{ record: ServiceRecord }>(`/api/service-records/${id}`),
        apiFetch<{ technicians: TechnicianOption[] }>('/api/auth/technicians'),
      ]);
      setRecord(recRes.record);
      setDescValue(recRes.record.description);
      setCompletedOdometer(String(recRes.record.vehicle.currentOdometer));
      setTechnicians(techRes.technicians);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load service record');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveDescription = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    try {
      await apiFetch(`/api/service-records/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ description: descValue }),
      });
      setEditingDesc(false);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update description');
    }
  };

  const handleTransition = async (targetStatus: ServiceStatus) => {
    setActionError(null);
    setTransitioning(true);
    try {
      await apiFetch(`/api/service-records/${id}/transition`, {
        method: 'POST',
        body: JSON.stringify({
          targetStatus,
          ...(targetStatus === 'BOOKED' ? { scheduledDate } : {}),
          ...(targetStatus === 'COMPLETED' ? { completedOdometer: Number(completedOdometer) } : {}),
          ...(transitionNote.trim() ? { note: transitionNote.trim() } : {}),
        }),
      });
      setTransitionNote('');
      await load();
      await refreshAlerts();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Transition rejected by server');
    } finally {
      setTransitioning(false);
    }
  };

  const handleAssignTech = async () => {
    if (!selectedTechId) return;
    setActionError(null);
    try {
      await apiFetch(`/api/service-records/${id}/assignments`, {
        method: 'POST',
        body: JSON.stringify({ technicianId: selectedTechId }),
      });
      setSelectedTechId('');
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not assign technician');
    }
  };

  const handleUnassignTech = async (techId: string) => {
    setActionError(null);
    try {
      await apiFetch(`/api/service-records/${id}/assignments/${techId}`, {
        method: 'DELETE',
      });
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not remove technician');
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    setAddingNote(true);
    setActionError(null);
    try {
      await apiFetch(`/api/service-records/${id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ note: noteInput.trim() }),
      });
      setNoteInput('');
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not add note');
    } finally {
      setAddingNote(false);
    }
  };

  const assignedIds = new Set(record?.assignments.map((a) => a.technicianId) || []);
  const unassignedTechs = technicians.filter((t) => !assignedIds.has(t.id));

  return (
    <AppShell>
      <div className="mb-5">
        <Link
          href="/services"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Service Records
        </Link>
      </div>

      {loading ? (
        <div className="h-72 animate-pulse rounded-2xl bg-slate-200/70" />
      ) : !record ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          {error || 'Service record not found.'}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Header Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">
                    {record.vehicle.registrationNumber}
                  </span>
                  <span className="text-sm text-slate-500">
                    {record.vehicle.make} {record.vehicle.model} (
                    {record.vehicle.currentOdometer.toLocaleString()} km)
                  </span>
                </div>

                {editingDesc ? (
                  <form onSubmit={handleSaveDescription} className="mt-3 flex flex-wrap gap-2">
                    <input
                      value={descValue}
                      onChange={(e) => setDescValue(e.target.value)}
                      className="min-w-[280px] flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-indigo-500"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDesc(false);
                        setDescValue(record.description);
                      }}
                      className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <div className="mt-2 flex items-center gap-2">
                    <h1 className="text-xl font-bold text-slate-900">{record.description}</h1>
                    <button
                      onClick={() => setEditingDesc(true)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                      title="Edit description"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              <StatusBadge status={record.status} isOverdue={record.isOverdue} />
            </div>

            {/* Lifecycle Stepper */}
            <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {LIFECYCLE_STEPS.map((step, index) => {
                const currentIdx = LIFECYCLE_STEPS.indexOf(record.status);
                const isDone = index < currentIdx || record.status === 'COMPLETED';
                const isCurrent = step === record.status;
                return (
                  <div
                    key={step}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                      isCurrent
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                        : isDone
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-slate-50 text-slate-400'
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : (
                      <Clock className="h-4 w-4 shrink-0" />
                    )}
                    {step.replace('_', ' ')}
                  </div>
                );
              })}
            </div>
          </div>

          {actionError && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-start gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm font-medium text-rose-800"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{actionError}</span>
            </motion.div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Lifecycle Action Controls */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
              <h2 className="mb-4 text-base font-bold text-slate-900">Service Workflow Action</h2>
              {record.status === 'COMPLETED' ? (
                <div className="rounded-xl bg-emerald-50 p-4 text-xs font-medium text-emerald-800">
                  Completed on {record.completedAt?.slice(0, 10)} at{' '}
                  {record.completedOdometer?.toLocaleString()} km. Both date and mileage service
                  intervals were reset.
                </div>
              ) : (
                <div className="space-y-4">
                  {record.status === 'DUE' && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Scheduled Date (Required to Book)
                      </label>
                      <input
                        type="date"
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                      />
                    </div>
                  )}

                  {record.status === 'IN_SERVICE' && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Completion Odometer (km)
                      </label>
                      <input
                        type="number"
                        min={record.vehicle.currentOdometer}
                        value={completedOdometer}
                        onChange={(e) => setCompletedOdometer(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                      />
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Transition Note (Optional)
                    </label>
                    <input
                      type="text"
                      value={transitionNote}
                      onChange={(e) => setTransitionNote(e.target.value)}
                      placeholder="Add context for this status change..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {record.status === 'DUE' && (
                      <button
                        disabled={transitioning}
                        onClick={() => handleTransition('BOOKED')}
                        className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-500 disabled:opacity-60"
                      >
                        Book Service
                      </button>
                    )}
                    {record.status === 'BOOKED' && (
                      <button
                        disabled={transitioning}
                        onClick={() => handleTransition('IN_SERVICE')}
                        className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
                      >
                        Start Work (In Service)
                      </button>
                    )}
                    {record.status === 'IN_SERVICE' && (
                      <button
                        disabled={transitioning}
                        onClick={() => handleTransition('COMPLETED')}
                        className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
                      >
                        Complete Service &amp; Reset Intervals
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Assigned Technicians */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
              <h2 className="mb-4 text-base font-bold text-slate-900">Assigned Technicians</h2>
              {record.assignments.length === 0 ? (
                <p className="mb-4 text-xs text-slate-500">No technicians assigned yet.</p>
              ) : (
                <div className="mb-4 space-y-2">
                  {record.assignments.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2"
                    >
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          {a.technician.name}
                        </div>
                        <div className="text-xs text-slate-500">{a.technician.email}</div>
                      </div>
                      {isManager && (
                        <button
                          onClick={() => handleUnassignTech(a.technicianId)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                        >
                          <UserMinus className="h-3.5 w-3.5" /> Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {isManager && unassignedTechs.length > 0 && (
                <div className="flex gap-2">
                  <select
                    value={selectedTechId}
                    onChange={(e) => setSelectedTechId(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="">Select technician to assign...</option>
                    {unassignedTechs.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.email})
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={handleAssignTech}
                    disabled={!selectedTechId}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Assign
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Immutable Audit Timeline (Goal 9) */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Immutable Service Timeline
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                Append-only • Cannot be edited or deleted
              </span>
            </div>

            <div className="relative ml-3 space-y-5 border-l-2 border-slate-200 pl-6">
              {record.timelineEvents?.map((ev) => (
                <div key={ev.id} className="relative">
                  <span className="absolute -left-[31px] top-1 h-3 w-3 rounded-full border-2 border-white bg-indigo-600 shadow-xs" />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900">
                      {ev.eventType.replace(/_/g, ' ')}
                    </span>
                    <span className="text-slate-400">
                      {new Date(ev.createdAt).toLocaleString()} • {ev.actor.name}
                    </span>
                  </div>
                  {(ev.oldValue || ev.newValue) && (
                    <div className="mt-1 text-xs text-slate-600">
                      {ev.oldValue && (
                        <span className="line-through text-slate-400 mr-2">{ev.oldValue}</span>
                      )}
                      {ev.newValue && (
                        <span className="font-semibold text-slate-800">{ev.newValue}</span>
                      )}
                    </div>
                  )}
                  {ev.note && (
                    <p className="mt-1 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
                      {ev.note}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleAddNote} className="mt-6 flex gap-2 border-t border-slate-100 pt-4">
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Append an immutable work note to the timeline..."
                className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={addingNote || !noteInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" /> Add Note
              </button>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
