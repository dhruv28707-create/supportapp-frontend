import { createContext, useContext } from 'react';
import { Alert, Linking } from 'react-native';
import { SUPPORT_EMAIL } from '../constants';

export const SupportContext = createContext(SUPPORT_EMAIL);
export const useSupportEmail = () => useContext(SupportContext);

export function isSupportEmail(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value);
}

// A fresh draft keeps the OTP, user's address and conversation out of the message.
export async function contactSupport(address: string) {
  if (!isSupportEmail(address)) return;
  try {
    await Linking.openURL('mailto:' + address + '?subject=SafeSpace%20support');
  } catch {
    Alert.alert('Contact SafeSpace', 'Email ' + address + ' from your mail app. Never share your password or verification code.');
  }
}
