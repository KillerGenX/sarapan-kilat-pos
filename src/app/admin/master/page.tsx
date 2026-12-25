"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Edit3,
  X,
  Search,
  RefreshCw,
  Loader2,
  Eye,
  EyeOff,
  Unlock,
  ShieldAlert,
  Copy,
  Check,
  MessageCircle,
  KeyRound,
  Shuffle,
} from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { ErrorRetryCard, RefreshingBar, TableSkeleton } from "@/components/ui/Skeleton";
import { Pagination } from "@/components/ui/Pagination";
import { createBranch, listBranches, updateBranch } from "@/lib/services/branches";
import {
  createPriceTier,
  listPriceTiers,
  listPricingSchemes,
  savePricingSchemeWithRates,
  updatePriceTier,
} from "@/lib/services/pricing";
import {
  createConsignor,
  listConsignors,
  regenerateConsignorCode,
  updateConsignor,
} from "@/lib/services/consignors";
import { createUser, listUsers, unlockUser, updateUser } from "@/lib/services/users";
import { buildPortalInviteText, buildWhatsAppUrl } from "@/lib/domain/whatsapp";
import {
  calculateTierPricing,
  formatDateID,
  formatRupiah,
  formatTimeID,
} from "@/lib/domain/pricing";
import { getErrorMessage, parseNumericInput } from "@/lib/utils";
import type {
  AppUser,
  Branch,
  CommissionType,
  Consignor,
  PriceTier,
  PricingScheme,
  UserRole,
} from "@/types/database";

type MasterTab = "branches" | "pricing" | "consignors" | "users";

