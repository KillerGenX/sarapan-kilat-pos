import { supabase } from "@/lib/supabase/client";
import type { CommissionType, PriceTier, PricingScheme, PricingSchemeRate } from "@/types/database";

export async function listPriceTiers(includeInactive = false): Promise<PriceTier[]> {
  let query = supabase.from("price_tiers").select("*").order("sort_order", { ascending: true }).order("selling_price", { ascending: false });
  if (!includeInactive) {
    query = query.eq("is_active", true);
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as PriceTier[];
}

export async function createPriceTier(input: {
  code: string;
  name: string;
  selling_price: number;
  sort_order?: number;
}): Promise<PriceTier> {
  const { data, error } = await supabase
    .from("price_tiers")
    .insert({
      code: input.code.trim().toUpperCase().replace(/\s+/g, "_"),
      name: input.name.trim(),
      selling_price: Math.max(0, Math.round(input.selling_price)),
      sort_order: input.sort_order ?? 10,
      is_active: true,
    })
    .select()
    .single();
  if (error) throw error;
  return data as PriceTier;
}

export async function updatePriceTier(
  id: string,
  input: Partial<Pick<PriceTier, "name" | "selling_price" | "sort_order" | "is_active">>
): Promise<PriceTier> {
  const { data, error } = await supabase.from("price_tiers").update(input).eq("id", id).select().single();
  if (error) throw error;
  return data as PriceTier;
}

export async function listPricingSchemes(includeInactive = false): Promise<PricingScheme[]> {
  let query = supabase
    .from("pricing_schemes")
    .select("*, rates:pricing_scheme_rates(*)")
    .order("created_at", { ascending: true });
  if (!includeInactive) {
    query = query.eq("is_active", true);
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((s) => ({
    ...(s as PricingScheme),
    rates: ((s as { rates?: PricingSchemeRate[] }).rates ?? []).map((r) => ({
      ...r,
      margin_value: Number(r.margin_value),
    })),
  }));
}

export async function savePricingSchemeWithRates(input: {
  id?: string;
  code: string;
  name: string;
  commission_type: CommissionType;
  description: string;
  is_active: boolean;
  rates: { tier_id: string; margin_value: number }[];
}): Promise<PricingScheme> {
  let schemeId = input.id;

  if (schemeId) {
    const { error } = await supabase
      .from("pricing_schemes")
      .update({
        name: input.name.trim(),
        commission_type: input.commission_type,
        description: input.description.trim(),
        is_active: input.is_active,
      })
      .eq("id", schemeId);
    if (error) throw error;
  } else {
    const { data, error } = await supabase
      .from("pricing_schemes")
      .insert({
        code: input.code.trim().toUpperCase().replace(/\s+/g, "_"),
        name: input.name.trim(),
        commission_type: input.commission_type,
        description: input.description.trim(),
        is_active: true,
      })
      .select()
      .single();
    if (error) throw error;
    schemeId = (data as PricingScheme).id;
  }

  for (const r of input.rates) {
    const { error } = await supabase
      .from("pricing_scheme_rates")
      .upsert(
        {
          scheme_id: schemeId,
          tier_id: r.tier_id,
          margin_value: Math.max(0, Number(r.margin_value || 0)),
        },
        { onConflict: "scheme_id,tier_id" }
      );
    if (error) throw error;
  }

  const all = await listPricingSchemes(true);
  const found = all.find((s) => s.id === schemeId);
  if (!found) throw new Error("Gagal memuat ulang skema harga.");
  return found;
}
