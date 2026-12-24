import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';
import { recordAdultAge } from './ageEligibilityApi';

type Profile = { firstName: string; lastName: string; gender: string; emergencyContact: string | null };
let pending: { uid: string; dateOfBirth?: string; profile?: Profile } | undefined;

// Keep form data in memory only. Never retain the password or the email code.
export function deferProfile(uid: string, dateOfBirth?: string, profile?: Profile) {
  pending = { uid, dateOfBirth, profile };
}

export function clearPendingProfile() {
  pending = undefined;
}

export async function finishSignIn(uid: string) {
  const user = auth().currentUser;
  const draft = pending;
  if (!draft || draft.uid !== uid || user?.uid !== uid) return;
  const ref = firestore().collection('users').doc(uid);
  if (!(await ref.get({ source: 'server' })).exists()) {
    const [firstName, ...rest] = (user.displayName || '').split(' ');
    await ref.set({
      ...(draft.profile || { firstName, lastName: rest.join(' '), gender: '', emergencyContact: null }),
      email: user.email || '', tier: 'free',
      createdAt: firestore.FieldValue.serverTimestamp(),
      agreedToTermsAt: firestore.FieldValue.serverTimestamp(),
    });
  }
  if (draft.dateOfBirth) await recordAdultAge(draft.dateOfBirth);
  if (draft === pending) clearPendingProfile();
}
