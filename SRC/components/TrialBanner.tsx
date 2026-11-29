import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useToken } from '../context/TokenContext';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { TRIAL_DAYS } from '../constants';
import { colors } from '../theme';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days left until `trialEndsAt` (epoch ms or ISO string); 0 when unknown/past. */
export function trialDaysLeft(trialEndsAt: number | string | null): number {
  if (trialEndsAt === null || trialEndsAt === undefined || trialEndsAt === '') return 0;
  const ms = typeof trialEndsAt === 'number' ? trialEndsAt : new Date(trialEndsAt).getTime();
  if (isNaN(ms)) return 0;
  return Math.max(0, Math.ceil((ms - Date.now()) / DAY_MS));
}

/**
 * The 7-day Premium trial starts automatically when the account is created,
 * so there is no "start trial" button any more. This banner only reports the
 * server's trial state: days left while it runs, and a nudge to choose
 * personalities once it has ended.
 */
export default function TrialBanner({ compact = false }: { compact?: boolean }) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { plan, isTrial, trialEndsAt, trialDaysRemaining, trialUsed, isDeveloper, loading } = useToken();

  // Developer accounts already have everything; nothing to show while the
  // first plan read is still in flight.
  if (isDeveloper || loading) return null;

  if (isTrial) {
    // The server's day count is authoritative; fall back to the end date.
    const left = trialDaysRemaining ?? trialDaysLeft(trialEndsAt);
    return (
      <View style={[styles.banner, compact && styles.bannerCompact]}>
        <Text style={styles.bannerTitle}>Premium trial · {TRIAL_DAYS} days free</Text>
        <Text style={styles.bannerSub}>
          {left} day{left === 1 ? '' : 's'} left — every personality is unlocked.
        </Text>
      </View>
    );
  }

  if (trialUsed && plan === 'free') {
    return (
      <View style={[styles.ended, compact && styles.bannerCompact]}>
        <Text style={styles.endedTitle}>Your free trial has ended</Text>
        <Text style={styles.endedSub}>Choose the personalities you want to keep talking to.</Text>
        <TouchableOpacity
          style={styles.endedBtn}
          onPress={() => navigation.navigate('Paywall')}
          activeOpacity={0.85}
        >
          <Text style={styles.endedBtnText}>Choose personalities</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.primaryDarker,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    width: '100%',
  },
  bannerCompact: { padding: 10, marginBottom: 8 },
  bannerTitle: { color: colors.onPrimary, fontSize: 14, fontWeight: '700' },
  bannerSub: { color: colors.onPrimaryMuted, fontSize: 12, marginTop: 2 },
  ended: {
    backgroundColor: colors.onPrimary,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.primary,
    padding: 12,
    marginBottom: 12,
    width: '100%',
  },
  endedTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  endedSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  endedBtn: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    marginTop: 10,
  },
  endedBtnText: { color: colors.onPrimary, fontSize: 13, fontWeight: '700' },
});