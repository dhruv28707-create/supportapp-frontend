import React, { useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { apiFetch } from '../api/client';
import { colors } from '../theme';

export default function AdminNotifyScreen() {
  const navigation = useNavigation();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const disabled = sending || !title.trim() || !body.trim();

  const send = async () => {
    setSending(true);
    try {
      const res = await apiFetch('/api/admin/notify', {
        method: 'POST',
        body: JSON.stringify({ title, body }),
      });
      if (res.status === 429) throw new Error('Broadcast limit reached. Please wait a minute.');
      if (!res.ok) throw new Error('Could not send the notification. Please try again.');
      setTitle('');
      setBody('');
      Alert.alert('Sent', 'Your notification is on its way to all users.');
    } catch (error: any) {
      Alert.alert('Not sent', error?.message ?? 'Please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <TouchableOpacity onPress={() => navigation.goBack()} accessibilityRole="button">
        <Text style={styles.back}>‹ Back</Text>
      </TouchableOpacity>
      <TextInput style={styles.input} placeholder="Title" placeholderTextColor="#888"
        value={title} onChangeText={setTitle} maxLength={100} />
      <TextInput style={[styles.input, styles.message]} placeholder="Message" placeholderTextColor="#888"
        value={body} onChangeText={setBody} maxLength={500} multiline />
      <TouchableOpacity style={[styles.button, disabled && styles.disabled]} onPress={send}
        disabled={disabled} accessibilityRole="button">
        <Text style={styles.buttonText}>{sending ? 'Sending…' : 'Send notification'}</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 20, gap: 12, backgroundColor: '#fff' },
  back: { fontSize: 16, color: colors.primary },
  input: { borderWidth: 1, borderColor: '#ccc', borderRadius: 10, padding: 12, color: '#111' },
  message: { minHeight: 120, textAlignVertical: 'top' },
  button: { backgroundColor: colors.primary, borderRadius: 10, padding: 14, alignItems: 'center' },
  disabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontWeight: '700' },
});
