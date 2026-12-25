import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isSchemaMissingError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const msg = String((err as { message?: string }).message ?? "").toLowerCase();
  const code = String((err as { code?: string }).code ?? "");
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table")
  );
}

export function getErrorMessage(err: unknown): string {
  if (isSchemaMissingError(err)) {
    return "Tabel database Supabase belum dibuat. Silakan jalankan supabase/01_schema.sql dan file seed di Supabase SQL Editor.";
  }
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message: unknown }).message);
  }
  return "Terjadi kesalahan. Silakan coba lagi.";
}

export function parseNumericInput(raw: string): number {
  const cleaned = raw.replace(/[^\d]/g, "");
  return cleaned ? Number.parseInt(cleaned, 10) : 0;
}
