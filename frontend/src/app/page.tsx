'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Wrench,
  ArrowUpRight,
  Users,
  BarChart3,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';
import { DashboardData, ServiceStatus } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';

const STATUS_LABELS: Record<ServiceStatus, { label: string; color: string }> = {
  DUE: { label: 'Due', color: 'bg-amber-500' },
  BOOKED: { label: 'Booked', color: 'bg-sky-500' },
  IN_SERVICE: { label: 'In Service', color: 'bg-indigo-500' },
  COMPLETED: { label: 'Completed', color: 'bg-emerald-500' },
};

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await apiFetch<DashboardData>('/api/dashboard');
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load dashboard');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const kpiCards = data
    ? [
        {
          label: 'Vehicles Due',
          value: data.kpis.vehiclesDue,
          icon: Clock,
          accent: 'text-amber-600 bg-amber-50 border-amber-200',
          href: '/services?status=DUE',
        },
        {
          label: 'Currently In Service',
          value: data.kpis.vehiclesInService,
          icon: Wrench,
          accent: 'text-indigo-600 bg-indigo-50 border-indigo-200',
          href: '/services?status=IN_SERVICE',
        },
        {
          label: 'Completed This Week',
          value: data.kpis.completedThisWeek,
          icon: CheckCircle2,
          accent: 'text-emerald-600 bg-emerald-50 border-emerald-200',
          href: '/services?status=COMPLETED',
        },
        {
          label: 'Vehicles Overdue',
          value: data.kpis.vehiclesOverdue,
          icon: AlertTriangle,
          accent: 'text-rose-600 bg-rose-50 border-rose-200',
          href: '/alerts',
        },
      ]
    : [];

  const totalStatusCount = data?.byStatus.reduce((acc, s) => acc + s.count, 0) || 1;

  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Maintenance Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            {user?.role === 'FLEET_MANAGER'
              ? 'Live overview of fleet service health, workload, and 8-week completion trends.'
              : 'Overview of service records assigned to you and recent completion trends.'}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/services"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
          >
            View Service Records
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {loading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {data && (
        <div className="space-y-6">
          {/* Headline KPIs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {kpiCards.map((card, idx) => {
              const Icon = card.icon;
              return (
                <motion.div
                  key={card.label}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05 }}
                >
                  <Link
                    href={card.href}
                    className="group block rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        {card.label}
                      </span>
                      <span className={`rounded-xl border p-2 ${card.accent}`}>
                        <Icon className="h-4 w-4" />
                      </span>
                    </div>
                    <div className="mt-3 flex items-baseline justify-between">
                      <span className="text-3xl font-bold text-slate-900">{card.value}</span>
                      <span className="text-xs font-medium text-indigo-600 opacity-0 transition group-hover:opacity-100">
                        Inspect →
                      </span>
                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </div>

          {/* Charts & Breakdowns */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* 8-Week Chart */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-2"
            >
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-indigo-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    Services Completed (Last 8 Weeks)
                  </h2>
                </div>
                <span className="text-xs font-medium text-slate-400">Weekly throughput</span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.weeklyCompleted} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="weekLabel" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: '#f1f5f9' }}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Completed" fill="#4f46e5" radius={[8, 8, 0, 0]} maxBarSize={42} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </motion.div>

            {/* Status Breakdown */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
            >
              <h2 className="mb-4 text-base font-bold text-slate-900">Records by Status</h2>
              <div className="space-y-4">
                {data.byStatus.map((item) => {
                  const cfg = STATUS_LABELS[item.status];
                  const pct = Math.round((item.count / totalStatusCount) * 100);
                  return (
                    <div key={item.status}>
                      <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                        <span className="text-slate-700">{cfg.label}</span>
                        <span className="text-slate-500">
                          {item.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.5 }}
                          className={`h-full rounded-full ${cfg.color}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </div>

          {/* Breakdown by Technician */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
          >
            <div className="mb-4 flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">Workload by Technician</h2>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {data.byTechnician.map((tech) => (
                <div
                  key={tech.id}
                  className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-4"
                >
                  <div className="text-sm font-bold text-slate-900">{tech.name}</div>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-slate-500">Active Assigned</span>
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 font-bold text-indigo-700">
                      {tech.active}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-xs">
                    <span className="text-slate-500">Completed</span>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-700">
                      {tech.completed}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      )}
    </AppShell>
  );
}
