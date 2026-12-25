import { supabase } from "@/lib/supabase/client";
import type { CashOut, OwnerExpense } from "@/types/database";

export async function listCashOutsByShift(shiftId: string): Promise<CashOut[]> {
  const { data, error } = await supabase
    .from("cash_outs")
    .select("*")
    .eq("shift_id", shiftId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as CashOut[];
}

export async function listCashOutsByRange(filters: {
  startDate?: string;
  endDate?: string;
  branchId?: string;
}): Promise<CashOut[]> {
  let query = supabase
    .from("cash_outs")
    .select("*, branch:branches(*)")
    .order("shift_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (filters.startDate) query = query.gte("shift_date", filters.startDate);
  if (filters.endDate) query = query.lte("shift_date", filters.endDate);
  if (filters.branchId && filters.branchId !== "all") query = query.eq("branch_id", filters.branchId);

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as CashOut[];
}

export async function createCashOut(input: {
  shiftId: string;
  shiftDate: string;
  branchId: string;
  category: string;
  description: string;
  amount: number;
  proofPhotoUrl?: string | null;
}): Promise<CashOut> {
  const { data, error } = await supabase
    .from("cash_outs")
    .insert({
      shift_id: input.shiftId,
      shift_date: input.shiftDate,
      branch_id: input.branchId,
      category: input.category,
      description: input.description.trim(),
      amount: Math.max(1, Math.round(input.amount)),
      proof_photo_url: input.proofPhotoUrl ?? null,
    })
    .select()
    .single();
  if (error) throw error;
  return data as CashOut;
}

export async function deleteCashOut(id: string): Promise<void> {
  const { error } = await supabase.from("cash_outs").delete().eq("id", id);
  if (error) throw error;
}

export async function listOwnerExpenses(filters?: {
  startDate?: string;
  endDate?: string;
  branchId?: string;
}): Promise<OwnerExpense[]> {
  let query = supabase
    .from("owner_expenses")
    .select("*, branch:branches(*)")
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (filters?.startDate) query = query.gte("expense_date", filters.startDate);
  if (filters?.endDate) query = query.lte("expense_date", filters.endDate);
  if (filters?.branchId && filters.branchId !== "all") {
    query = filters.branchId === "owner_general"
      ? query.is("branch_id", null)
      : query.eq("branch_id", filters.branchId);
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as OwnerExpense[];
}

export async function createOwnerExpense(input: {
  expenseDate: string;
  branchId: string | null;
  category: string;
  description: string;
  amount: number;
  proofPhotoUrl?: string | null;
}): Promise<OwnerExpense> {
  const { data, error } = await supabase
    .from("owner_expenses")
    .insert({
      expense_date: input.expenseDate,
      branch_id: input.branchId || null,
      category: input.category,
      description: input.description.trim(),
      amount: Math.max(1, Math.round(input.amount)),
      proof_photo_url: input.proofPhotoUrl ?? null,
    })
    .select("*, branch:branches(*)")
    .single();
  if (error) throw error;
  return data as OwnerExpense;
}

export async function updateOwnerExpense(
  id: string,
  input: {
    expenseDate: string;
    branchId: string | null;
    category: string;
    description: string;
    amount: number;
  }
): Promise<OwnerExpense> {
  const { data, error } = await supabase
    .from("owner_expenses")
    .update({
      expense_date: input.expenseDate,
      branch_id: input.branchId || null,
      category: input.category,
      description: input.description.trim(),
      amount: Math.max(1, Math.round(input.amount)),
    })
    .eq("id", id)
    .select("*, branch:branches(*)")
    .single();
  if (error) throw error;
  return data as OwnerExpense;
}

export async function deleteOwnerExpense(id: string): Promise<void> {
  const { error } = await supabase.from("owner_expenses").delete().eq("id", id);
  if (error) throw error;
}