export default function AdminMasterPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<MasterTab>("pricing");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [branches, setBranches] = useState<Branch[]>([]);
  const [tiers, setTiers] = useState<PriceTier[]>([]);
  const [schemes, setSchemes] = useState<PricingScheme[]>([]);
  const [consignors, setConsignors] = useState<Consignor[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [conSearch, setConSearch] = useState("");
  const [conPage, setConPage] = useState(1);
  const [conPageSize, setConPageSize] = useState(20);

  // Modals
  const [branchModal, setBranchModal] = useState<{ open: boolean; editing: Branch | null }>({ open: false, editing: null });
  const [branchForm, setBranchForm] = useState({ code: "", name: "", pic_name: "", address: "", monthly_target: "150000000", is_active: true });

  const [tierModal, setTierModal] = useState<{ open: boolean; editing: PriceTier | null }>({ open: false, editing: null });
  const [tierForm, setTierForm] = useState({ code: "", name: "", selling_price: "10000", is_active: true });

  const [schemeModal, setSchemeModal] = useState<{ open: boolean; editing: PricingScheme | null }>({ open: false, editing: null });
  const [schemeForm, setSchemeForm] = useState<{
    code: string;
    name: string;
    commission_type: CommissionType;
    description: string;
    is_active: boolean;
    rates: Record<string, string>;
  }>({ code: "", name: "", commission_type: "fixed", description: "", is_active: true, rates: {} });

  const [conModal, setConModal] = useState<{ open: boolean; editing: Consignor | null }>({ open: false, editing: null });
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [regeneratingCode, setRegeneratingCode] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [conForm, setConForm] = useState({
    name: "",
    scheme_id: "",
    custom_margin_10k: "",
    custom_margin_5k: "",
    phone: "",
    bank_account: "",
    notes: "",
    access_code: "",
    broadcast_opt_in: true,
    is_active: true,
  });

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const [userModal, setUserModal] = useState<{ open: boolean; editing: AppUser | null }>({ open: false, editing: null });
  const [showUserPin, setShowUserPin] = useState(false);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [userForm, setUserForm] = useState<{
    username: string;
    full_name: string;
    pin_code: string;
    role: UserRole;
    branch_id: string;
    is_active: boolean;
  }>({ username: "", full_name: "", pin_code: "", role: "staff", branch_id: "", is_active: true });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [br, tr, sc, co, us] = await Promise.all([
        listBranches(true),
        listPriceTiers(true),
        listPricingSchemes(true),
        listConsignors(true),
        listUsers(),
      ]);
      setBranches(br);
      setTiers(tr);
      setSchemes(sc);
      setConsignors(co);
      setUsers(us);
    } catch (err) {
      const msg = getErrorMessage(err);
      setErrorMsg(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredConsignors = useMemo(() => {
    const q = conSearch.trim().toLowerCase();
    if (!q) return consignors;
    return consignors.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.access_code ?? "").toLowerCase().includes(q)
    );
  }, [consignors, conSearch]);

  useEffect(() => {
    setConPage(1);
  }, [conSearch]);

  const paginatedConsignors = useMemo(() => {
    const start = (conPage - 1) * conPageSize;
    return filteredConsignors.slice(start, start + conPageSize);
  }, [filteredConsignors, conPage, conPageSize]);

  // --- Branch CRUD ---
  function openBranch(b: Branch | null) {
    setBranchForm(
      b
        ? { code: b.code, name: b.name, pic_name: b.pic_name, address: b.address, monthly_target: String(b.monthly_target), is_active: b.is_active }
        : { code: "", name: "", pic_name: "", address: "Pekanbaru", monthly_target: "150000000", is_active: true }
    );
    setBranchModal({ open: true, editing: b });
  }
  async function saveBranch(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (branchModal.editing) {
        await updateBranch(branchModal.editing.id, {
          name: branchForm.name.trim(),
          pic_name: branchForm.pic_name.trim(),
          address: branchForm.address.trim(),
          monthly_target: parseNumericInput(branchForm.monthly_target),
          is_active: branchForm.is_active,
        });
        showToast("Cabang diperbarui.");
      } else {
        await createBranch({
          code: branchForm.code || branchForm.name,
          name: branchForm.name,
          pic_name: branchForm.pic_name,
          address: branchForm.address,
          monthly_target: parseNumericInput(branchForm.monthly_target),
        });
        showToast("Cabang baru ditambahkan.");
      }
      setBranchModal({ open: false, editing: null });
      loadAll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  // --- Tier CRUD ---
  function openTier(t: PriceTier | null) {
    setTierForm(
      t
        ? { code: t.code, name: t.name, selling_price: String(t.selling_price), is_active: t.is_active }
        : { code: "", name: "", selling_price: "15000", is_active: true }
    );
    setTierModal({ open: true, editing: t });
  }
  async function saveTier(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (tierModal.editing) {
        await updatePriceTier(tierModal.editing.id, {
          name: tierForm.name.trim(),
          selling_price: parseNumericInput(tierForm.selling_price),
          is_active: tierForm.is_active,
        });
        showToast("Harga jual tier diperbarui.");
      } else {
        await createPriceTier({
          code: tierForm.code || tierForm.name,
          name: tierForm.name,
          selling_price: parseNumericInput(tierForm.selling_price),
        });
        showToast("Tier harga baru ditambahkan.");
      }
      setTierModal({ open: false, editing: null });
      loadAll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  // --- Scheme CRUD ---
  function openScheme(s: PricingScheme | null) {
    const rateMap: Record<string, string> = {};
    for (const t of tiers) {
      const existing = s?.rates?.find((r) => r.tier_id === t.id);
      rateMap[t.id] = existing ? String(existing.margin_value) : "0";
    }
    setSchemeForm(
      s
        ? { code: s.code, name: s.name, commission_type: s.commission_type, description: s.description, is_active: s.is_active, rates: rateMap }
        : { code: "", name: "", commission_type: "fixed", description: "", is_active: true, rates: rateMap }
    );
    setSchemeModal({ open: true, editing: s });
  }
  async function saveScheme(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await savePricingSchemeWithRates({
        id: schemeModal.editing?.id,
        code: schemeForm.code || schemeForm.name,
        name: schemeForm.name,
        commission_type: schemeForm.commission_type,
        description: schemeForm.description,
        is_active: schemeForm.is_active,
        rates: tiers.map((t) => ({
          tier_id: t.id,
          margin_value: Number(schemeForm.rates[t.id] || 0),
        })),
      });
      showToast(schemeModal.editing ? "Skema harga diperbarui." : "Skema harga baru ditambahkan.");
      setSchemeModal({ open: false, editing: null });
      loadAll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  // --- Consignor CRUD ---
  function openConsignor(c: Consignor | null) {
    setConForm(
      c
        ? {
            name: c.name,
            scheme_id: c.scheme_id,
            custom_margin_10k: c.custom_margin_10k === null ? "" : String(c.custom_margin_10k),
            custom_margin_5k: c.custom_margin_5k === null ? "" : String(c.custom_margin_5k),
            phone: c.phone,
            bank_account: c.bank_account,
            notes: c.notes,
            access_code: (c.access_code ?? "").replace(/[^0-9]/g, "").slice(-4),
            broadcast_opt_in: c.broadcast_opt_in,
            is_active: c.is_active,
          }
        : {
            name: "",
            scheme_id: schemes[0]?.id ?? "",
            custom_margin_10k: "",
            custom_margin_5k: "",
            phone: "",
            bank_account: "",
            notes: "",
            access_code: "",
            broadcast_opt_in: true,
            is_active: true,
          }
    );
    setConModal({ open: true, editing: c });
  }
  async function saveConsignor(e: React.FormEvent) {
    e.preventDefault();
    const cleanCode = conForm.access_code.trim();
    if (cleanCode !== "" && !/^\d{4}$/.test(cleanCode)) {
      showToast("Kode unik harus tepat 4 angka.", "error");
      return;
    }
    const formattedAccessCode = cleanCode ? `SK-${cleanCode}` : undefined;
    setSaving(true);
    try {
      const m10 = conForm.custom_margin_10k.trim() === "" ? null : Number(conForm.custom_margin_10k);
      const m5 = conForm.custom_margin_5k.trim() === "" ? null : Number(conForm.custom_margin_5k);
      if (conModal.editing) {
        await updateConsignor(conModal.editing.id, {
          name: conForm.name.trim(),
          scheme_id: conForm.scheme_id,
          custom_margin_10k: m10,
          custom_margin_5k: m5,
          phone: conForm.phone.trim(),
          bank_account: conForm.bank_account.trim(),
          notes: conForm.notes.trim(),
          access_code: formattedAccessCode,
          broadcast_opt_in: conForm.broadcast_opt_in,
          is_active: conForm.is_active,
        });
        showToast("Data member diperbarui.");
      } else {
        await createConsignor({
          name: conForm.name,
          scheme_id: conForm.scheme_id,
          custom_margin_10k: m10,
          custom_margin_5k: m5,
          phone: conForm.phone,
          bank_account: conForm.bank_account,
          notes: conForm.notes,
          access_code: formattedAccessCode,
          broadcast_opt_in: conForm.broadcast_opt_in,
        });
        showToast("Member baru ditambahkan.");
      }
      setConModal({ open: false, editing: null });
      loadAll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyCode(c: Consignor) {
    if (!c.access_code) {
      showToast("Jalankan supabase/04_consignor_portal.sql terlebih dahulu.", "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(c.access_code);
      setCopiedCodeId(c.id);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCopiedCodeId((prev) => (prev === c.id ? null : prev));
      }, 1800);
      showToast(`Kode ${c.access_code} disalin.`);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  }

  function handleSendPortalWa(c: Consignor) {
    if (!c.access_code) {
      showToast("Kode unik belum tersedia. Jalankan supabase/04_consignor_portal.sql terlebih dahulu.", "error");
      return;
    }
    if (!c.phone.trim()) {
      showToast("Isi No. WA member terlebih dahulu di tombol Edit.", "error");
      return;
    }
    const url = buildWhatsAppUrl(
      c.phone,
      buildPortalInviteText(c.name, c.phone, c.access_code, `${window.location.origin}/cek`)
    );
    window.open(url, "_blank", "noopener,noreferrer");
    showToast(`Membuka WhatsApp untuk ${c.name}...`);
  }

  async function handleRegenerateCode() {
    if (!conModal.editing || regeneratingCode) return;
    setRegeneratingCode(true);
    try {
      const newCode = await regenerateConsignorCode(conModal.editing.id);
      const digits = newCode.replace(/[^0-9]/g, "").slice(-4);
      setConForm((prev) => ({ ...prev, access_code: digits }));
      setConModal((prev) =>
        prev.editing ? { ...prev, editing: { ...prev.editing, access_code: newCode } } : prev
      );
      showToast(`Kode unik baru dibuat: ${newCode}`);
      loadAll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setRegeneratingCode(false);
    }
  }

  // --- User CRUD ---
  function openUser(u: AppUser | null) {
    setShowUserPin(false);
    setUserForm(
      u
        ? { username: u.username, full_name: u.full_name, pin_code: "", role: u.role, branch_id: u.branch_id ?? "", is_active: u.is_active }
        : { username: "", full_name: "", pin_code: "", role: "staff", branch_id: branches[0]?.id ?? "", is_active: true }
    );
    setUserModal({ open: true, editing: u });
  }
  async function saveUser(e: React.FormEvent) {
    e.preventDefault();
    const cleanPin = userForm.pin_code.trim();
    if (!userModal.editing && cleanPin.length < 6) {
      showToast("PIN minimal harus 6 digit/karakter.", "error");
      return;
    }
    if (userModal.editing && cleanPin !== "" && cleanPin.length < 6) {
      showToast("PIN baru minimal harus 6 digit/karakter.", "error");
      return;
    }
    setSaving(true);
    try {
      if (userModal.editing) {
        const payload: Parameters<typeof updateUser>[1] = {
          full_name: userForm.full_name.trim(),
          role: userForm.role,
          branch_id: userForm.role === "owner" ? null : userForm.branch_id || null,
          is_active: userForm.is_active,
        };
        if (cleanPin !== "") {
          payload.pin_code = cleanPin;
        }
        await updateUser(userModal.editing.id, payload);
        showToast("Akun pengguna diperbarui.");
      } else {
        await createUser({
          username: userForm.username,
          full_name: userForm.full_name,
          pin_code: cleanPin,
          role: userForm.role,
          branch_id: userForm.role === "owner" ? null : userForm.branch_id || null,
        });
        showToast("Akun pengguna ditambahkan.");
      }
      setUserModal({ open: false, editing: null });
      loadAll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }
  async function handleUnlockUser(u: AppUser) {
    if (unlockingId) return;
    setUnlockingId(u.id);
    try {
      await unlockUser(u.id);
      showToast(`Kunci akun @${u.username} dibuka.`);
      await loadAll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setUnlockingId(null);
    }
  }

  const hasData =
    branches.length > 0 ||
    tiers.length > 0 ||
    schemes.length > 0 ||
    consignors.length > 0 ||
    users.length > 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl lg:text-2xl font-extrabold text-brand-navy">Master Data</h1>
          <p className="text-sm text-slate-500">
            Tambah dan edit Cabang, Harga Jual, Harga Modal, Margin / Selisih, Member, serta Akun Penjaga.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className="h-10 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-auto transition active:scale-[0.98] disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {[
          { key: "pricing" as const, label: "Skema Harga & Tier" },
          { key: "consignors" as const, label: `Member (${consignors.length})` },
          { key: "branches" as const, label: `Cabang (${branches.length})` },
          { key: "users" as const, label: `Akun (${users.length})` },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 h-10 rounded-xl text-xs font-bold whitespace-nowrap transition active:scale-[0.98] border ${
              tab === t.key
                ? "bg-brand-navy text-white border-brand-navy"
                : "bg-white text-slate-700 border-slate-200 hover:border-brand-royal"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && !hasData && !errorMsg ? (
        <TableSkeleton rows={6} cols={5} />
      ) : errorMsg && !hasData ? (
        <ErrorRetryCard message={errorMsg} onRetry={loadAll} />
      ) : (
        <>
          <RefreshingBar active={loading && hasData} label="Memperbarui master data..." />
          <div className={`transition-opacity ${loading && hasData ? "opacity-75" : "opacity-100"}`}>
          {/* TAB 1: SKEMA HARGA & TIER */}
          {tab === "pricing" && (
            <div className="space-y-5">
              {/* Price Tiers */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-brand-navy">Tier Harga Jual</h2>
                    <p className="text-[11px] text-slate-500">Default Box 10K &amp; Box 5K. Bisa tambah tier baru (mis. 15K).</p>
                  </div>
                  <button
                    onClick={() => openTier(null)}
                    className="h-9 px-3 rounded-xl bg-brand-royal text-white text-xs font-bold inline-flex items-center gap-1 transition active:scale-[0.98]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Tier
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <th className="text-left font-bold px-4 py-2.5">Nama Tier</th>
                        <th className="text-right font-bold px-3 py-2.5">Harga Jual</th>
                        <th className="text-center font-bold px-3 py-2.5">Status</th>
                        <th className="text-right font-bold px-4 py-2.5">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {tiers.map((t) => (
                        <tr key={t.id}>
                          <td className="px-4 py-2.5 font-bold text-slate-900">{t.name}</td>
                          <td className="px-3 py-2.5 text-right font-extrabold text-brand-navy">{formatRupiah(t.selling_price)}</td>
                          <td className="px-3 py-2.5 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${t.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                              {t.is_active ? "Aktif" : "Nonaktif"}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button onClick={() => openTier(t)} className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 transition active:scale-[0.98]">
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Pricing Schemes */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-brand-navy">Skema Margin / Bagi Hasil</h2>
                    <p className="text-[11px] text-slate-500">
                      Harga Modal (Bayar Member) = Harga Jual − Margin / Selisih Toko.
                    </p>
                  </div>
                  <button
                    onClick={() => openScheme(null)}
                    className="h-9 px-3 rounded-xl bg-brand-royal text-white text-xs font-bold inline-flex items-center gap-1 transition active:scale-[0.98]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Skema
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4">
                  {schemes.map((s) => (
                    <div key={s.id} className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-slate-900">{s.name}</p>
                          <p className="text-[11px] text-slate-500">{s.description || (s.commission_type === "percent" ? "Bagi hasil persentase" : "Nominal tetap")}</p>
                        </div>
                        <button onClick={() => openScheme(s)} className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 transition active:scale-[0.98]">
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="divide-y divide-slate-100 bg-slate-50 rounded-lg px-3 py-1 text-xs tabular-nums">
                        {tiers.map((t) => {
                          const rate = s.rates?.find((r) => r.tier_id === t.id);
                          const calc = calculateTierPricing(t.selling_price, s.commission_type, rate?.margin_value ?? 0);
                          return (
                            <div key={t.id} className="py-1.5 flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-700">{t.name}</span>
                              <span className="text-slate-600">
                                Modal <strong className="text-slate-900">{formatRupiah(calc.costPrice)}</strong> • Margin{" "}
                                <strong className="text-emerald-700">{formatRupiah(calc.marginAmount)}</strong>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PENITIP */}
          {tab === "consignors" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Cari nama, no WA, atau kode SK..."
                    value={conSearch}
                    onChange={(e) => setConSearch(e.target.value)}
                    className="w-full h-9 pl-9 pr-9 rounded-xl border border-slate-300 text-xs"
                  />
                  {conSearch && (
                    <button
                      type="button"
                      onClick={() => setConSearch("")}
                      aria-label="Hapus pencarian member"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-600 flex items-center justify-center transition active:scale-[0.98]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <button
                  onClick={() => openConsignor(null)}
                  className="h-9 px-3.5 rounded-xl bg-brand-royal text-white text-xs font-bold inline-flex items-center gap-1 self-start sm:self-auto transition active:scale-[0.98]"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Member
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="text-left font-bold px-4 py-2.5">Nama Member</th>
                      <th className="text-left font-bold px-3 py-2.5 whitespace-nowrap">Kode Portal</th>
                      <th className="text-left font-bold px-3 py-2.5">Skema Harga</th>
                      <th className="text-left font-bold px-3 py-2.5">No. WA / Rekening</th>
                      <th className="text-center font-bold px-3 py-2.5">Status</th>
                      <th className="text-right font-bold px-4 py-2.5">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedConsignors.map((c) => {
                      const isCopied = copiedCodeId === c.id;
                      return (
                        <tr key={c.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-bold text-slate-900">{c.name}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {c.access_code ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-[11px] font-bold text-brand-navy tracking-wide">
                                {c.access_code}
                              </span>
                            ) : (
                              <span className="text-slate-400">Belum ada</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <span>{c.scheme?.name ?? "-"}</span>
                            {(c.custom_margin_10k !== null || c.custom_margin_5k !== null) && (
                              <span className="ml-1.5 text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                                Margin Khusus
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {c.phone || "-"}
                            {c.bank_account ? ` • ${c.bank_account}` : ""}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${c.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                              {c.is_active ? "Aktif" : "Nonaktif"}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleCopyCode(c)}
                                title={c.access_code ? `Salin ${c.access_code}` : "Kode belum tersedia"}
                                className={`p-1.5 rounded-lg transition active:scale-[0.98] ${
                                  isCopied
                                    ? "bg-emerald-50 text-emerald-600 border border-emerald-200"
                                    : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                                }`}
                              >
                                {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSendPortalWa(c)}
                                title="Kirim Akses Portal ke WA"
                                className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition active:scale-[0.98]"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openConsignor(c)}
                                title="Edit Member"
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 transition active:scale-[0.98]"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                totalItems={filteredConsignors.length}
                currentPage={conPage}
                pageSize={conPageSize}
                onPageChange={setConPage}
                onPageSizeChange={setConPageSize}
                pageSizeOptions={[20, 50, 100]}
                itemLabel="member"
              />
            </div>
          )}

          {/* TAB 3: CABANG */}
          {tab === "branches" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-sm font-bold text-brand-navy">Daftar Cabang / Lapak</h2>
                <button
                  onClick={() => openBranch(null)}
                  className="h-9 px-3.5 rounded-xl bg-brand-royal text-white text-xs font-bold inline-flex items-center gap-1 transition active:scale-[0.98]"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Cabang
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="text-left font-bold px-4 py-2.5">Nama Cabang</th>
                      <th className="text-left font-bold px-3 py-2.5">PIC / Alamat</th>
                      <th className="text-right font-bold px-3 py-2.5">Target Bulanan</th>
                      <th className="text-center font-bold px-3 py-2.5">Status</th>
                      <th className="text-right font-bold px-4 py-2.5">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {branches.map((b) => (
                      <tr key={b.id}>
                        <td className="px-4 py-3 font-bold text-slate-900">{b.name}</td>
                        <td className="px-3 py-3 text-slate-600">
                          {b.pic_name || "-"} • {b.address || "-"}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold">{formatRupiah(b.monthly_target)}</td>
                        <td className="px-3 py-3 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${b.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                            {b.is_active ? "Aktif" : "Nonaktif"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button onClick={() => openBranch(b)} className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 transition active:scale-[0.98]">
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: AKUN PENGGUNA */}
          {tab === "users" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-sm font-bold text-brand-navy">Akun Owner &amp; Penjaga Cabang</h2>
                <button
                  onClick={() => openUser(null)}
                  className="h-9 px-3.5 rounded-xl bg-brand-royal text-white text-xs font-bold inline-flex items-center gap-1 transition active:scale-[0.98]"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Akun
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="text-left font-bold px-4 py-2.5">Username</th>
                      <th className="text-left font-bold px-3 py-2.5">Nama Lengkap</th>
                      <th className="text-left font-bold px-3 py-2.5">Role / Cabang</th>
                      <th className="text-left font-bold px-3 py-2.5">Login Terakhir</th>
                      <th className="text-center font-bold px-3 py-2.5">Status</th>
                      <th className="text-right font-bold px-4 py-2.5">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => {
                      const isLocked = Boolean(
                        u.locked_until && new Date(u.locked_until).getTime() > Date.now()
                      );
                      const isUnlocking = unlockingId === u.id;
                      return (
                        <tr key={u.id}>
                          <td className="px-4 py-2.5 font-bold text-brand-navy">@{u.username}</td>
                          <td className="px-3 py-2.5 font-semibold">{u.full_name}</td>
                          <td className="px-3 py-2.5">
                            {u.role === "owner" ? "Owner (Semua Cabang)" : `Penjaga • ${u.branch?.name ?? "-"}`}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 tabular-nums whitespace-nowrap">
                            {u.last_login_at
                              ? `${formatDateID(u.last_login_at, "short")} ${formatTimeID(u.last_login_at)}`
                              : "Belum pernah"}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            {isLocked ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                                <ShieldAlert className="w-3 h-3" />
                                Terkunci
                              </span>
                            ) : (
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${u.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                                {u.is_active ? "Aktif" : "Nonaktif"}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {isLocked && (
                                <button
                                  type="button"
                                  disabled={isUnlocking}
                                  onClick={() => handleUnlockUser(u)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold transition active:scale-[0.98] disabled:opacity-60"
                                >
                                  {isUnlocking ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Unlock className="w-3.5 h-3.5" />
                                  )}
                                  <span>Buka Kunci</span>
                                </button>
                              )}
                              <button
                                onClick={() => openUser(u)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 transition active:scale-[0.98]"
                                title="Edit Akun"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          </div>
        </>
      )}

      {/* === MODALS === */}
      {branchModal.open && (
        <Modal saving={saving} title={branchModal.editing ? "Edit Cabang" : "Tambah Cabang"} onClose={() => setBranchModal({ open: false, editing: null })}>
          <form onSubmit={saveBranch} className="space-y-3 text-xs">
            {!branchModal.editing && (
              <Field label="Kode Unik (mis. PANAM)">
                <input required value={branchForm.code} onChange={(e) => setBranchForm((p) => ({ ...p, code: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300" />
              </Field>
            )}
            <Field label="Nama Cabang">
              <input required value={branchForm.name} onChange={(e) => setBranchForm((p) => ({ ...p, name: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300" />
            </Field>
            <Field label="PIC / Penanggung Jawab">
              <input value={branchForm.pic_name} onChange={(e) => setBranchForm((p) => ({ ...p, pic_name: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300" />
            </Field>
            <Field label="Alamat">
              <input value={branchForm.address} onChange={(e) => setBranchForm((p) => ({ ...p, address: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300" />
            </Field>
            <Field label="Target Omzet Bulanan (Rp)">
              <input type="number" value={branchForm.monthly_target} onChange={(e) => setBranchForm((p) => ({ ...p, monthly_target: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300 tabular-nums" />
            </Field>
            {branchModal.editing && (
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={branchForm.is_active} onChange={(e) => setBranchForm((p) => ({ ...p, is_active: e.target.checked }))} /> Cabang Aktif
              </label>
            )}
            <SaveButtons saving={saving} onCancel={() => setBranchModal({ open: false, editing: null })} />
          </form>
        </Modal>
      )}

      {tierModal.open && (
        <Modal saving={saving} title={tierModal.editing ? "Edit Tier Harga Jual" : "Tambah Tier Harga Jual"} onClose={() => setTierModal({ open: false, editing: null })}>
          <form onSubmit={saveTier} className="space-y-3 text-xs">
            {!tierModal.editing && (
              <Field label="Kode (mis. BOX_15K)">
                <input required value={tierForm.code} onChange={(e) => setTierForm((p) => ({ ...p, code: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300" />
              </Field>
            )}
            <Field label="Nama Tier (mis. Box 15K)">
              <input required value={tierForm.name} onChange={(e) => setTierForm((p) => ({ ...p, name: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300" />
            </Field>
            <Field label="Harga Jual (Rp)">
              <input type="number" required value={tierForm.selling_price} onChange={(e) => setTierForm((p) => ({ ...p, selling_price: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300 font-bold tabular-nums" />
            </Field>
            {tierModal.editing && (
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={tierForm.is_active} onChange={(e) => setTierForm((p) => ({ ...p, is_active: e.target.checked }))} /> Tier Aktif
              </label>
            )}
            <SaveButtons saving={saving} onCancel={() => setTierModal({ open: false, editing: null })} />
          </form>
        </Modal>
      )}

      {schemeModal.open && (
        <Modal saving={saving} title={schemeModal.editing ? "Edit Skema Harga & Margin" : "Tambah Skema Harga"} onClose={() => setSchemeModal({ open: false, editing: null })}>
          <form onSubmit={saveScheme} className="space-y-3 text-xs">
            {!schemeModal.editing && (
              <Field label="Kode (mis. BAGI_HASIL_20)">
                <input required value={schemeForm.code} onChange={(e) => setSchemeForm((p) => ({ ...p, code: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300" />
              </Field>
            )}
            <Field label="Nama Skema (contoh: Bagi Hasil 20%)">
              <input required value={schemeForm.name} onChange={(e) => setSchemeForm((p) => ({ ...p, name: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300" />
            </Field>
            <Field label="Tipe Komisi / Margin">
              <select
                value={schemeForm.commission_type}
                onChange={(e) => setSchemeForm((p) => ({ ...p, commission_type: e.target.value as CommissionType }))}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white font-semibold"
              >
                <option value="fixed">Nominal Tetap (Rp / pcs)</option>
                <option value="percent">Persentase (% dari Harga Jual)</option>
              </select>
            </Field>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
              <p className="font-bold text-slate-800">
                Margin / Selisih Toko ({schemeForm.commission_type === "percent" ? "%" : "Rp"})
              </p>
              {tiers.map((t) => {
                const rawVal = Number(schemeForm.rates[t.id] || 0);
                const preview = calculateTierPricing(t.selling_price, schemeForm.commission_type, rawVal);
                return (
                  <div key={t.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-slate-700">
                        {t.name} ({formatRupiah(t.selling_price)})
                      </span>
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={schemeForm.rates[t.id] ?? "0"}
                        onChange={(e) =>
                          setSchemeForm((p) => ({ ...p, rates: { ...p.rates, [t.id]: e.target.value } }))
                        }
                        className="w-28 h-9 px-2.5 rounded-lg border border-slate-300 text-right font-bold tabular-nums bg-white"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 text-right tabular-nums">
                      Harga Modal (Bayar Member): <strong className="text-brand-navy">{formatRupiah(preview.costPrice)}</strong> • Margin:{" "}
                      <strong className="text-emerald-700">{formatRupiah(preview.marginAmount)}</strong>
                    </p>
                  </div>
                );
              })}
            </div>
            <Field label="Deskripsi">
              <input value={schemeForm.description} onChange={(e) => setSchemeForm((p) => ({ ...p, description: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300" />
            </Field>
            <SaveButtons saving={saving} onCancel={() => setSchemeModal({ open: false, editing: null })} />
          </form>
        </Modal>
      )}

      {conModal.open && (
        <Modal saving={saving} title={conModal.editing ? "Edit Member" : "Tambah Member"} onClose={() => setConModal({ open: false, editing: null })}>
          <form onSubmit={saveConsignor} className="space-y-3 text-xs">
            <Field label="Nama Member">
              <input required value={conForm.name} onChange={(e) => setConForm((p) => ({ ...p, name: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300" />
            </Field>
            <Field label="Skema Harga Default">
              <select
                required
                value={conForm.scheme_id}
                onChange={(e) => setConForm((p) => ({ ...p, scheme_id: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white font-semibold"
              >
                {schemes.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Margin Khusus 10K (opsional)">
                <input type="number" placeholder="Ikuti skema" value={conForm.custom_margin_10k} onChange={(e) => setConForm((p) => ({ ...p, custom_margin_10k: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300 tabular-nums" />
              </Field>
              <Field label="Margin Khusus 5K (opsional)">
                <input type="number" placeholder="Ikuti skema" value={conForm.custom_margin_5k} onChange={(e) => setConForm((p) => ({ ...p, custom_margin_5k: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300 tabular-nums" />
              </Field>
            </div>
            <Field label="No. WhatsApp (contoh: 081234567890)">
              <input value={conForm.phone} onChange={(e) => setConForm((p) => ({ ...p, phone: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300" />
            </Field>
            <Field label="Kode Unik Portal (opsional, otomatis jika kosong)">
              <div className="flex items-center gap-2">
                <div className="flex flex-1 items-center rounded-xl border border-slate-300 overflow-hidden bg-white focus-within:ring-2 focus-within:ring-brand-royal/20 focus-within:border-brand-royal">
                  <span className="h-10 px-3 bg-slate-100 border-r border-slate-300 inline-flex items-center gap-1 font-mono font-bold text-brand-navy shrink-0">
                    <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                    SK-
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0000"
                    value={conForm.access_code}
                    onChange={(e) =>
                      setConForm((p) => ({
                        ...p,
                        access_code: e.target.value.replace(/[^0-9]/g, "").slice(0, 4),
                      }))
                    }
                    className="w-full h-10 px-3 font-mono font-bold tracking-widest text-slate-900 focus:outline-none"
                  />
                </div>
                {conModal.editing && (
                  <button
                    type="button"
                    disabled={regeneratingCode || saving}
                    onClick={handleRegenerateCode}
                    className="h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition active:scale-[0.98] disabled:opacity-60"
                  >
                    {regeneratingCode ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Shuffle className="w-3.5 h-3.5" />
                    )}
                    <span>Acak Baru</span>
                  </button>
                )}
              </div>
            </Field>
            <Field label="No. Rekening (opsional)">
              <input value={conForm.bank_account} onChange={(e) => setConForm((p) => ({ ...p, bank_account: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300" />
            </Field>
            <Field label="Catatan">
              <input value={conForm.notes} onChange={(e) => setConForm((p) => ({ ...p, notes: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300" />
            </Field>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={conForm.broadcast_opt_in} onChange={(e) => setConForm((p) => ({ ...p, broadcast_opt_in: e.target.checked }))} /> Terima Pengumuman WA
              </label>
              {conModal.editing && (
                <label className="flex items-center gap-2 font-semibold">
                  <input type="checkbox" checked={conForm.is_active} onChange={(e) => setConForm((p) => ({ ...p, is_active: e.target.checked }))} /> Aktif
                </label>
              )}
            </div>
            <SaveButtons saving={saving} onCancel={() => setConModal({ open: false, editing: null })} />
          </form>
        </Modal>
      )}

      {userModal.open && (
        <Modal saving={saving} title={userModal.editing ? "Edit Akun Pengguna" : "Tambah Akun Pengguna"} onClose={() => setUserModal({ open: false, editing: null })}>
          <form onSubmit={saveUser} className="space-y-3 text-xs">
            {!userModal.editing && (
              <Field label="Username (tanpa spasi)">
                <input required value={userForm.username} onChange={(e) => setUserForm((p) => ({ ...p, username: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300" />
              </Field>
            )}
            <Field label="Nama Lengkap">
              <input required value={userForm.full_name} onChange={(e) => setUserForm((p) => ({ ...p, full_name: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300" />
            </Field>
            <Field
              label={
                userModal.editing
                  ? "PIN Baru (kosongkan jika tidak diubah)"
                  : "PIN / Password (min. 6 digit)"
              }
            >
              <div className="relative">
                <input
                  type={showUserPin ? "text" : "password"}
                  autoComplete="new-password"
                  required={!userModal.editing}
                  minLength={!userModal.editing ? 6 : undefined}
                  placeholder={
                    userModal.editing
                      ? "Kosongkan jika tidak ingin ganti PIN"
                      : "Minimal 6 digit/karakter"
                  }
                  value={userForm.pin_code}
                  onChange={(e) => setUserForm((p) => ({ ...p, pin_code: e.target.value }))}
                  className="w-full h-10 pl-3 pr-10 rounded-xl border border-slate-300 font-bold"
                />
                <button
                  type="button"
                  onClick={() => setShowUserPin((prev) => !prev)}
                  aria-label={showUserPin ? "Sembunyikan PIN" : "Tampilkan PIN"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 transition"
                >
                  {showUserPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                PIN disimpan terenkripsi (bcrypt). Akun terkunci 15 menit setelah 5x salah input.
              </p>
            </Field>
            <Field label="Role">
              <select value={userForm.role} onChange={(e) => setUserForm((p) => ({ ...p, role: e.target.value as UserRole }))} className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white">
                <option value="staff">Penjaga Cabang</option>
                <option value="owner">Owner (Admin)</option>
              </select>
            </Field>
            {userForm.role === "staff" && (
              <Field label="Cabang Penugasan">
                <select required value={userForm.branch_id} onChange={(e) => setUserForm((p) => ({ ...p, branch_id: e.target.value }))} className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white">
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </Field>
            )}
            {userModal.editing && (
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={userForm.is_active} onChange={(e) => setUserForm((p) => ({ ...p, is_active: e.target.checked }))} /> Akun Aktif
              </label>
            )}
            <SaveButtons saving={saving} onCancel={() => setUserModal({ open: false, editing: null })} />
          </form>
        </Modal>
      )}
    </div>
  );
}

function Modal({
  title,
  onClose,
  saving = false,
  children,
}: {
  title: string;
  onClose: () => void;
  saving?: boolean;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Tutup"
            className="p-1 text-slate-500 hover:text-slate-800 transition active:scale-[0.98] disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block font-semibold text-slate-700 mb-1">{label}</label>
      {children}
    </div>
  );
}

function SaveButtons({ onCancel, saving = false }: { onCancel: () => void; saving?: boolean }) {
  return (
    <div className="flex justify-end gap-2 pt-2">
      <button
        type="button"
        disabled={saving}
        onClick={onCancel}
        className="h-10 px-4 rounded-xl border border-slate-300 font-semibold text-slate-700 transition active:scale-[0.98] disabled:opacity-50"
      >
        Batal
      </button>
      <button
        type="submit"
        disabled={saving}
        className="h-10 px-4 rounded-xl bg-brand-royal text-white font-bold inline-flex items-center gap-1.5 transition active:scale-[0.98] disabled:opacity-60"
      >
        {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        <span>{saving ? "Menyimpan..." : "Simpan"}</span>
      </button>
    </div>
  );
}
