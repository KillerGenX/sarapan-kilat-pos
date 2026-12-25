"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { SafeUser, UserRole } from "@/types/database";

const SESSION_KEY = "sk_pos_session_v1";
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam

interface StoredSession {
  user: SafeUser;
  expiresAt: number;
}

interface AuthContextValue {
  user: SafeUser | null;
  ready: boolean;
  setSession: (user: SafeUser) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredSession | SafeUser;
        if ("expiresAt" in parsed && parsed.user) {
          if (Date.now() < parsed.expiresAt && parsed.user.id && parsed.user.role) {
            setUser(parsed.user);
          } else {
            window.localStorage.removeItem(SESSION_KEY);
          }
        } else if ("id" in parsed && parsed.id && parsed.role) {
          // Migrate legacy session without expiresAt
          const upgraded: StoredSession = {
            user: parsed,
            expiresAt: Date.now() + SESSION_TTL_MS,
          };
          window.localStorage.setItem(SESSION_KEY, JSON.stringify(upgraded));
          setUser(parsed);
        } else {
          window.localStorage.removeItem(SESSION_KEY);
        }
      }
    } catch {
      window.localStorage.removeItem(SESSION_KEY);
    } finally {
      setReady(true);
    }
  }, []);

  const setSession = useCallback((nextUser: SafeUser) => {
    setUser(nextUser);
    const payload: StoredSession = {
      user: nextUser,
      expiresAt: Date.now() + SESSION_TTL_MS,
    };
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(payload));
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    window.localStorage.removeItem(SESSION_KEY);
  }, []);

  return (
    <AuthContext.Provider value={{ user, ready, setSession, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth harus dipakai di dalam AuthProvider");
  return ctx;
}

export function RequireAuth({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}) {
  const { user, ready } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      router.replace(user.role === "owner" ? "/admin/dashboard" : "/pos/shift");
    }
  }, [ready, user, allowedRoles, router]);

  if (!ready || !user || !allowedRoles.includes(user.role)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-brand-canvas">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-brand-royal border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-600">Memuat aplikasi...</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
