"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, User, AlertTriangle, ArrowRight, Database, Eye, EyeOff, Loader2 } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { authenticateUserWithStatus } from "@/lib/services/users";
import { trackEvent } from "@/lib/services/tracker";
import { useAuth } from "@/lib/auth/session";
import { useToast } from "@/components/ui/ToastProvider";
import { getErrorMessage, isSchemaMissingError } from "@/lib/utils";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const { user, ready, setSession } = useAuth();
  const { showToast } = useToast();

  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [needsSqlSetup, setNeedsSqlSetup] = useState(false);

  useEffect(() => {
    if (!ready || !user) return;
    router.replace(user.role === "owner" ? "/admin/dashboard" : "/pos/shift");
  }, [ready, user, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    setNeedsSqlSetup(false);

    if (!username.trim() || !pin.trim()) {
      setErrorMsg("Masukkan username dan PIN terlebih dahulu.");
      return;
    }

    setLoading(true);
    try {
      const res = await authenticateUserWithStatus(username, pin);
      if (!res.ok) {
        setErrorMsg(res.message);
        trackEvent("login_failed", {
          category: "security",
          username: username.trim().toLowerCase(),
          metadata: { code: res.code },
        });
        return;
      }
      setSession(res.user);
      trackEvent("login_success", { category: "security", user: res.user });
      showToast(`Selamat datang, ${res.user.full_name}`);
      router.replace(res.user.role === "owner" ? "/admin/dashboard" : "/pos/shift");
    } catch (err) {
      if (isSchemaMissingError(err)) {
        setNeedsSqlSetup(true);
      }
      setErrorMsg(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-brand-navy flex flex-col justify-between">
      {/* Top accent strip */}
      <div className="h-1.5 bg-brand-red w-full" />

      <div className="flex-1 flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-6">
          {/* Brand Header */}
          <div className="text-center space-y-3">
            <BrandLogo variant="full" />
            <h1 className="sr-only">Sarapan Kilat Pekanbaru</h1>
            <p className="text-sm text-slate-300 font-medium">
              Kasir &amp; Pembukuan Harian
            </p>
          </div>

          {/* Login Card */}
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl shadow-xl p-6 sm:p-7 space-y-5 border border-slate-100"
          >
            <div>
              <h2 className="text-lg font-bold text-slate-900">Masuk ke Aplikasi</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Gunakan akun cabang (penjaga) atau akun owner.
              </p>
            </div>

            {!isSupabaseConfigured && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 flex gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Variabel <code>NEXT_PUBLIC_SUPABASE_URL</code> dan{" "}
                  <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> belum diatur di <code>.env.local</code>.
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-900 space-y-2">
                <div className="flex gap-2 items-start font-medium">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
                {needsSqlSetup && (
                  <div className="pl-6 text-[11px] text-red-800 space-y-1">
                    <p className="font-semibold flex items-center gap-1">
                      <Database className="w-3.5 h-3.5" /> Langkah setup cepat (10 detik):
                    </p>
                    <p>1. Buka Supabase Dashboard → SQL Editor.</p>
                    <p>
                      2. Jalankan <code>supabase/01_schema.sql</code>.
                    </p>
                    <p>
                      3. Jalankan <code>supabase/seed_real_private.sql</code> (atau{" "}
                      <code>02_seed_base.sql</code>).
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="username"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="username"
                    type="text"
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="username"
                    placeholder="Contoh: latansa atau owner"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-brand-royal focus:ring-2 focus:ring-brand-royal/20 outline-none transition"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="pin" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  PIN / Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="pin"
                    type={showPin ? "text" : "password"}
                    inputMode="numeric"
                    autoComplete="current-password"
                    placeholder="Masukkan PIN"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    className="w-full h-12 pl-10 pr-12 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-brand-royal focus:ring-2 focus:ring-brand-royal/20 outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((prev) => !prev)}
                    aria-label={showPin ? "Sembunyikan PIN" : "Lihat PIN"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition active:scale-95"
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-xl bg-brand-royal hover:bg-brand-royal-hover text-white font-semibold text-sm flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memeriksa akun...</span>
                </>
              ) : (
                <>
                  <span>Masuk</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <Link
            href="/cek"
            className="flex items-center justify-between gap-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 px-4 py-3.5 text-white transition active:scale-[0.99]"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-brand-yellow">Penitip / Member?</p>
              <p className="text-xs text-slate-200 mt-0.5">
                Cek perkembangan barang titipan Anda di sini
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-xl bg-brand-yellow text-brand-navy px-3 py-1.5 text-xs font-extrabold shrink-0">
              <span>Cek</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>

          <p className="text-center text-xs text-slate-400">
            Tips HP: gunakan menu browser &ldquo;Tambahkan ke Layar Utama&rdquo; agar terasa seperti aplikasi.
          </p>
        </div>
      </div>

      <footer className="py-4 text-center text-[11px] text-slate-400 border-t border-white/10">
        Sarapan Kilat Pekanbaru • Built by{" "}
        <a
          href="https://linkedin.com/company/finako-ai"
          target="_blank"
          rel="noopener noreferrer"
          className="text-slate-200 hover:text-brand-yellow font-semibold underline-offset-2 hover:underline transition"
        >
          Finako
        </a>
      </footer>
    </div>
  );
}
