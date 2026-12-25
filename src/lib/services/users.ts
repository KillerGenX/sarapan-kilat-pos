import { supabase } from "@/lib/supabase/client";
import type { AppUser, AuthResult, SafeUser, UserRole } from "@/types/database";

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

export async function authenticateUserWithStatus(
  username: string,
  pinCode: string
): Promise<AuthResult> {
  const cleanUser = username.trim().toLowerCase();
  const cleanPin = pinCode.trim();

  if (!cleanUser || !cleanPin) {
    return {
      ok: false,
      code: "invalid_credentials",
      message: "Masukkan username dan PIN terlebih dahulu.",
    };
  }

  // Primary path: Server-side bcrypt verification + brute-force lockout RPC
  const { data: rpcData, error: rpcErr } = await supabase.rpc("verify_user_pin", {
    p_username: cleanUser,
    p_pin: cleanPin,
  });

  if (!rpcErr && rpcData) {
    const res = rpcData as {
      ok: boolean;
      code?: string;
      message?: string;
      remaining_attempts?: number;
      remaining_minutes?: number;
      user?: SafeUser;
    };
    if (res.ok && res.user) {
      return { ok: true, user: res.user };
    }
    return {
      ok: false,
      code: res.code ?? "invalid_credentials",
      message: res.message ?? "Username atau PIN tidak sesuai.",
      remainingAttempts: res.remaining_attempts,
      remainingMinutes: res.remaining_minutes,
    };
  }

  // Graceful fallback only if 03_security_and_analytics.sql hasn't been executed yet
  if (rpcErr && !isRpcMissingError(rpcErr)) {
    throw rpcErr;
  }

  const { data, error } = await supabase
    .from("app_users")
    .select("id, username, full_name, pin_code, role, branch_id, is_active, branch:branches(name)")
    .eq("username", cleanUser)
    .eq("is_active", true)
    .maybeSingle();

  if (error) throw error;
  if (!data || data.pin_code !== cleanPin) {
    return {
      ok: false,
      code: "invalid_credentials",
      message: "Username atau PIN tidak sesuai, atau akun sedang nonaktif.",
    };
  }

  const branchObj = data.branch as unknown as { name?: string } | { name?: string }[] | null;
  const branchName = Array.isArray(branchObj) ? branchObj[0]?.name ?? null : branchObj?.name ?? null;

  return {
    ok: true,
    user: {
      id: data.id,
      username: data.username,
      full_name: data.full_name,
      role: data.role as UserRole,
      branch_id: data.branch_id,
      branch_name: branchName,
    },
  };
}

export async function authenticateUser(username: string, pinCode: string): Promise<SafeUser | null> {
  const res = await authenticateUserWithStatus(username, pinCode);
  return res.ok ? res.user : null;
}

export async function listUsers(): Promise<AppUser[]> {
  const { data: rpcData, error: rpcErr } = await supabase.rpc("list_safe_users");
  if (!rpcErr && Array.isArray(rpcData)) {
    return rpcData as AppUser[];
  }
  if (rpcErr && !isRpcMissingError(rpcErr)) {
    throw rpcErr;
  }

  // Safe fallback (never requests pin_code / pin_hash)
  const { data, error } = await supabase
    .from("app_users")
    .select("id, username, full_name, role, branch_id, is_active, created_at, updated_at, branch:branches(*)")
    .order("role", { ascending: true })
    .order("username", { ascending: true });
  if (error) throw error;
  return (data ?? []) as unknown as AppUser[];
}

export async function createUser(input: {
  username: string;
  full_name: string;
  pin_code: string;
  role: UserRole;
  branch_id: string | null;
}): Promise<AppUser> {
  const cleanPin = input.pin_code.trim();
  if (cleanPin.length < 6) {
    throw new Error("PIN minimal harus 6 karakter/digit.");
  }

  const { data: rpcData, error: rpcErr } = await supabase.rpc("admin_save_user", {
    p_id: null,
    p_username: input.username.trim().toLowerCase(),
    p_full_name: input.full_name.trim(),
    p_pin: cleanPin,
    p_role: input.role,
    p_branch_id: input.role === "owner" ? null : input.branch_id,
    p_is_active: true,
  });

  if (!rpcErr && rpcData) {
    return rpcData as AppUser;
  }
  if (rpcErr && !isRpcMissingError(rpcErr)) {
    throw rpcErr;
  }

  const { data, error } = await supabase
    .from("app_users")
    .insert({
      username: input.username.trim().toLowerCase(),
      full_name: input.full_name.trim(),
      pin_code: cleanPin,
      role: input.role,
      branch_id: input.role === "owner" ? null : input.branch_id,
      is_active: true,
    })
    .select("id, username, full_name, role, branch_id, is_active, created_at, updated_at")
    .single();
  if (error) throw error;
  return data as AppUser;
}

export async function updateUser(
  id: string,
  input: Partial<Pick<AppUser, "full_name" | "pin_code" | "role" | "branch_id" | "is_active">>
): Promise<AppUser> {
  const cleanPin = (input.pin_code ?? "").trim();
  if (cleanPin !== "" && cleanPin.length < 6) {
    throw new Error("PIN baru minimal harus 6 karakter/digit.");
  }

  const { data: rpcData, error: rpcErr } = await supabase.rpc("admin_save_user", {
    p_id: id,
    p_username: null,
    p_full_name: input.full_name?.trim() ?? "",
    p_pin: cleanPin,
    p_role: input.role ?? "staff",
    p_branch_id: input.role === "owner" ? null : input.branch_id ?? null,
    p_is_active: input.is_active ?? true,
  });

  if (!rpcErr && rpcData) {
    return rpcData as AppUser;
  }
  if (rpcErr && !isRpcMissingError(rpcErr)) {
    throw rpcErr;
  }

  const payload: Record<string, unknown> = {
    full_name: input.full_name,
    role: input.role,
    branch_id: input.role === "owner" ? null : input.branch_id ?? null,
    is_active: input.is_active,
  };
  if (cleanPin !== "") {
    payload.pin_code = cleanPin;
  }

  const { data, error } = await supabase
    .from("app_users")
    .update(payload)
    .eq("id", id)
    .select("id, username, full_name, role, branch_id, is_active, created_at, updated_at")
    .single();
  if (error) throw error;
  return data as AppUser;
}

export async function unlockUser(id: string): Promise<void> {
  const { error } = await supabase.rpc("admin_unlock_user", { p_id: id });
  if (error) throw error;
}
