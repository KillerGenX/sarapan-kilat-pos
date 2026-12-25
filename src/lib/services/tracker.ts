import { supabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { formatDateID } from "@/lib/domain/pricing";
import { isSchemaMissingError } from "@/lib/utils";
import type {
  ActivityAnalyticsData,
  AppEvent,
  AppEventCategory,
  DeviceType,
  SafeUser,
} from "@/types/database";

export function detectDeviceType(): DeviceType {
  if (typeof window === "undefined") return "desktop";
  const w = window.innerWidth;
  if (w < 640) return "mobile";
  if (w < 1024) return "tablet";
  return "desktop";
}

function readStoredUser(): SafeUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem("sk_pos_session_v1");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { user?: SafeUser } | SafeUser;
    if ("user" in parsed && parsed.user?.id) return parsed.user;
    if ("id" in parsed && parsed.id) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function trackEvent(
  eventName: string,
  options?: {
    category?: AppEventCategory;
    user?: SafeUser | null;
    username?: string;
    path?: string;
    metadata?: Record<string, unknown>;
  }
): void {
  if (!isSupabaseConfigured || typeof window === "undefined") return;

  const activeUser = options?.user ?? readStoredUser();
  const payload = {
    event_name: eventName,
    category: options?.category ?? "usage",
    user_id: activeUser?.id ?? null,
    username: options?.username ?? activeUser?.username ?? "",
    role: activeUser?.role ?? "",
    branch_id: activeUser?.branch_id ?? null,
    branch_name: activeUser?.branch_name ?? "",
    device_type: detectDeviceType(),
    path: options?.path ?? window.location.pathname,
    metadata: options?.metadata ?? {},
  };

  // Fire-and-forget: never block UI or show errors to staff
  void supabase
    .from("app_events")
    .insert(payload)
    .then(
      () => {},
      () => {}
    );
}

const EMPTY_ANALYTICS: ActivityAnalyticsData = {
  totalEvents: 0,
  mobileCount: 0,
  tabletCount: 0,
  desktopCount: 0,
  mobileRatio: 0,
  failedLogins: 0,
  successLogins: 0,
  excelExports: 0,
  waClicks: 0,
  shiftsOpened: 0,
  shiftsClosed: 0,
  titipanSaved: 0,
  dailyActivity: [],
  deviceMix: [],
  featureBreakdown: [],
  recentEvents: [],
};

export async function getActivityAnalytics(
  days = 30
): Promise<{ tableReady: boolean; data: ActivityAnalyticsData }> {
  const since = new Date();
  since.setDate(since.getDate() - Math.max(1, days));

  const { data, error } = await supabase
    .from("app_events")
    .select("*")
    .gte("created_at", since.toISOString())
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error) {
    if (isSchemaMissingError(error)) {
      return { tableReady: false, data: EMPTY_ANALYTICS };
    }
    throw error;
  }

  const events = (data ?? []) as AppEvent[];

  let mobileCount = 0;
  let tabletCount = 0;
  let desktopCount = 0;
  let failedLogins = 0;
  let successLogins = 0;
  let excelExports = 0;
  let waClicks = 0;
  let shiftsOpened = 0;
  let shiftsClosed = 0;
  let titipanSaved = 0;
  let cashOutsSaved = 0;

  const dailyMap = new Map<string, { usage: number; security: number }>();

  for (const ev of events) {
    if (ev.device_type === "mobile") mobileCount++;
    else if (ev.device_type === "tablet") tabletCount++;
    else desktopCount++;

    if (ev.event_name === "login_failed") failedLogins++;
    else if (ev.event_name === "login_success") successLogins++;
    else if (ev.event_name === "excel_exported") excelExports++;
    else if (ev.event_name === "wa_slip_clicked") waClicks++;
    else if (ev.event_name === "shift_opened") shiftsOpened++;
    else if (ev.event_name === "shift_closed") shiftsClosed++;
    else if (ev.event_name === "titipan_saved") titipanSaved++;
    else if (ev.event_name === "cash_out_saved") cashOutsSaved++;

    const dt = new Date(ev.created_at);
    const localDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
      dt.getDate()
    ).padStart(2, "0")}`;
    const bucket = dailyMap.get(localDate) ?? { usage: 0, security: 0 };
    if (ev.category === "security") bucket.security++;
    else bucket.usage++;
    dailyMap.set(localDate, bucket);
  }

  const totalEvents = events.length;
  const mobileRatio = totalEvents > 0 ? mobileCount / totalEvents : 0;

  const dailyActivity = Array.from(dailyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, val]) => ({
      date,
      label: formatDateID(date, "day"),
      usage: val.usage,
      security: val.security,
    }));

  const deviceMix = [
    { name: "Mobile", value: mobileCount, color: "#1D4ED8" },
    { name: "Tablet", value: tabletCount, color: "#0EA5E9" },
    { name: "Desktop", value: desktopCount, color: "#0F294A" },
  ].filter((d) => d.value > 0);

  const featureBreakdown = [
    { name: "Titipan Disimpan", count: titipanSaved, color: "#1D4ED8" },
    { name: "Shift Dibuka", count: shiftsOpened, color: "#059669" },
    { name: "Shift Ditutup", count: shiftsClosed, color: "#0F294A" },
    { name: "Kas Keluar", count: cashOutsSaved, color: "#D97706" },
    { name: "Slip WA Dikirim", count: waClicks, color: "#16A34A" },
    { name: "Export Excel", count: excelExports, color: "#0EA5E9" },
  ].sort((a, b) => b.count - a.count);

  return {
    tableReady: true,
    data: {
      totalEvents,
      mobileCount,
      tabletCount,
      desktopCount,
      mobileRatio,
      failedLogins,
      successLogins,
      excelExports,
      waClicks,
      shiftsOpened,
      shiftsClosed,
      titipanSaved,
      dailyActivity,
      deviceMix,
      featureBreakdown,
      recentEvents: events.slice(0, 40),
    },
  };
}
