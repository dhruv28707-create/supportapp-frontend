import RazorpayCheckout from 'react-native-razorpay';
import { apiFetch, ApiError } from '../api/client';
import { BACKEND_URL } from '../constants';
import type { PlanInfo } from '../hooks/usePlan';

export type Plan = 'free' | 'pro' | 'ultimate';

export interface PlanState {
  plan: Plan;
  messagesRemaining: number;
  nextRefreshAt: number | string | null;
  isLimitReached: boolean;
  expiresAt: string | null;
  isTrial: boolean;
  trialEndsAt: number | string | null;
  trialUsed: boolean;
  trialAvailable: boolean;
  showRefillTimer: boolean;
  messagesUsed: number;
  messagesTotal: number;
  /** Server-reported 0..100 percent of quota consumed. */
  quotaPercent: number;
  refillInMs: number | null;
  refreshHours: number | null;
  /** Server-granted developer account. Only source of truth for developer UI. */
  isDeveloper: boolean;
  /** True when the backend grants unlimited chat quota (developer accounts). */
  unlimited: boolean;
  /** Server placement hints for quota UI (null on older backends). */
  uiHints: {
    showQuotaInUsageOnly: boolean;
    hideQuotaInLobby: boolean;
    hideQuotaInChat: boolean;
  } | null;
  trialDaysRemaining: number | null;
  subscribedPersonas: string[];
  accessiblePersonas: string[] | null;
  period: 'monthly' | 'yearly' | null;
  refillThresholdMessages: number | null;
  refillStartedAt: number | null;
}

export type PaidPlan = 'pro' | 'ultimate';
export type BillingPeriod = 'monthly' | 'yearly';

/** GET /api/pricing */
export interface PricingCatalog {
  currency: 'INR';
  trial: { days: number; automatic: boolean };
  periods: BillingPeriod[];
  plans: { id: PaidPlan; messageLimit: number; refreshHours: number; refillThresholdMessages: number }[];
  freePersonalities: string[];
  personalities: {
    id: string;
    prices: Record<PaidPlan, Record<BillingPeriod, { amountPaise: number; amount: number }>>;
  }[];
}

/** POST /api/pricing/quote — the exact amount the order will charge. */
export interface PriceQuote {
  plan: PaidPlan;
  period: BillingPeriod;
  tier: string;
  personas: string[];
  lines: { personality: string; amountPaise: number }[];
  totalPaise: number;
  total: number;
  currency: 'INR';
}

export interface PlanOption {
  id: string;
  plan: Plan;
  tier: string | null;
  label: string;
  description: string;
  currency: 'INR';
  amountPaise: number;
  amount: number;
  period: 'monthly' | 'yearly' | null;
  messageLimit: number;
  refreshHours: number;
  highlights: string[];
  recommended: boolean;
}

export interface RazorpayCheckoutResult {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export class TrialApiError extends Error {
  status: number;
  body: any;
  constructor(status: number, body: any) {
    super(body?.error || `Request failed (${status})`);
    this.name = 'TrialApiError';
    this.status = status;
    this.body = body;
  }
  /** Machine-readable code, e.g. 'trial_already_used', 'already_subscribed'. */
  get code(): string | undefined {
    return this.body?.code;
  }
}

async function parseOrThrow<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new TrialApiError(res.status, data);
  return data as T;
}

