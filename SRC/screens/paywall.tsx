import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/AppNavigator";
import { useToken } from "../context/TokenContext";
import auth from "@react-native-firebase/auth";
import RazorpayCheckout from "react-native-razorpay";
import {
  BillingPeriod,
  PaidPlan,
  PriceQuote,
  PricingCatalog,
  TrialApiError,
  createPersonaOrder,
  fetchPricing,
  fetchQuote,
  verifyPayment,
} from "../services/safeSpaceApi";
import type { PlanInfo } from "../hooks/usePlan";
import { FREE_PERSONALITIES, TRIAL_DAYS, VALID_PERSONALITIES } from "../constants";
import DeveloperBadge from "../components/DeveloperBadge";
import { colors } from "../theme";

const PERSONA_EMOJI: Record<string, string> = {
  Father: "👨",
  Mother: "👩",
  Brother: "👦",
  Sister: "👧",
  "Best Friend": "💯",
  Mentor: "🎓",
  Guide: "🙏",
  Stranger: "🎭",
};

const PLAN_LABEL: Record<PaidPlan, string> = { pro: "Pro", ultimate: "Ultimate" };

// Short delay so verify/webhook can persist the new subscription before we re-read it.
const PLAN_POLL_DELAY_MS = 4000;

/** 17500 paise -> "175", 17550 paise -> "175.50". */
function formatRupees(paise: number): string {
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

/** True once the server's plan state shows every purchased personality. */
function planReflectsPurchase(p: PlanInfo, picked: string[]): boolean {
  if (p.plan === "free" || p.isTrial) return false;
  return picked.every((name) => p.subscribedPersonas.includes(name));
}

export default function PaywallScreen() {
  type PaywallNavProp = NativeStackNavigationProp<RootStackParamList>;

  const navigation = useNavigation<PaywallNavProp>();
  // The screen only reserves the top edge, so the bottom bar must clear the
  // system navigation buttons / gesture bar itself.
  const insets = useSafeAreaInsets();
  const {
    plan,
    refreshPlan,
    isTrial,
    trialDaysRemaining,
    trialUsed,
    isDeveloper,
    subscribedPersonas,
    accessiblePersonas,
    refreshDeveloperAccess,
  } = useToken();

  const normalizedPlan = (plan ?? "").toLowerCase();
  // While a paid (non-trial) term is running the server only accepts more
  // personalities on that same plan, so the plan choice is locked to it.
  const runningPlan: PaidPlan | null =
    !isTrial && (normalizedPlan === "pro" || normalizedPlan === "ultimate")
      ? (normalizedPlan as PaidPlan)
      : null;

  // Personalities already covered by the running paid term. Legacy plan-wide
  // subscribers have no explicit list, so use what the server says they can use.
  const ownedPersonas: string[] = useMemo(() => {
    if (!runningPlan) return [];
    return subscribedPersonas.length > 0 ? subscribedPersonas : accessiblePersonas ?? [];
  }, [runningPlan, subscribedPersonas, accessiblePersonas]);

  const [catalog, setCatalog] = useState<PricingCatalog | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogNonce, setCatalogNonce] = useState(0);

  const [selected, setSelected] = useState<string[]>([]);
  const [planChoice, setPlanChoice] = useState<PaidPlan>("pro");
  const [period, setPeriod] = useState<BillingPeriod>("monthly");

  const [quote, setQuote] = useState<PriceQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteNonce, setQuoteNonce] = useState(0);

  const [buying, setBuying] = useState(false);
  const [activating, setActivating] = useState(false);
  const [paymentFailed, setPaymentFailed] = useState(false);
  const lastPurchaseRef = useRef<string[]>([]);

  // Keep the plan choice on the running plan.
  useEffect(() => {
    if (runningPlan) setPlanChoice(runningPlan);
  }, [runningPlan]);

  // Prices come only from the server catalog — nothing is assumed locally.
  useEffect(() => {
    let mounted = true;
    setCatalogLoading(true);
    setCatalogError(null);
    fetchPricing()
      .then((c) => {
        if (mounted) setCatalog(c);
      })
      .catch((e: any) => {
        if (mounted) setCatalogError(e?.message || "Could not load prices.");
      })
      .finally(() => {
        if (mounted) setCatalogLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [catalogNonce]);

  // The total shown is the SERVER's quote for the current selection, and the
  // order endpoint charges that same figure.
  useEffect(() => {
    if (selected.length === 0) {
      setQuote(null);
      setQuoteError(null);
      setQuoteLoading(false);
      return;
    }
    let cancelled = false;
    setQuoteLoading(true);
    setQuoteError(null);
    const timer = setTimeout(() => {
      fetchQuote(selected, planChoice, period)
        .then((q) => {
          if (!cancelled) setQuote(q);
        })
        .catch((e: any) => {
          if (cancelled) return;
          setQuote(null);
          setQuoteError(e?.message || "Could not calculate the price.");
        })
        .finally(() => {
          if (!cancelled) setQuoteLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selected, planChoice, period, quoteNonce]);

  const planMeta = (id: PaidPlan) => catalog?.plans.find((p) => p.id === id);

  const personaOrder = useMemo(() => {
    const ids = catalog?.personalities.map((p) => p.id) ?? [];
    const known = VALID_PERSONALITIES as readonly string[];
    // Brother and Sister stay free after the trial, so there is nothing to buy.
    return ids.filter((id) => known.includes(id) && !FREE_PERSONALITIES.includes(id));
  }, [catalog]);

  const selectablePersonas = personaOrder.filter((id) => !ownedPersonas.includes(id));
  const allSelected =
    selectablePersonas.length > 0 && selectablePersonas.every((id) => selected.includes(id));

  const togglePersona = (id: string) => {
    if (buying || ownedPersonas.includes(id)) return;
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };

  const toggleAll = () => {
    if (buying) return;
    setSelected(allSelected ? [] : selectablePersonas);
  };

  const priceOf = (id: string): number | null => {
    const entry = catalog?.personalities.find((p) => p.id === id);
    return entry ? entry.prices[planChoice][period].amountPaise : null;
  };

  // The quote must describe exactly what is on screen before we allow a purchase.
  const quoteMatches =
    quote !== null &&
    quote.plan === planChoice &&
    quote.period === period &&
    quote.personas.length === selected.length &&
    selected.every((p) => quote.personas.includes(p));
  const canSubscribe = quoteMatches && !quoteLoading && !buying && !!catalog;

  const confirmActivation = async (picked: string[]): Promise<boolean> => {
    let fresh = await refreshPlan();
    if (!planReflectsPurchase(fresh, picked)) {
      await new Promise<void>((resolve) => setTimeout(() => resolve(), PLAN_POLL_DELAY_MS));
      fresh = await refreshPlan();
    }
    return planReflectsPurchase(fresh, picked);
  };

  const handleSubscribe = async () => {
    if (!canSubscribe || !quote) return;
    const user = auth().currentUser;
    if (!user) {
      Alert.alert("Not logged in", "Please log in to subscribe.");
      return;
    }

    const picked = [...selected];
    try {
      setBuying(true);
      setPaymentFailed(false);

      const order = await createPersonaOrder(picked, planChoice, period);

      // Users must pay exactly the amount they were shown. If the server's
      // order differs from the quote on screen, stop and re-quote.
      if (order.amount !== quote.totalPaise) {
        setQuoteNonce((n) => n + 1);
        throw new Error("The price just changed. Please review the new total and try again.");
      }
      if (!order.keyId || !order.orderId) {
        throw new Error("Payment order is missing a Razorpay key or order id. Please try again.");
      }

      const paymentData = await RazorpayCheckout.open({
        description: `${picked.length} personalit${picked.length === 1 ? "y" : "ies"} – ${PLAN_LABEL[planChoice]} ${period === "monthly" ? "Monthly" : "Yearly"}`,
        currency: order.currency || "INR",
        key: order.keyId,
        amount: order.amount,
        order_id: order.orderId,
        name: "SafeSpace",
        prefill: {
          email: user.email || "",
          contact: "",
          name: user.displayName || "",
        },
        theme: { color: colors.primary },
      });

      const verified = await verifyPayment({
        razorpay_order_id: paymentData.razorpay_order_id,
        razorpay_payment_id: paymentData.razorpay_payment_id,
        razorpay_signature: paymentData.razorpay_signature,
      });
      if (!verified.success && !verified.alreadyVerified) {
        throw new Error("Verification failed");
      }

      lastPurchaseRef.current = picked;
      setActivating(true);
      const ok = await confirmActivation(picked);
      if (!ok) {
        setPaymentFailed(true);
        return;
      }
      setActivating(false);
      setSelected([]);
      Alert.alert(
        "Payment Successful",
        `${picked.join(", ")} ${picked.length === 1 ? "is" : "are"} now unlocked on your ${PLAN_LABEL[planChoice]} plan.`,
        [{ text: "Continue", onPress: () => navigation.goBack() }]
      );
    } catch (error: any) {
      setActivating(false);
      if (error?.code === "PAYMENT_CANCELLED") {
        Alert.alert("Cancelled", "Payment was cancelled.");
        return;
      }
      if (error instanceof TrialApiError) {
        if (error.code === "developer_account") {
          await refreshDeveloperAccess().catch(() => {});
          Alert.alert("Developer account", "Developer accounts already have full access.");
          return;
        }
        if (error.code === "plan_mismatch") {
          await refreshPlan().catch(() => {});
          Alert.alert("Plan in use", error.message);
          return;
        }
        if (error.code === "pricing_misconfigured") {
          Alert.alert("Prices unavailable", "Pricing is temporarily unavailable. Please try again soon.");
          return;
        }
        if (error.status === 429) {
          Alert.alert(
            "Please wait",
            error.message ||
              "Too many pending orders. Please complete or wait for your open checkout before creating a new one."
          );
          return;
        }
      }
      Alert.alert("Payment Failed", error?.message || "Something went wrong.");
    } finally {
      setBuying(false);
    }
  };

  const handleRetry = async () => {
    setPaymentFailed(false);
    setActivating(true);
    const ok = await confirmActivation(lastPurchaseRef.current);
    if (!ok) {
      setPaymentFailed(true);
      return;
    }
    setActivating(false);
    setSelected([]);
    Alert.alert("Plan Activated", "Your personalities are now unlocked.", [
      { text: "Continue", onPress: () => navigation.goBack() },
    ]);
  };

  if (activating) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.activatingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.activatingTitle}>Activating your plan...</Text>
          <Text style={styles.activatingSub}>Please wait while we confirm your payment</Text>
          {paymentFailed && (
            <View style={styles.retryContainer}>
              <Text style={styles.retryText}>Your personalities are not showing yet. Please retry.</Text>
              <TouchableOpacity style={styles.retryBtn} onPress={handleRetry} activeOpacity={0.85}>
                <Text style={styles.retryBtnText}>Retry</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </SafeAreaView>
    );
  }

  if (isDeveloper) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Personalities</Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.heroTitle}>Developer access</Text>
          <Text style={styles.heroSub}>Your account already has full access</Text>

          <View style={styles.allOwnedCard}>
            <DeveloperBadge />
            <Text style={[styles.allOwnedTitle, styles.developerHeadline]}>Unlimited (Developer)</Text>
            <Text style={styles.allOwnedSub}>
              Every persona is unlocked and messages never consume quota. Plans, trials,
              and payments are disabled for developer accounts.
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const everyPersonaOwned =
    !!runningPlan && personaOrder.length > 0 && personaOrder.every((id) => ownedPersonas.includes(id));

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Personalities</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.heroTitle}>Choose who you talk to</Text>
        <Text style={styles.heroSub}>Pick one, a few, or all of them. Brother and Sister are always free.</Text>

        <View style={styles.currentPlanBadge}>
          <Text style={styles.currentPlanText}>
            {isTrial
              ? "PREMIUM TRIAL"
              : runningPlan
                ? `${PLAN_LABEL[runningPlan].toUpperCase()} PLAN`
                : "FREE PLAN"}
          </Text>
        </View>

        {isTrial ? (
          <View style={styles.trialBanner}>
            <Text style={styles.trialBannerTitle}>Your {TRIAL_DAYS}-day Premium trial is active</Text>
            <Text style={styles.trialBannerSub}>
              {trialDaysRemaining ?? 0} day{trialDaysRemaining === 1 ? "" : "s"} left — every personality is unlocked.
              Pick the ones you want to keep before it ends.
            </Text>
          </View>
        ) : trialUsed && !runningPlan ? (
          <View style={styles.trialEnded}>
            <Text style={styles.trialEndedText}>
              Your free trial has ended — choose the personalities you want to keep.
            </Text>
          </View>
        ) : null}

        {catalogLoading ? (
          <ActivityIndicator style={styles.loader} size="large" color={colors.primary} />
        ) : catalogError || !catalog ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{catalogError || "Could not load prices."}</Text>
            <TouchableOpacity
              style={styles.retryBtn}
              onPress={() => setCatalogNonce((n) => n + 1)}
              activeOpacity={0.85}
            >
              <Text style={styles.retryBtnText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : everyPersonaOwned ? (
          <View style={styles.allOwnedCard}>
            <Text style={styles.allOwnedTitle}>You have every personality</Text>
            <Text style={styles.allOwnedSub}>
              Every personality is unlocked on your {PLAN_LABEL[runningPlan!]} plan.
            </Text>
          </View>
        ) : (
          <>
            <Text style={styles.sectionLabel}>1 · Plan</Text>
            <View style={styles.planRow}>
              {(["pro", "ultimate"] as PaidPlan[]).map((id) => {
                const meta = planMeta(id);
                const active = planChoice === id;
                const disabled = !!runningPlan && runningPlan !== id;
                return (
                  <TouchableOpacity
                    key={id}
                    style={[styles.planCard, active && styles.planCardActive, disabled && styles.disabled]}
                    onPress={() => !disabled && !buying && setPlanChoice(id)}
                    activeOpacity={0.85}
                    disabled={disabled}
                  >
                    <Text style={[styles.planCardName, active && styles.planCardNameActive]}>
                      {PLAN_LABEL[id]}
                    </Text>
                    {meta && (
                      <Text style={[styles.planCardSub, active && styles.planCardSubActive]}>
                        {meta.messageLimit} messages · refills {meta.refreshHours}h after you use{" "}
                        {meta.refillThresholdMessages}
                      </Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
            {runningPlan && (
              <Text style={styles.noteText}>
                You&apos;re on {PLAN_LABEL[runningPlan]}. New personalities are added to this plan.
              </Text>
            )}

            <Text style={styles.sectionLabel}>2 · Billing</Text>
            <View style={styles.toggleContainer}>
              {(["monthly", "yearly"] as BillingPeriod[]).map((p) => (
                <TouchableOpacity
                  key={p}
                  style={[styles.toggleBtn, period === p && styles.toggleBtnActive]}
                  onPress={() => !buying && setPeriod(p)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.toggleText, period === p && styles.toggleTextActive]}>
                    {p === "monthly" ? "Monthly" : "Yearly"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.sectionRow}>
              <Text style={styles.sectionLabel}>3 · Personalities</Text>
              {selectablePersonas.length > 1 && (
                <TouchableOpacity onPress={toggleAll} disabled={buying} activeOpacity={0.7}>
                  <Text style={styles.selectAll}>{allSelected ? "Clear all" : "Select all"}</Text>
                </TouchableOpacity>
              )}
            </View>

            {personaOrder.map((id) => {
              const owned = ownedPersonas.includes(id);
              const checked = selected.includes(id);
              const price = priceOf(id);
              return (
                <TouchableOpacity
                  key={id}
                  style={[styles.personaRow, checked && styles.personaRowActive, owned && styles.personaRowOwned]}
                  onPress={() => togglePersona(id)}
                  activeOpacity={owned ? 1 : 0.85}
                  disabled={owned || buying}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: checked || owned, disabled: owned }}
                >
                  <Text style={styles.personaEmoji}>{PERSONA_EMOJI[id] ?? "💬"}</Text>
                  <View style={styles.personaTextWrap}>
                    <Text style={styles.personaName}>{id}</Text>
                    <Text style={styles.personaPrice}>
                      {owned
                        ? "Unlocked"
                        : price !== null
                          ? `₹${formatRupees(price)}/${period === "monthly" ? "month" : "year"}`
                          : "—"}
                    </Text>
                  </View>
                  <View style={[styles.checkbox, (checked || owned) && styles.checkboxOn]}>
                    {(checked || owned) && <Text style={styles.checkMark}>✓</Text>}
                  </View>
                </TouchableOpacity>
              );
            })}

            <Text style={styles.footer}>
              Payments are secure. Cancel anytime within 24 hours for a full refund.{"\n"}
              Monthly plans renew every 30 days. Yearly plans renew annually.{"\n"}
              Adding personalities starts a new billing term from the day you pay.
            </Text>
          </>
        )}
      </ScrollView>

      {catalog && !catalogError && !everyPersonaOwned && (
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
          <View style={styles.bottomInfo}>
            <Text style={styles.bottomCount}>
              {selected.length === 0
                ? "Select personalities"
                : `${selected.length} personalit${selected.length === 1 ? "y" : "ies"} · ${PLAN_LABEL[planChoice]} · ${period === "monthly" ? "Monthly" : "Yearly"}`}
            </Text>
            {quoteError ? (
              <Text style={styles.bottomError}>{quoteError}</Text>
            ) : selected.length > 0 ? (
              quoteLoading || !quoteMatches ? (
                <ActivityIndicator size="small" color={colors.primary} style={styles.bottomSpinner} />
              ) : (
                <Text style={styles.bottomTotal}>₹{formatRupees(quote!.totalPaise)}</Text>
              )
            ) : null}
          </View>
          <TouchableOpacity
            style={[styles.subscribeBtn, !canSubscribe && styles.subscribeBtnDisabled]}
            onPress={handleSubscribe}
            disabled={!canSubscribe}
            activeOpacity={0.85}
          >
            {buying ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={styles.subscribeBtnText}>
                {quoteMatches && quote ? `Pay ₹${formatRupees(quote.totalPaise)}` : "Subscribe"}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: { width: 60 },
  backText: { color: colors.primary, fontSize: 15, fontWeight: "600" },
  headerTitle: { fontSize: 18, fontWeight: "700", color: colors.text },
  headerSpacer: { width: 60 },

  content: { padding: 24, paddingBottom: 32, alignItems: "center" },
  loader: { marginTop: 40 },

  heroTitle: { fontSize: 24, fontWeight: "800", color: colors.text, textAlign: "center" },
  heroSub: {
    fontSize: 14,
    color: colors.textMuted,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 20,
  },

  currentPlanBadge: {
    backgroundColor: colors.border,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 6,
    marginBottom: 20,
  },
  currentPlanText: { fontSize: 13, fontWeight: "700", color: colors.primary, letterSpacing: 0.5 },

  trialBanner: {
    width: "100%",
    backgroundColor: colors.primaryDarker,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  trialBannerTitle: { color: colors.onPrimary, fontSize: 14, fontWeight: "700" },
  trialBannerSub: { color: colors.onPrimaryMuted, fontSize: 12, marginTop: 2 },
  trialEnded: {
    width: "100%",
    backgroundColor: colors.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  trialEndedText: { fontSize: 13, color: colors.text, textAlign: "center", fontWeight: "600" },

  errorCard: {
    width: "100%",
    alignItems: "center",
    backgroundColor: colors.dangerBg,
    borderRadius: 16,
    padding: 20,
  },
  errorText: { fontSize: 14, color: colors.danger, fontWeight: "600", marginBottom: 14, textAlign: "center" },

  allOwnedCard: {
    width: "100%",
    backgroundColor: colors.onPrimary,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: colors.primary,
    padding: 28,
    alignItems: "center",
    marginTop: 8,
  },
  allOwnedTitle: { fontSize: 20, fontWeight: "800", color: colors.text, textAlign: "center", marginBottom: 10 },
  allOwnedSub: { fontSize: 14, color: colors.textMuted, textAlign: "center", lineHeight: 22 },
  developerHeadline: { marginTop: 12 },

  sectionLabel: {
    alignSelf: "flex-start",
    fontSize: 13,
    fontWeight: "800",
    color: colors.textSubtle,
    letterSpacing: 0.4,
    marginBottom: 8,
    marginTop: 6,
  },
  sectionRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
  },
  selectAll: { color: colors.primary, fontSize: 13, fontWeight: "700", marginBottom: 2 },

  planRow: { flexDirection: "row", width: "100%", gap: 10, marginBottom: 6 },
  planCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.border,
    padding: 14,
  },
  planCardActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  planCardName: { fontSize: 18, fontWeight: "800", color: colors.text },
  planCardNameActive: { color: colors.onPrimary },
  planCardSub: { fontSize: 12, color: colors.textSubtle, marginTop: 4, lineHeight: 17 },
  planCardSubActive: { color: colors.onPrimaryMuted },
  disabled: { opacity: 0.45 },
  noteText: { alignSelf: "flex-start", fontSize: 12, color: colors.textSubtle, marginBottom: 8 },

  toggleContainer: {
    flexDirection: "row",
    backgroundColor: colors.border,
    borderRadius: 14,
    padding: 4,
    marginBottom: 14,
    width: "100%",
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 11,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
  },
  toggleBtnActive: { backgroundColor: colors.primary },
  toggleText: { fontSize: 14, fontWeight: "600", color: colors.textMuted },
  toggleTextActive: { color: colors.onPrimary },

  personaRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.border,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginTop: 10,
  },
  personaRowActive: { borderColor: colors.primary, backgroundColor: colors.surfaceAlt },
  personaRowOwned: { backgroundColor: colors.primarySofter, borderColor: colors.borderStrong },
  personaEmoji: { fontSize: 26, marginRight: 12 },
  personaTextWrap: { flex: 1 },
  personaName: { fontSize: 16, fontWeight: "700", color: colors.text },
  personaPrice: { fontSize: 13, color: colors.textSubtle, marginTop: 2 },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkMark: { color: colors.onPrimary, fontSize: 15, fontWeight: "800" },

  footer: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "center",
    marginTop: 18,
    lineHeight: 18,
  },

  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  bottomInfo: { flex: 1 },
  bottomCount: { fontSize: 12, color: colors.textSubtle, fontWeight: "600" },
  bottomTotal: { fontSize: 22, fontWeight: "800", color: colors.text, marginTop: 2 },
  bottomError: { fontSize: 12, color: colors.danger, marginTop: 2 },
  bottomSpinner: { alignSelf: "flex-start", marginTop: 6 },
  subscribeBtn: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 22,
    alignItems: "center",
    minWidth: 130,
  },
  subscribeBtnDisabled: { backgroundColor: "#E0D0C0" },
  subscribeBtnText: { color: colors.onPrimary, fontSize: 16, fontWeight: "700", letterSpacing: 0.3 },

  activatingContainer: { flex: 1, justifyContent: "center", alignItems: "center", padding: 32 },
  activatingTitle: { fontSize: 20, fontWeight: "700", color: colors.text, marginTop: 24, textAlign: "center" },
  activatingSub: { fontSize: 14, color: colors.textMuted, marginTop: 8, textAlign: "center" },
  retryContainer: {
    marginTop: 32,
    alignItems: "center",
    backgroundColor: colors.dangerBg,
    borderRadius: 16,
    padding: 20,
    width: "100%",
  },
  retryText: { fontSize: 14, color: colors.danger, fontWeight: "600", marginBottom: 16, textAlign: "center" },
  retryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 32,
    paddingVertical: 12,
  },
  retryBtnText: { color: colors.onPrimary, fontSize: 15, fontWeight: "700" },
});