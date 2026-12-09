import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useToken } from "../context/TokenContext";
import { useCountdown } from "../hooks/useCountdown";
import {
  RefundOptions,
  RefundableOrder,
  TrialApiError,
  fetchRefundOptions,
  requestRefund,
} from "../services/safeSpaceApi";
import { colors } from "../theme";

/** 17500 paise -> "175", 17550 paise -> "175.50". */
function formatRupees(paise: number): string {
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

function formatLeft(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${safe}s`;
}

const LABELS: Record<string, string> = {
  full: "Full refund",
  half: "Half refund",
  quarter: "Quarter refund",
};

function orderTitle(order: RefundableOrder): string {
  if (order.personas.length > 0) return order.personas.join(", ");
  return order.plan ? `${order.plan.charAt(0).toUpperCase()}${order.plan.slice(1)} plan` : "Your purchase";
}

const REFUND_ERRORS: Record<string, string> = {
  window_closed: "The 24-hour refund window for this purchase has closed.",
  already_refunded: "This purchase has already been refunded.",
  refund_in_progress: "This refund is already being processed.",
  order_not_found: "We couldn't find that purchase.",
  payment_reference_missing: "This purchase can't be refunded automatically. Please contact support.",
};

interface RowProps {
  order: RefundableOrder;
  busy: boolean;
  disabled: boolean;
  onRefund: (order: RefundableOrder) => void;
  onExpired: () => void;
}

function RefundRow({ order, busy, disabled, onRefund, onExpired }: RowProps) {
  const windowLeft = useCountdown(order.windowEndsAt);
  const tierLeft = useCountdown(order.tierEndsAt);
  const closed = windowLeft <= 0;
  const lastTier = order.windowEndsAt === order.tierEndsAt;
  const levelEnded = !lastTier && tierLeft <= 0;

  // The window closed, or the refund dropped to the next level, while the card
  // was on screen: re-read it from the server so the amount shown is right
  // (and the row, then the whole card, disappears once nothing is refundable).
  useEffect(() => {
    if (closed || levelEnded) onExpired();
  }, [closed, levelEnded, onExpired]);

  if (closed) return null;

  const timing = lastTier
    ? `Refund option closes in ${formatLeft(windowLeft)}`
    : `This refund level ends in ${formatLeft(tierLeft)}, then it gets smaller`;

  return (
    <View style={styles.row}>
      <Text style={styles.rowTitle}>{orderTitle(order)}</Text>
      <Text style={styles.rowMeta}>You paid ₹{formatRupees(order.paidAmountPaise)}</Text>
      <Text style={styles.rowAmount}>
        {LABELS[order.refundLabel] ?? "Refund"} now: ₹{formatRupees(order.refundAmountPaise)}
      </Text>
      <Text style={styles.rowMeta}>{timing}</Text>
      {order.fullRefundLimitReached && (
        <Text style={styles.rowMeta}>You've used all your full refunds, so this one is half.</Text>
      )}
      <TouchableOpacity
        style={[styles.btn, (busy || disabled) && styles.btnDisabled]}
        onPress={() => onRefund(order)}
        disabled={busy || disabled}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={`Refund ${orderTitle(order)}`}
      >
        {busy ? (
          <ActivityIndicator size="small" color={colors.danger} />
        ) : (
          <Text style={styles.btnText}>Refund ₹{formatRupees(order.refundAmountPaise)}</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

/**
 * Refund button for purchases made in the last 24 hours. It renders nothing
 * unless the server says the user has a purchase that can still be refunded,
 * so it is invisible to users who never bought anything and disappears 24
 * hours after each purchase. Amounts and deadlines come from the server.
 */
export default function RefundCard() {
  const { isDeveloper, refreshPlan } = useToken();
  const [options, setOptions] = useState<RefundOptions | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    try {
      const data = await fetchRefundOptions();
      if (mounted.current) setOptions(data);
    } catch {
      // No refund UI is better than a wrong one; the next focus retries.
      if (mounted.current) setOptions(null);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      mounted.current = true;
      if (!isDeveloper) load();
      return () => {
        mounted.current = false;
      };
    }, [isDeveloper, load]),
  );

  const doRefund = useCallback(
    async (order: RefundableOrder) => {
      setBusyOrderId(order.orderId);
      try {
        const result = await requestRefund(order.orderId);
        Alert.alert(
          "Refund started",
          `₹${formatRupees(result.refundedAmountPaise)} is on its way back to your original payment method (usually 5–7 working days). ` +
            `${orderTitle(order)} is now locked.`,
        );
      } catch (e: any) {
        const code = e instanceof TrialApiError ? e.code : undefined;
        Alert.alert(
          "Couldn't refund",
          (code && REFUND_ERRORS[code]) || e?.message || "Something went wrong. Please try again in a moment.",
        );
      } finally {
        if (mounted.current) setBusyOrderId(null);
        // Locks and the list both come from the server, whatever happened.
        refreshPlan().catch(() => {});
        load();
      }
    },
    [load, refreshPlan],
  );

  const confirmRefund = useCallback(
    (order: RefundableOrder) => {
      const title = orderTitle(order);
      Alert.alert(
        `Refund ${title}?`,
        `You'll get ₹${formatRupees(order.refundAmountPaise)} back (${order.refundPercent}% of the ₹${formatRupees(order.paidAmountPaise)} you paid). ` +
          `${title} will be locked right away. This can't be undone.`,
        [
          { text: "Keep it", style: "cancel" },
          { text: "Yes, refund", style: "destructive", onPress: () => doRefund(order) },
        ],
      );
    },
    [doRefund],
  );

  if (isDeveloper || !options || !options.canRefund || options.orders.length === 0) return null;

  const { policy } = options;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Refund a purchase</Text>
      <Text style={styles.sub}>
        Within 1 hour: full refund · within 12 hours: half · within 24 hours: quarter. After 24 hours there are no
        refunds.
      </Text>

      {options.orders.map((order) => (
        <RefundRow
          key={order.orderId}
          order={order}
          busy={busyOrderId === order.orderId}
          disabled={busyOrderId !== null}
          onRefund={confirmRefund}
          onExpired={load}
        />
      ))}

      <Text style={styles.foot}>
        Any refund, big or small, locks the personalities in that purchase right away. Each account gets at most{" "}
        {policy.maxFullRefunds} full refunds ({options.fullRefundsRemaining} left).
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 20,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    padding: 18,
  },
  title: { fontSize: 16, fontWeight: "700", color: colors.text },
  sub: { fontSize: 12, color: colors.textSubtle, marginTop: 6, lineHeight: 18 },
  row: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowTitle: { fontSize: 15, fontWeight: "700", color: colors.text },
  rowMeta: { fontSize: 12, color: colors.textSubtle, marginTop: 4 },
  rowAmount: { fontSize: 14, fontWeight: "700", color: colors.primaryDark, marginTop: 6 },
  btn: {
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.dangerBorder,
    backgroundColor: colors.dangerBg,
    paddingVertical: 12,
    alignItems: "center",
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: colors.dangerDark, fontSize: 14, fontWeight: "700" },
  foot: { fontSize: 11, color: colors.textMuted, marginTop: 14, lineHeight: 16 },
});