'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Upload, FileSpreadsheet, CheckCircle2, XCircle, Download } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';
import { CsvUploadResponse } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';

const SAMPLE_CSV = `registration_number,odometer
VAN-101,45200
VAN-102,12000
TRK-201,98750
UNKNOWN-999,50000
VAN-103,not-a-number
`;

export default function BulkOdometerCsvPage() {
  const { user, refreshAlerts } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CsvUploadResponse | null>(null);

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-odometer-upload.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const data = await apiFetch<CsvUploadResponse>('/api/csv/odometer', {
        method: 'POST',
        body: formData,
      });
      setResult(data);
      await refreshAlerts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  if (user && user.role !== 'FLEET_MANAGER') {
    return (
      <AppShell>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
          Only Fleet Managers can perform bulk odometer CSV updates.
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Bulk Odometer CSV Upload
          </h1>
          <p className="text-sm text-slate-500">
            Upload a CSV of vehicle registrations and odometer readings. Valid rows apply even if
            others fail.
          </p>
        </div>
        <button
          onClick={handleDownloadSample}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
        >
          <Download className="h-4 w-4" />
          Download Sample CSV
        </button>
      </div>

      <form
        onSubmit={handleUpload}
        className="mb-6 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
      >
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/60 px-6 py-10 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
          <FileSpreadsheet className="mb-3 h-10 w-10 text-indigo-500" />
          <span className="text-sm font-semibold text-slate-800">
            {file ? file.name : 'Click to select a .csv file'}
          </span>
          <span className="mt-1 text-xs text-slate-500">
            Expected columns: <code>registration_number, odometer</code>
          </span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
        </label>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={!file || uploading}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {uploading ? 'Processing CSV...' : 'Upload & Process Readings'}
          </button>
        </div>
      </form>

      {result && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-500">Total Rows</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {result.summary.totalRows}
              </div>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="text-xs font-semibold text-emerald-700">Updated</div>
              <div className="mt-1 text-2xl font-bold text-emerald-800">
                {result.summary.updatedCount}
              </div>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
              <div className="text-xs font-semibold text-rose-700">Rejected</div>
              <div className="mt-1 text-2xl font-bold text-rose-800">
                {result.summary.rejectedCount}
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Row</th>
                  <th className="px-4 py-3">Vehicle</th>
                  <th className="px-4 py-3">Reading</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-4 py-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {result.report.map((row) => (
                  <tr key={row.rowNumber}>
                    <td className="px-4 py-3 font-medium text-slate-500">#{row.rowNumber}</td>
                    <td className="px-4 py-3 font-bold text-slate-900">{row.identifier}</td>
                    <td className="px-4 py-3 text-slate-700">{row.readingRaw}</td>
                    <td className="px-4 py-3">
                      {row.status === 'UPDATED' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Updated
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 font-semibold text-rose-700">
                          <XCircle className="h-3.5 w-3.5" /> Rejected
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{row.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>
      )}
    </AppShell>
  );
}
