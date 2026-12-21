import React, { useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { colors, radius, spacing, typography } from '../theme';

type Props = { value: Date | null; onChange: (date: Date) => void };

export function formatDateOfBirth(date: Date): string {
  return [date.getDate(), date.getMonth() + 1, date.getFullYear()]
    .map((part, index) => (index < 2 ? String(part).padStart(2, '0') : String(part)))
    .join('/');
}

export default function DateOfBirthPicker({ value, onChange }: Props) {
  const [showPicker, setShowPicker] = useState(false);
  const pickerValue = value ?? new Date(1990, 0, 1);
  const today = new Date();

  return (
    <View>
      <TouchableOpacity style={styles.field} onPress={() => setShowPicker(true)} activeOpacity={0.75}>
        <Text style={[styles.value, !value && styles.placeholder]}>{value ? formatDateOfBirth(value) : 'Select your date of birth'}</Text>
        <Text style={styles.calendar}>▣</Text>
      </TouchableOpacity>
      {showPicker && (
        <DateTimePicker
          value={pickerValue}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'calendar'}
          maximumDate={today}
          minimumDate={new Date(1900, 0, 1)}
          onChange={(_event, selectedDate) => {
            if (Platform.OS !== 'ios') setShowPicker(false);
            if (selectedDate) onChange(selectedDate);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.borderStrong, borderRadius: radius.md, borderWidth: 1.5, flexDirection: 'row', justifyContent: 'space-between', minHeight: 54, paddingHorizontal: spacing.lg },
  value: { color: colors.text, fontSize: typography.body },
  placeholder: { color: colors.textFaint },
  calendar: { color: colors.primary, fontSize: 20 },
});
