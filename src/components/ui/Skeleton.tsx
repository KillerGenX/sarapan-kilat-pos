import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export function RefreshingBar({
  active,
  label = "Memperbarui data...",
}: {
  active: boolean;
  label?: string;
}) {
  if (!active) return null;
  return (
    <div className="space-y-1.5" role="status" aria-live="polite">
      <div className="h-1 w-full bg-blue-100 rounded-full overflow-hidden">
        <div className="h-full w-1/2 bg-gradient-to-r from-brand-royal via-brand-yellow to-brand-royal rounded-full animate-indeterminate" />
      </div>
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-brand-royal">
        <RefreshCw className="w-3 h-3 animate-spin" />
        <span>{label}</span>
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Memuat Dashboard BI">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-14 rounded-xl bg-slate-200/70 border border-slate-200" />
        ))}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-6 gap-3.5">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="h-24 rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5"
          >
            <div className="h-3 w-20 bg-slate-200 rounded" />
            <div className="h-6 w-28 bg-slate-200 rounded" />
            <div className="h-2.5 w-24 bg-slate-100 rounded" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 h-80 rounded-2xl bg-white border border-slate-200 p-5">
          <div className="h-4 w-56 bg-slate-200 rounded mb-4" />
          <div className="h-60 rounded-xl bg-slate-100" />
        </div>
        <div className="xl:col-span-4 h-80 rounded-2xl bg-white border border-slate-200 p-5">
          <div className="h-4 w-40 bg-slate-200 rounded mb-4" />
          <div className="h-60 rounded-xl bg-slate-100" />
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden animate-pulse">
      <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex gap-4">
        {Array.from({ length: cols }).map((_, idx) => (
          <div key={idx} className="h-3 flex-1 bg-slate-200 rounded" />
        ))}
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="px-4 py-3.5 flex gap-4">
            {Array.from({ length: cols }).map((_, cIdx) => (
              <div key={cIdx} className="h-3.5 flex-1 bg-slate-100 rounded" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PosCardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3 animate-pulse" aria-busy="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="space-y-1.5 flex-1">
              <div className="h-4 w-1/2 bg-slate-200 rounded" />
              <div className="h-3 w-1/3 bg-slate-100 rounded" />
            </div>
            <div className="h-7 w-16 bg-slate-200 rounded-full" />
          </div>
          <div className="h-10 w-full bg-slate-100 rounded-xl" />
        </div>
      ))}
    </div>
  );
}

export function ErrorRetryCard({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="bg-white rounded-2xl border border-red-200 p-6 text-center space-y-3 shadow-card">
      <div className="w-11 h-11 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
        <AlertTriangle className="w-5 h-5" />
      </div>
      <div className="space-y-1">
        <h3 className="text-sm font-bold text-slate-900">Gagal Memuat Data</h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto">{message}</p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-brand-royal hover:bg-brand-royal-hover text-white text-xs font-bold transition active:scale-[0.98]"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        <span>Coba Lagi</span>
      </button>
    </div>
  );
}
