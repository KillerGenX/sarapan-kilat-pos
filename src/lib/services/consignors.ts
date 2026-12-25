import { supabase } from "@/lib/supabase/client";
import type { Consignor } from "@/types/database";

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
  broadcast_opt_in?: boolean;
}): Promise<Consignor> {
  const { data, error } = await supabase
    .from("consignors")
    .insert({
      name: input.name.trim(),
      scheme_id: input.scheme_id,
      custom_margin_10k: input.custom_margin_10k ?? null,
      custom_margin_5k: input.custom_margin_5k ?? null,
      phone: input.phone?.trim() ?? "",
      bank_account: input.bank_account?.trim() ?? "",
      notes: input.notes?.trim() ?? "",
      broadcast_opt_in: input.broadcast_opt_in ?? true,
      is_active: true,
    })
    .select()
    .single();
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
      | "broadcast_opt_in"
      | "is_active"
    >
  >
): Promise<Consignor> {
  const { data, error } = await supabase.from("consignors").update(input).eq("id", id).select().single();
  if (error) throw error;
  return data as Consignor;
}
