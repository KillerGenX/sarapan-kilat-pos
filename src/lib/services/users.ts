import { supabase } from "@/lib/supabase/client";
import type { AppUser, SafeUser, UserRole } from "@/types/database";

export async function authenticateUser(username: string, pinCode: string): Promise<SafeUser | null> {
  const { data, error } = await supabase
    .from("app_users")
    .select("id, username, full_name, pin_code, role, branch_id, is_active, branch:branches(name)")
    .eq("username", username.trim().toLowerCase())
    .eq("is_active", true)
    .maybeSingle();

  if (error) throw error;
  if (!data || data.pin_code !== pinCode.trim()) return null;

  const branchObj = data.branch as unknown as { name?: string } | { name?: string }[] | null;
  const branchName = Array.isArray(branchObj) ? branchObj[0]?.name ?? null : branchObj?.name ?? null;

  return {
    id: data.id,
    username: data.username,
    full_name: data.full_name,
    role: data.role as UserRole,
    branch_id: data.branch_id,
    branch_name: branchName,
  };
}

export async function listUsers(): Promise<AppUser[]> {
  const { data, error } = await supabase
    .from("app_users")
    .select("*, branch:branches(*)")
    .order("role", { ascending: true })
    .order("username", { ascending: true });
  if (error) throw error;
  return (data ?? []) as AppUser[];
}

export async function createUser(input: {
  username: string;
  full_name: string;
  pin_code: string;
  role: UserRole;
  branch_id: string | null;
}): Promise<AppUser> {
  const { data, error } = await supabase
    .from("app_users")
    .insert({
      username: input.username.trim().toLowerCase(),
      full_name: input.full_name.trim(),
      pin_code: input.pin_code.trim(),
      role: input.role,
      branch_id: input.role === "owner" ? null : input.branch_id,
      is_active: true,
    })
    .select()
    .single();
  if (error) throw error;
  return data as AppUser;
}

export async function updateUser(
  id: string,
  input: Partial<Pick<AppUser, "full_name" | "pin_code" | "role" | "branch_id" | "is_active">>
): Promise<AppUser> {
  const { data, error } = await supabase.from("app_users").update(input).eq("id", id).select().single();
  if (error) throw error;
  return data as AppUser;
}
