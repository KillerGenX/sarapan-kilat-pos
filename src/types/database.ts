export type CommissionType = "fixed" | "percent";
export type UserRole = "owner" | "staff";
export type ShiftStatus = "open" | "closed";
export type EntryPaymentMethod = "transfer" | "cash_pos" | "pending";

export interface Branch {
  id: string;
  code: string;
  name: string;
  pic_name: string;
  address: string;
  monthly_target: number;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PriceTier {
  id: string;
  code: string;
  name: string;
  selling_price: number;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PricingSchemeRate {
  id: string;
  scheme_id: string;
  tier_id: string;
  margin_value: number;
}

export interface PricingScheme {
  id: string;
  code: string;
  name: string;
  commission_type: CommissionType;
  description: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  rates?: PricingSchemeRate[];
}

export interface Consignor {
  id: string;
  name: string;
  scheme_id: string;
  custom_margin_10k: number | null;
  custom_margin_5k: number | null;
  phone: string;
  bank_account: string;
  notes: string;
  access_code?: string | null;
  broadcast_opt_in: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  scheme?: PricingScheme;
}

export interface AppUser {
  id: string;
  username: string;
  full_name: string;
  pin_code?: string;
  role: UserRole;
  branch_id: string | null;
  is_active: boolean;
  failed_attempts?: number;
  locked_until?: string | null;
  last_login_at?: string | null;
  created_at: string;
  updated_at: string;
  branch?: Branch | null;
}

export type AuthResult =
  | { ok: true; user: SafeUser }
  | {
      ok: false;
      code: string;
      message: string;
      remainingAttempts?: number;
      remainingMinutes?: number;
    };

export type AppEventCategory = "usage" | "security" | "export" | "navigation";
export type DeviceType = "mobile" | "tablet" | "desktop";

export interface AppEvent {
  id: string;
  event_name: string;
  category: AppEventCategory;
  user_id: string | null;
  username: string;
  role: string;
  branch_id: string | null;
  branch_name: string;
  device_type: DeviceType;
  path: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ActivityAnalyticsData {
  totalEvents: number;
  mobileCount: number;
  tabletCount: number;
  desktopCount: number;
  mobileRatio: number;
  failedLogins: number;
  successLogins: number;
  excelExports: number;
  waClicks: number;
  shiftsOpened: number;
  shiftsClosed: number;
  titipanSaved: number;
  dailyActivity: { date: string; label: string; usage: number; security: number }[];
  deviceMix: MixPoint[];
  featureBreakdown: { name: string; count: number; color: string }[];
  recentEvents: AppEvent[];
}

export interface SafeUser {
  id: string;
  username: string;
  full_name: string;
  role: UserRole;
  branch_id: string | null;
  branch_name: string | null;
}

export interface Shift {
  id: string;
  shift_date: string;
  branch_id: string;
  staff_name: string;
  opened_by: string | null;
  opened_at: string;
  closed_at: string | null;
  opening_cash: number;
  qris_amount: number;
  transfer_amount: number;
  owner_transfer_amount: number;
  actual_cash: number | null;
  expected_cash: number;
  cash_variance: number | null;
  status: ShiftStatus;
  is_locked: boolean;
  proof_photo_url: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
  branch?: Branch;
}

export interface ConsignmentEntry {
  id: string;
  shift_id: string;
  shift_date: string;
  branch_id: string;
  consignor_id: string;
  tier_id: string;
  qty_in: number;
  qty_returned: number;
  qty_sold: number;
  selling_price_snapshot: number;
  cost_price_snapshot: number;
  margin_snapshot: number;
  discount_amount: number;
  payment_method: EntryPaymentMethod;
  created_at: string;
  updated_at: string;
  consignor?: Consignor;
  tier?: PriceTier;
  branch?: Branch;
}

export interface CashOut {
  id: string;
  shift_id: string;
  shift_date: string;
  branch_id: string;
  category: string;
  description: string;
  amount: number;
  proof_photo_url: string | null;
  created_at: string;
  branch?: Branch;
}

export interface OwnerExpense {
  id: string;
  expense_date: string;
  branch_id: string | null;
  category: string;
  description: string;
  amount: number;
  proof_photo_url: string | null;
  created_at: string;
  branch?: Branch | null;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  target_audience: "all_active" | "branch" | "opt_in";
  branch_id: string | null;
  created_by: string | null;
  is_active: boolean;
  created_at: string;
}

export interface SlipBranchBreakdown {
  branchId: string;
  branchName: string;
  items: {
    tierId: string;
    tierName: string;
    qtyIn: number;
    qtyReturned: number;
    qtySold: number;
    costPrice: number;
    sellingPrice: number;
    subtotalPayout: number;
    subtotalRevenue: number;
    subtotalMargin: number;
  }[];
  totalPayout: number;
  totalRevenue: number;
  totalMargin: number;
}

export interface ConsignorSlipSummary {
  consignorId: string;
  consignorName: string;
  schemeName: string;
  phone: string;
  bankAccount: string;
  qtyIn: number;
  qtyReturned: number;
  qtySold: number;
  revenue: number;
  margin: number;
  payoutTotal: number;
  payoutCashPos: number;
  payoutTransfer: number;
  payoutPending: number;
  branches: SlipBranchBreakdown[];
}

export interface DashboardKPI {
  revenue: number;
  consignorPayout: number;
  grossMargin: number;
  totalCashOuts: number;
  totalOwnerExpenses: number;
  totalExpenses: number;
  netProfit: number;
  qtyIn: number;
  qtyReturned: number;
  qtySold: number;
  sellThroughRate: number;
  totalVariance: number;
  varianceCount: number;
  pendingPayout: number;
}

export interface DailyTrendPoint {
  date: string;
  label: string;
  revenue: number;
  grossMargin: number;
  netProfit: number;
  qtySold: number;
  sellThroughRate: number;
}

export interface BranchPerformancePoint {
  branchId: string;
  branchName: string;
  revenue: number;
  grossMargin: number;
  expenses: number;
  netProfit: number;
  qtyIn: number;
  qtySold: number;
  sellThroughRate: number;
  monthlyTarget: number;
  variance: number;
}

export interface TopConsignorPoint {
  consignorId: string;
  name: string;
  revenue: number;
  margin: number;
  qtySold: number;
}

export interface MixPoint {
  name: string;
  value: number;
  color: string;
}

export interface DashboardData {
  kpi: DashboardKPI;
  dailyTrend: DailyTrendPoint[];
  branchPerformance: BranchPerformancePoint[];
  topConsignors: TopConsignorPoint[];
  tierMix: MixPoint[];
  paymentMix: MixPoint[];
  todayShifts: Shift[];
  branches: Branch[];
  shifts?: Shift[];
  allConsignors?: TopConsignorPoint[];
}

export interface PortalConsignorProfile {
  id: string;
  name: string;
  phone: string;
  bank_account: string;
  access_code: string;
}

export interface PortalConsignorEntry {
  id: string;
  shift_date: string;
  branch_id: string;
  branch_name: string;
  tier_name: string;
  qty_in: number;
  qty_returned: number;
  qty_sold: number;
  cost_price: number;
  payment_method: EntryPaymentMethod;
  shift_status: ShiftStatus;
  shift_locked: boolean;
  is_final: boolean;
}

export interface PortalAnnouncement {
  id: string;
  title: string;
  message: string;
  created_at: string;
}

export type PortalLookupResult =
  | {
      ok: true;
      consignor: PortalConsignorProfile;
      entries: PortalConsignorEntry[];
      announcements: PortalAnnouncement[];
    }
  | {
      ok: false;
      code: string;
      message: string;
    };
