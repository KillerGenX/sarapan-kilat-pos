import { supabase } from "@/lib/supabase/client";
import type { Branch } from "@/types/database";

export async function listBranches(includeInactive = false): Promise<Branch[]> {
  let query = supabase.from("branches").select("*").order("sort_order", { ascending: true }).order("name", { ascending: true });
  if (!includeInactive) {
    query = query.eq("is_active", true);
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Branch[];
}

export async function createBranch(input: {
  code: string;
  name: string;
  pic_name?: string;
  address?: string;
  monthly_target?: number;
  sort_order?: number;
}): Promise<Branch> {
  const { data, error } = await supabase
    .from("branches")
    .insert({
      code: input.code.trim().toUpperCase().replace(/\s+/g, "_"),
      name: input.name.trim(),
      pic_name: input.pic_name?.trim() ?? "",
      address: input.address?.trim() ?? "",
      monthly_target: Math.max(0, Math.round(input.monthly_target ?? 150000000)),
      sort_order: input.sort_order ?? 10,
      is_active: true,
    })
    .select()
    .single();
  if (error) throw error;
  return data as Branch;
}

export async function updateBranch(
  id: string,
  input: Partial<Pick<Branch, "name" | "pic_name" | "address" | "monthly_target" | "sort_order" | "is_active">>
): Promise<Branch> {
  const { data, error } = await supabase.from("branches").update(input).eq("id", id).select().single();
  if (error) throw error;
  return data as Branch;
}
