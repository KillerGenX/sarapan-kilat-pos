import { supabase } from "@/lib/supabase/client";
import type { Consignor, PortalLookupResult } from "@/types/database";

function randomCodeDigits(): string {
  return String(1000 + Math.floor(Math.random() * 9000));
}

function normalizeAccessCode(raw?: string | null): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  const digits = raw.replace(/[^0-9]/g, "");
  if (!digits) return undefined;
  if (digits.length !== 4) {
    throw new Error("Kode unik harus terdiri dari tepat 4 angka (setelah SK-).");
  }
  return `SK-${digits}`;
}

function isRpcMissingError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = String((err as { code?: string }).code ?? "");
  const msg = String((err as { message?: string }).message ?? "").toLowerCase();
  return (
    code === "42883" ||
    code === "PGRST202" ||
    msg.includes("could not find the function") ||
    msg.includes("does not exist")
  );
}

export async function listConsignors(includeInactive = false): Promise<Consignor[]> {
  let query = supabase
    .from("consignors")
    .select("*, scheme:pricing_schemes(*, rates:pricing_scheme_rates(*))")
    .order("name", { ascending: true });
  if (!includeInactive) {
    query = query.eq("is_active", true);
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Consignor[];
}

export async function createConsignor(input: {
  name: string;
  scheme_id: string;
  custom_margin_10k?: number | null;
  custom_margin_5k?: number | null;
  phone?: string;
  bank_account?: string;
  notes?: string;
  access_code?: string | null;
  broadcast_opt_in?: boolean;
}): Promise<Consignor> {
  const payload: Record<string, unknown> = {
    name: input.name.trim(),
    scheme_id: input.scheme_id,
    custom_margin_10k: input.custom_margin_10k ?? null,
    custom_margin_5k: input.custom_margin_5k ?? null,
    phone: input.phone?.trim() ?? "",
    bank_account: input.bank_account?.trim() ?? "",
    notes: input.notes?.trim() ?? "",
    broadcast_opt_in: input.broadcast_opt_in ?? true,
    is_active: true,
  };
  const normalizedCode = normalizeAccessCode(input.access_code);
  if (normalizedCode) {
    payload.access_code = normalizedCode;
  }

  const { data, error } = await supabase.from("consignors").insert(payload).select().single();
  if (error) throw error;
  return data as Consignor;
}

export async function updateConsignor(
  id: string,
  input: Partial<
    Pick<
      Consignor,
      | "name"
      | "scheme_id"
      | "custom_margin_10k"
      | "custom_margin_5k"
      | "phone"
      | "bank_account"
      | "notes"
      | "access_code"
      | "broadcast_opt_in"
      | "is_active"
    >
  >
): Promise<Consignor> {
  const payload: Record<string, unknown> = { ...input };
  if ("access_code" in input) {
    const normalized = normalizeAccessCode(input.access_code);
    if (normalized) {
      payload.access_code = normalized;
    } else {
      delete payload.access_code;
    }
  }

  const { data, error } = await supabase.from("consignors").update(payload).eq("id", id).select().single();
  if (error) throw error;
  return data as Consignor;
}

export async function regenerateConsignorCode(id: string): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = `SK-${randomCodeDigits()}`;
    const { data, error } = await supabase
      .from("consignors")
      .update({ access_code: candidate })
      .eq("id", id)
      .select("access_code")
      .single();

    if (!error && data?.access_code) {
      return String(data.access_code);
    }
    if (error && (error as { code?: string }).code !== "23505") {
      throw error;
    }
  }
  throw new Error("Gagal membuat kode unik baru. Silakan coba lagi.");
}

export async function lookupConsignorPortal(params: {
  phone: string;
  codeDigits: string;
  startDate?: string;
  endDate?: string;
}): Promise<PortalLookupResult> {
  const digits = params.codeDigits.replace(/[^0-9]/g, "");
  if (params.phone.replace(/[^0-9]/g, "").length < 8) {
    return {
      ok: false,
      code: "invalid_input",
      message: "Masukkan nomor WhatsApp yang valid (minimal 8 digit).",
    };
  }
  if (digits.length !== 4) {
    return {
      ok: false,
      code: "invalid_input",
      message: "Masukkan tepat 4 angka kode unik Anda (setelah SK-).",
    };
  }

  const { data, error } = await supabase.rpc("lookup_consignor_portal", {
    p_phone: params.phone.trim(),
    p_code: `SK-${digits}`,
    p_start_date: params.startDate ?? null,
    p_end_date: params.endDate ?? null,
  });

  if (error) {
    if (isRpcMissingError(error)) {
      return {
        ok: false,
        code: "rpc_missing",
        message: "Portal Cek Penitip belum diaktifkan. Pengelola perlu menjalankan supabase/04_consignor_portal.sql di Supabase SQL Editor.",
      };
    }
    throw error;
  }

  return data as PortalLookupResult;
}
