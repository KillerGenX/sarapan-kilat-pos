import { supabase } from "@/lib/supabase/client";
import type { ConsignmentEntry, EntryPaymentMethod } from "@/types/database";

export async function listEntriesByShift(shiftId: string): Promise<ConsignmentEntry[]> {
  const { data, error } = await supabase
    .from("consignment_entries")
    .select("*, consignor:consignors(*), tier:price_tiers(*)")
    .eq("shift_id", shiftId)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as ConsignmentEntry[];
}

export async function listEntriesByRange(filters: {
  startDate?: string;
  endDate?: string;
  branchId?: string;
}): Promise<ConsignmentEntry[]> {
  const BATCH_SIZE = 1000;
  const allRows: ConsignmentEntry[] = [];
  let from = 0;

  while (true) {
    let query = supabase
      .from("consignment_entries")
      .select("*, consignor:consignors(*, scheme:pricing_schemes(name)), tier:price_tiers(*), branch:branches(*)")
      .order("shift_date", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + BATCH_SIZE - 1);

    if (filters.startDate) query = query.gte("shift_date", filters.startDate);
    if (filters.endDate) query = query.lte("shift_date", filters.endDate);
    if (filters.branchId && filters.branchId !== "all") query = query.eq("branch_id", filters.branchId);

    const { data, error } = await query;
    if (error) throw error;
    const batch = (data ?? []) as ConsignmentEntry[];
    allRows.push(...batch);
    if (batch.length < BATCH_SIZE) break;
    from += BATCH_SIZE;
  }

  return allRows;
}

export async function upsertConsignmentEntry(input: {
  shiftId: string;
  shiftDate: string;
  branchId: string;
  consignorId: string;
  tierId: string;
  qtyIn: number;
  qtyReturned: number;
  sellingPriceSnapshot: number;
  costPriceSnapshot: number;
  marginSnapshot: number;
  paymentMethod: EntryPaymentMethod;
}): Promise<ConsignmentEntry> {
  const cleanIn = Math.max(0, Math.round(input.qtyIn));
  const cleanRet = Math.max(0, Math.round(input.qtyReturned));
  if (cleanRet > cleanIn) {
    throw new Error(`Sisa (${cleanRet}) tidak boleh melebihi jumlah Masuk (${cleanIn}).`);
  }

  const { data, error } = await supabase
    .from("consignment_entries")
    .upsert(
      {
        shift_id: input.shiftId,
        shift_date: input.shiftDate,
        branch_id: input.branchId,
        consignor_id: input.consignorId,
        tier_id: input.tierId,
        qty_in: cleanIn,
        qty_returned: cleanRet,
        selling_price_snapshot: Math.round(input.sellingPriceSnapshot),
        cost_price_snapshot: Math.round(input.costPriceSnapshot),
        margin_snapshot: Math.round(input.marginSnapshot),
        payment_method: input.paymentMethod,
      },
      { onConflict: "shift_id,consignor_id,tier_id" }
    )
    .select()
    .single();
  if (error) throw error;
  return data as ConsignmentEntry;
}

export async function updateConsignorPaymentMethodForShift(
  shiftId: string,
  consignorId: string,
  paymentMethod: EntryPaymentMethod
): Promise<void> {
  const { error } = await supabase
    .from("consignment_entries")
    .update({ payment_method: paymentMethod })
    .eq("shift_id", shiftId)
    .eq("consignor_id", consignorId);
  if (error) throw error;
}
