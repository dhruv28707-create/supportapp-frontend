import React, { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import auth from '@react-native-firebase/auth';
import { colors, radius, spacing, typography } from '../theme';
import { assessDateOfBirth, DateOfBirthError, UnderageError, UNDERAGE_MESSAGE } from '../utils/age';
import { recordAdultAge } from '../services/ageEligibilityApi';
import DateOfBirthPicker, { formatDateOfBirth } from '../components/DateOfBirthPicker';

export default function AgeEligibilityScreen({ onVerified }: { onVerified: () => void }) {
  const [dateOfBirth, setDateOfBirth] = useState<Date | null>(null);
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    try {
      if (!dateOfBirth) throw new DateOfBirthError('Select your date of birth.');
      const { dateOfBirth: isoDate } = assessDateOfBirth(formatDateOfBirth(dateOfBirth));
      setLoading(true);
      await recordAdultAge(isoDate);
      onVerified();
    } catch (error: any) {
      if (error instanceof UnderageError || error?.code === 'underage') {
        Alert.alert('SafeSpace is for adults', UNDERAGE_MESSAGE, [{ text: 'OK', onPress: () => void auth().signOut() }]);
      } else {
        Alert.alert(error instanceof DateOfBirthError ? 'Date of birth' : 'Could not confirm age', error?.message || 'Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.card}>
        <Text style={styles.title}>Confirm your age</Text>
        <Text style={styles.copy}>SafeSpace is available only to people aged 18 or older.</Text>
        <Text style={styles.label}>Date of birth</Text>
        <DateOfBirthPicker value={dateOfBirth} onChange={setDateOfBirth} />
        <TouchableOpacity style={styles.button} onPress={submit} disabled={loading}>
          <Text style={styles.buttonText}>{loading ? 'Checking...' : 'Continue'}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, justifyContent: 'center', backgroundColor: colors.background, padding: spacing.xxl },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.xxl },
  title: { fontSize: typography.heading, fontWeight: '800', color: colors.text },
  copy: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22, marginTop: spacing.sm, marginBottom: spacing.xxl },
  label: { color: colors.primaryDarker, fontSize: typography.label, fontWeight: '700', marginBottom: spacing.sm },
  button: { alignItems: 'center', backgroundColor: colors.primary, borderRadius: radius.md, marginTop: spacing.xl, padding: spacing.lg },
  buttonText: { color: colors.onPrimary, fontSize: typography.body, fontWeight: '700' },
});
