"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth/session";
import { BrandLogo } from "@/components/ui/BrandLogo";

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
    <div className="min-h-screen flex items-center justify-center bg-brand-navy text-white px-4">
      <div className="flex flex-col items-center text-center space-y-4">
        <BrandLogo variant="mark" size="lg" />
        <div className="w-6 h-6 border-2 border-white/25 border-t-brand-yellow rounded-full animate-spin" />
        <p className="text-sm font-medium text-slate-200">Membuka Sarapan Kilat...</p>
      </div>
    </div>
  );
}