function toPlanState(data: any): PlanState {
  const isTrial = data?.isTrial ?? false;
  const trialUsed = data?.trialUsed ?? false;
  const messagesRemaining = data?.messagesRemaining ?? 0;
  const messagesTotal = data?.messagesTotal ?? 0;
  const messagesUsed =
    data?.messagesUsed ?? (messagesTotal > 0 ? Math.max(0, messagesTotal - messagesRemaining) : 0);
  // Server scale is 0..100 (§E). Older backends that omit quotaPercent get
  // the same scale derived from the server-reported counts.
  const quotaPercent =
    typeof data?.quotaPercent === 'number'
      ? data.quotaPercent
      : messagesTotal > 0
        ? Math.min(100, Math.max(0, (messagesUsed / messagesTotal) * 100))
        : 0;
  return {
    plan: (data?.plan as Plan) || 'free',
    messagesRemaining,
    nextRefreshAt: data?.nextRefreshAt ?? null,
    isLimitReached: data?.isLimitReached ?? false,
    expiresAt: data?.expiresAt ?? null,
    isTrial,
    trialEndsAt: data?.trialEndsAt ?? null,
    trialUsed,
    // Trial eligibility is decided ONLY by the server (Issue 1) — never
    // inferred locally from account age, token claims, or trialUsed.
    trialAvailable: data?.trialAvailable === true,
    showRefillTimer: data?.showRefillTimer === true,
    messagesUsed,
    messagesTotal,
    quotaPercent,
    refillInMs: typeof data?.refillInMs === 'number' ? data.refillInMs : null,
    refreshHours: typeof data?.refreshHours === 'number' ? data.refreshHours : null,
    isDeveloper: data?.isDeveloper === true,
    unlimited: data?.unlimited === true,
    uiHints: data?.uiHints
      ? {
          showQuotaInUsageOnly: data.uiHints.showQuotaInUsageOnly !== false,
          hideQuotaInLobby: data.uiHints.hideQuotaInLobby !== false,
          hideQuotaInChat: data.uiHints.hideQuotaInChat !== false,
        }
      : null,
    trialDaysRemaining: typeof data?.trialDaysRemaining === 'number' ? data.trialDaysRemaining : null,
    subscribedPersonas: Array.isArray(data?.subscribedPersonas)
      ? data.subscribedPersonas.filter((p: unknown) => typeof p === 'string')
      : [],
    accessiblePersonas: Array.isArray(data?.accessiblePersonas)
      ? data.accessiblePersonas.filter((p: unknown) => typeof p === 'string')
      : null,
    period: data?.period === 'monthly' || data?.period === 'yearly' ? data.period : null,
    refillThresholdMessages:
      typeof data?.refillThresholdMessages === 'number' ? data.refillThresholdMessages : null,
    refillStartedAt: typeof data?.refillStartedAt === 'number' ? data.refillStartedAt : null,
  };
}

export interface UsageState extends PlanState {
  uiHints: {
    showQuotaInUsageOnly: boolean;
    hideQuotaInLobby: boolean;
    hideQuotaInChat: boolean;
  } | null;
}

function toUsageState(data: any): UsageState {
  const base = toPlanState(data);
  return {
    ...base,
    uiHints: data?.uiHints
      ? {
          showQuotaInUsageOnly: data.uiHints.showQuotaInUsageOnly ?? true,
          hideQuotaInLobby: data.uiHints.hideQuotaInLobby ?? true,
          hideQuotaInChat: data.uiHints.hideQuotaInChat ?? true,
        }
      : null,
  };
}

/** GET /api/user/plan */
export async function fetchPlan(): Promise<PlanState> {
  const res = await apiFetch('/api/user/plan');
  const data = await parseOrThrow<any>(res);
  return toPlanState(data);
}

/** GET /api/user/usage */
export async function fetchUsage(): Promise<UsageState> {
  const res = await apiFetch('/api/user/usage');
  const data = await parseOrThrow<any>(res);
  return toUsageState(data);
}

/** GET /api/plans */
export async function fetchPlans(): Promise<{ currency: string; options: PlanOption[] }> {
  try {
    const res = await apiFetch('/api/plans');
    return await parseOrThrow(res);
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 401)) throw e;
    const res = await fetch(`${BACKEND_URL}/api/plans`);
    return await parseOrThrow(res);
  }
}

