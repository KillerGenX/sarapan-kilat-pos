import { supabase } from "@/lib/supabase/client";
import { calculateShiftCashAudit } from "@/lib/domain/cashAudit";
import type { Shift } from "@/types/database";

export async function getShiftByDateAndBranch(shiftDate: string, branchId: string): Promise<Shift | null> {
  const { data, error } = await supabase
    .from("shifts")
    .select("*, branch:branches(*)")
    .eq("shift_date", shiftDate)
    .eq("branch_id", branchId)
    .maybeSingle();
  if (error) throw error;
  return (data as Shift) ?? null;
}

export async function listShifts(filters?: {
  startDate?: string;
  endDate?: string;
  branchId?: string;
}): Promise<Shift[]> {
  let query = supabase
    .from("shifts")
    .select("*, branch:branches(*)")
    .order("shift_date", { ascending: false })
    .order("opened_at", { ascending: false });

  if (filters?.startDate) query = query.gte("shift_date", filters.startDate);
  if (filters?.endDate) query = query.lte("shift_date", filters.endDate);
  if (filters?.branchId && filters.branchId !== "all") query = query.eq("branch_id", filters.branchId);

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Shift[];
}

export async function openShift(input: {
  shiftDate: string;
  branchId: string;
  staffName: string;
  openedBy: string | null;
  openingCash: number;
}): Promise<Shift> {
  const { data, error } = await supabase
    .from("shifts")
    .insert({
      shift_date: input.shiftDate,
      branch_id: input.branchId,
      staff_name: input.staffName.trim(),
      opened_by: input.openedBy,
      opened_at: new Date().toISOString(),
      opening_cash: Math.max(0, Math.round(input.openingCash)),
      expected_cash: Math.max(0, Math.round(input.openingCash)),
      status: "open",
      is_locked: false,
    })
    .select("*, branch:branches(*)")
    .single();
  if (error) throw error;
  return data as Shift;
}

export async function closeShift(input: {
  shiftId: string;
  openingCash: number;
  totalSales: number;
  qrisAmount: number;
  transferAmount: number;
  cashPaidToConsignors: number;
  totalCashOuts: number;
  ownerTransferAmount: number;
  actualCash: number;
  proofPhotoUrl?: string | null;
  notes?: string;
}): Promise<Shift> {
  const audit = calculateShiftCashAudit({
    openingCash: input.openingCash,
    totalSales: input.totalSales,
    qrisAmount: input.qrisAmount,
    transferAmount: input.transferAmount,
    cashPaidToConsignors: input.cashPaidToConsignors,
    totalCashOuts: input.totalCashOuts,
    ownerTransferAmount: input.ownerTransferAmount,
    actualCash: input.actualCash,
  });

  const payload: Record<string, unknown> = {
    qris_amount: Math.max(0, Math.round(input.qrisAmount)),
    transfer_amount: Math.max(0, Math.round(input.transferAmount)),
    owner_transfer_amount: Math.max(0, Math.round(input.ownerTransferAmount)),
    actual_cash: Math.round(input.actualCash),
    expected_cash: audit.expectedCash,
    cash_variance: audit.variance,
    status: "closed",
    is_locked: true,
    closed_at: new Date().toISOString(),
    notes: input.notes?.trim() ?? "",
  };
  if (input.proofPhotoUrl !== undefined) {
    payload.proof_photo_url = input.proofPhotoUrl;
  }

  const { data, error } = await supabase
    .from("shifts")
    .update(payload)
    .eq("id", input.shiftId)
    .select("*, branch:branches(*)")
    .single();
  if (error) throw error;
  return data as Shift;
}

export async function toggleShiftLock(shiftId: string, isLocked: boolean): Promise<Shift> {
  const { data, error } = await supabase
    .from("shifts")
    .update({
      is_locked: isLocked,
      status: isLocked ? "closed" : "open",
    })
    .eq("id", shiftId)
    .select("*, branch:branches(*)")
    .single();
  if (error) throw error;
  return data as Shift;
}

export async function updateShiftAuditAmounts(
  shiftId: string,
  input: {
    openingCash: number;
    qrisAmount: number;
    transferAmount: number;
    ownerTransferAmount: number;
    actualCash: number | null;
    totalSales: number;
    cashPaidToConsignors: number;
    totalCashOuts: number;
    notes: string;
  }
): Promise<Shift> {
  const audit = calculateShiftCashAudit(input);
  const { data, error } = await supabase
    .from("shifts")
    .update({
      opening_cash: Math.round(input.openingCash),
      qris_amount: Math.round(input.qrisAmount),
      transfer_amount: Math.round(input.transferAmount),
      owner_transfer_amount: Math.round(input.ownerTransferAmount),
      actual_cash: input.actualCash === null ? null : Math.round(input.actualCash),
      expected_cash: audit.expectedCash,
      cash_variance: audit.variance,
      notes: input.notes.trim(),
    })
    .eq("id", shiftId)
    .select("*, branch:branches(*)")
    .single();
  if (error) throw error;
  return data as Shift;
}
