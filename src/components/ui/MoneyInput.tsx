"use client";

import React from "react";
import { X } from "lucide-react";
import { cn, parseNumericInput } from "@/lib/utils";

interface MoneyInputProps {
  id?: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (val: string) => void;
  disabled?: boolean;
  highlight?: boolean;
  placeholder?: string;
  presets?: number[];
  required?: boolean;
  className?: string;
}

export function MoneyInput({
  id,
  label,
  hint,
  value,
  onChange,
  disabled = false,
  highlight = false,
  placeholder = "0",
  presets,
  required = false,
  className,
}: MoneyInputProps) {
  const showClear = !disabled && value.trim() !== "" && value !== "0";

  return (
    <div className={className}>
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700 mb-1">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500 pointer-events-none select-none">
          Rp
        </span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          value={value}
          onChange={(e) => {
            const raw = e.target.value;
            if (raw.trim() === "") {
              onChange("");
              return;
            }
            const digitsOnly = raw.replace(/[^0-9]/g, "");
            if (digitsOnly === "") {
              onChange("");
              return;
            }
            const n = parseNumericInput(digitsOnly);
            onChange(n.toLocaleString("id-ID"));
          }}
          className={cn(
            "w-full h-12 pl-10 rounded-xl border text-base font-bold tabular-nums outline-none transition disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed",
            showClear ? "pr-10" : "pr-4",
            highlight
              ? "border-brand-royal bg-blue-50/40 text-brand-navy focus:ring-2 focus:ring-brand-royal/20"
              : "border-slate-300 bg-slate-50 text-slate-900 focus:bg-white focus:border-brand-royal focus:ring-2 focus:ring-brand-royal/20"
          )}
        />
        {showClear && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Kosongkan ${label}`}
            onClick={() => onChange("")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-600 flex items-center justify-center transition active:scale-90"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      {presets && presets.length > 0 && !disabled && (
        <div className="flex gap-2 mt-2 flex-wrap">
          {presets.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onChange(preset === 0 ? "0" : preset.toLocaleString("id-ID"))}
              className="flex-1 min-w-[60px] py-1.5 px-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 transition active:scale-[0.97]"
            >
              {preset === 0 ? "Rp 0" : preset >= 1000 ? `${preset / 1000}rb` : `${preset}`}
            </button>
          ))}
        </div>
      )}
      {hint && <p className="text-[11px] text-slate-500 mt-1">{hint}</p>}
    </div>
  );
}