/** GET /api/pricing — per-personality prices for every plan and period. */
export async function fetchPricing(): Promise<PricingCatalog> {
  try {
    const res = await apiFetch('/api/pricing');
    return await parseOrThrow<PricingCatalog>(res);
  } catch (e) {
    // The catalog is public; if the token path fails, read it anonymously.
    if (e instanceof TrialApiError) throw e;
    const res = await fetch(`${BACKEND_URL}/api/pricing`);
    return await parseOrThrow<PricingCatalog>(res);
  }
}

/**
 * POST /api/pricing/quote — ask the server for the exact total of a
 * selection. The UI shows THIS number (never a locally summed one), and the
 * order endpoint charges the same figure.
 */
export async function fetchQuote(
  personas: string[],
  plan: PaidPlan,
  period: BillingPeriod,
): Promise<PriceQuote> {
  const res = await apiFetch('/api/pricing/quote', {
    method: 'POST',
    body: JSON.stringify({ personas, plan, period }),
  });
  return parseOrThrow<PriceQuote>(res);
}

/**
 * POST /api/trial/start — DEPRECATED. The 7-day trial now starts by itself
 * when the account is created; the app no longer calls this.
 */
export async function startUltimateTrial(): Promise<{
  success: true;
  isTrial: true;
  plan: 'ultimate';
  trialDays: number;
  startedAt: string;
  trialEndsAt: string;
  expiresAt: string;
}> {
  const res = await apiFetch('/api/trial/start', { method: 'POST', body: JSON.stringify({}) });
  return parseOrThrow(res);
}

/** POST /api/payment-order */
export function createPaymentOrder(tier: string): Promise<{
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
}> {
  return apiFetch('/api/payment-order', {
    method: 'POST',
    body: JSON.stringify({ tier }),
  }).then((res) =>
    parseOrThrow<{ orderId: string; amount: number; currency: string; keyId: string }>(res),
  );
}

/** POST /api/payment-order for a personality selection. */
export function createPersonaOrder(
  personas: string[],
  plan: PaidPlan,
  period: BillingPeriod,
): Promise<{
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
  personas: string[];
  plan: PaidPlan;
  period: BillingPeriod;
}> {
  return apiFetch('/api/payment-order', {
    method: 'POST',
    body: JSON.stringify({ personas, plan, period }),
  }).then((res) => parseOrThrow(res));
}

/** POST /api/payment-verify */
export function verifyPayment(p: RazorpayCheckoutResult): Promise<{
  success: boolean;
  plan: Plan;
  expiresAt: string | null;
  alreadyVerified?: boolean;
  personas?: string[];
}> {
  return apiFetch('/api/payment-verify', {
    method: 'POST',
    body: JSON.stringify(p),
  }).then((res) =>
    parseOrThrow<{
      success: boolean;
      plan: Plan;
      expiresAt: string | null;
      alreadyVerified?: boolean;
      personas?: string[];
    }>(res),
  );
}

// --- Refunds ---------------------------------------------------------------
// The server decides every amount and every deadline; the app only shows what
// these calls return.

export interface RefundableOrder {
  orderId: string;
  personas: string[];
  plan: string | null;
  period: string | null;
  /** What the user paid, in paise. */
  paidAmountPaise: number;
  refundPercent: number;
  refundLabel: 'full' | 'half' | 'quarter';
  /** What they would get back right now, in paise. */
  refundAmountPaise: number;
  paidAt: string;
  /** When the current refund level ends and a smaller one starts. */
  tierEndsAt: string;
  /** When the refund option disappears. */
  windowEndsAt: string;
  /** Would have been full, but the 3-full-refund cap is used up. */
  fullRefundLimitReached: boolean;
}

export interface RefundOptions {
  /** False means: hide the refund button. */
  canRefund: boolean;
  orders: RefundableOrder[];
  fullRefundsUsed: number;
  fullRefundsRemaining: number;
  policy: {
    tiers: { withinHours: number; percent: number; label: string }[];
    windowHours: number;
    maxFullRefunds: number;
    summary: string;
  };
}

