import { contactSupport, useSupportEmail } from "../services/support";
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import auth, { FirebaseAuthTypes } from '@react-native-firebase/auth';
import { apiFetch } from '../api/client';
import { clearPendingProfile, finishSignIn } from '../services/finishSignIn';
import { colors } from '../theme';
import { clearGoogleSession } from '../utils/authGate';

type Action = 'start' | 'resend' | 'verify';
type Props = { user: FirebaseAuthTypes.User; onComplete: () => void; hidden?: boolean };

export default function EmailCodeScreen({ user, onComplete, hidden }: Props) {
  const supportEmail = useSupportEmail();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(true);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState('');
  const [wait, setWait] = useState(0);
  const live = useRef(true);
  const running = useRef(false);

  async function submit(action: Action) {
    if (running.current || auth().currentUser?.uid !== user.uid) return;
    running.current = true;
    setBusy(true);
    setMessage('');
    try {
      const response = await apiFetch('/api/auth/otp', {
        method: 'POST', body: JSON.stringify({ action, code: action === 'verify' ? code : undefined }),
      });
      const data = await response.json();
      if (!live.current || auth().currentUser?.uid !== user.uid) return;
      if (!response.ok) {
        if (response.status === 429) {
          setWait(Number.isInteger(data.retryAfterSeconds) ? data.retryAfterSeconds : 60);
        }
        setMessage(data.error || 'Could not verify your email. Please try again.');
        return;
      }
      if (data.verified === true) {
        await finishSignIn(user.uid);
        if (live.current && auth().currentUser?.uid === user.uid) onComplete();
      } else {
        setSent(true);
        setCode('');
        setWait(60);
      }
    } catch {
      if (live.current) setMessage('Could not finish sign-in. Check your connection and try again.');
    } finally {
      running.current = false;
      if (live.current) setBusy(false);
    }
  }

  useEffect(() => {
    live.current = true;
    void submit('start');
    return () => { live.current = false; };
    // The navigator mounts a fresh gate for each login.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  // Keep the same request alive across the end of the splash animation.
  if (hidden) return null;
  if (busy && !sent) {
    return (
      <View style={[styles.page, styles.center]}>
        <ActivityIndicator accessibilityLabel="Loading SafeSpace" size="large" color={colors.primary} />
      </View>
    );
  }
  const disabled = busy || (sent ? code.length !== 6 : wait > 0);
  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.center} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.title}>{sent ? 'Check your email' : 'Couldn’t finish signing in'}</Text>
          {sent && <>
            <Text style={styles.text}>Enter the 6 letters and numbers sent to {user.email}. The code expires in 10 minutes. Check spam too.</Text>
            <TextInput accessibilityLabel="Email verification code" style={styles.input}
              autoCapitalize="characters" autoCorrect={false} autoComplete="one-time-code"
              value={code} onChangeText={v => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              editable={!busy} placeholder="A2B3C4" placeholderTextColor={colors.textMuted}
              onSubmitEditing={() => !disabled && submit('verify')} />
          </>}
          {!!message && <Text accessibilityRole="alert" style={styles.error}>{message}</Text>}
          {busy ? <ActivityIndicator color={colors.primary} /> :
            <Pressable accessibilityRole="button" disabled={disabled} style={[styles.button, disabled && styles.dim]}
              onPress={() => submit(sent ? 'verify' : 'start')}>
              <Text style={styles.label}>{sent ? 'Verify and continue' : wait ? 'Try again in ' + wait + 's' : 'Try again'}</Text>
            </Pressable>}
          {sent && <Pressable accessibilityRole="button" disabled={busy || wait > 0} onPress={() => submit('resend')}>
            <Text style={styles.link}>{wait ? 'Resend in ' + wait + 's' : 'Send another code'}</Text>
          </Pressable>}
          {(sent || !!message) && <Pressable accessibilityRole="link" onPress={() => contactSupport(supportEmail)}>
            <Text style={styles.link}>Contact support</Text>
            <Text style={styles.note}>Never share your password or verification code.</Text>
          </Pressable>}
          <Pressable accessibilityRole="button" onPress={async () => {
            clearPendingProfile();
            try { await auth().signOut(); await clearGoogleSession(); }
            catch { setMessage('Could not sign out. Try again.'); }
          }}><Text style={styles.link}>Sign out</Text></Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  center: { flexGrow: 1, justifyContent: 'center', padding: 22 },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 22, gap: 18 },
  title: { fontSize: 24, fontWeight: '700', color: colors.text },
  text: { color: colors.text, fontSize: 16, lineHeight: 24 },
  error: { color: colors.dangerDark, fontSize: 15 },
  input: { borderColor: colors.borderStrong, borderWidth: 1, padding: 14, borderRadius: 12,
    color: colors.text, fontSize: 24, letterSpacing: 5, textAlign: 'center' },
  button: { backgroundColor: colors.primaryDark, borderRadius: 12, padding: 15 },
  dim: { opacity: 0.5 },
  label: { textAlign: 'center', color: colors.onPrimary, fontWeight: '700', fontSize: 16 },
  note: { textAlign: 'center', color: colors.text, fontSize: 13 },
  link: { color: colors.primaryDarker, fontWeight: '600', padding: 5, textAlign: 'center' },
});
