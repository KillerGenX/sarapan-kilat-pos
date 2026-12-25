"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth/session";

export default function HomePage() {
  const { user, ready } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      router.replace("/login");
    } else if (user.role === "owner") {
      router.replace("/admin/dashboard");
    } else {
      router.replace("/pos/shift");
    }
  }, [ready, user, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-brand-navy text-white">
      <div className="text-center space-y-3">
        <div className="w-10 h-10 border-2 border-white/40 border-t-white rounded-full animate-spin mx-auto" />
        <p className="text-sm font-medium text-slate-200">Membuka Sarapan Kilat POS...</p>
      </div>
    </div>
  );
}