export interface RefundResult {
  success: boolean;
  orderId: string;
  percent: number;
  label: string;
  refundedAmountPaise: number;
  paidAmountPaise: number;
  personas: string[];
  accessRevoked: boolean;
}

/** GET /api/payment-refund */
export function fetchRefundOptions(): Promise<RefundOptions> {
  return apiFetch('/api/payment-refund').then((res) => parseOrThrow<RefundOptions>(res));
}

/** POST /api/payment-refund */
export function requestRefund(orderId: string): Promise<RefundResult> {
  return apiFetch('/api/payment-refund', {
    method: 'POST',
    body: JSON.stringify({ orderId }),
  }).then((res) => parseOrThrow<RefundResult>(res));
}

/** POST /api/payment-cancel */
export function cancelSubscription(): Promise<{ ok: boolean; message: string }> {
  return apiFetch('/api/payment-cancel', { method: 'POST', body: JSON.stringify({}) }).then((res) =>
    parseOrThrow<{ ok: boolean; message: string }>(res),
  );
}

/**
 * DELETE /api/account — server-side purge only.
 *
 * The purge can take 60s+, so callers must pass a long timeout (60-90s).
 * Returns the raw status + parsed body WITHOUT throwing so the caller can
 * branch exactly per backend contract:
 *   200 { success:true, firebaseAuthDeleted !== false } → deleted, safe to sign out
 *   500 { code:'auth_delete_failed' }                  → Auth record survived, stay signed in
 *   409 { code:'active_subscription' }                 → cancel first, then retry
 *   401 { code:'auth/user-not-found' }                 → already deleted, safe to sign out
 *
 * Do NOT call currentUser.delete() and do NOT delete Firestore docs
 * client-side (firestore.rules denies user doc delete for non-admins).
 * Never treat timeout/abort as success — let it throw to the caller.
 */
export const DELETE_ACCOUNT_TIMEOUT_MS = 75_000;

export interface DeleteAccountResponse {
  status: number;
  body: any;
}

export async function requestAccountDeletion(
  timeoutMs: number = DELETE_ACCOUNT_TIMEOUT_MS,
): Promise<DeleteAccountResponse> {
  try {
    const res = await apiFetch('/api/account', { method: 'DELETE' }, timeoutMs);
    const body = await res.json().catch(() => ({}));
    return { status: res.status, body };
  } catch (e: any) {
    // apiFetch throws ApiError(401) instead of returning the 401 response
    // (it refreshes the token once, then signs out locally). For the delete
    // flow that means "token no longer valid" — i.e. the Auth record is
    // already gone — so surface it as data, not a throw, letting the caller
    // take the already-deleted + sign-out path. Timeouts/aborts rethrow:
    // they must never look like success.
    if (e?.name === 'ApiError' && e?.status === 401) {
      return { status: 401, body: { code: 'auth/user-not-found', error: e?.message } };
    }
    throw e;
  }
}

/** Order -> Razorpay checkout -> verify. Returns the fresh plan. */
export async function buyPlan(
  tier: string,
  meta?: { name?: string; description?: string; email?: string; contact?: string; username?: string },
): Promise<PlanInfo> {
  const order = await createPaymentOrder(tier);
  const orderKey = order.keyId;
  if (!orderKey || !order.orderId) {
    throw new Error('Payment order is missing keyId/orderId. Please try again.');
  }
  const result = (await RazorpayCheckout.open({
    key: orderKey,
    order_id: order.orderId,
    amount: order.amount,
    currency: order.currency || 'INR',
    name: meta?.name ?? 'SafeSpace',
    description: meta?.description ?? 'Subscription',
    prefill: { email: meta?.email || '', contact: meta?.contact || '', name: meta?.username || '' },
  })) as unknown as RazorpayCheckoutResult;
  await verifyPayment(result);
  return fetchPlan();
}