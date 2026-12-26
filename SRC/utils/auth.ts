export function normalizeEmail(email: string): string {
  return email.replace(/^ +| +$/g, '').toLowerCase();
}

export function isValidEmail(email: string): boolean {
  if (email.length > 320 || /[\s\p{Cc}\p{Cf}]/u.test(email)) return false;
  const [local, domain, extra] = email.split('@');
  if (!local || !domain || extra !== undefined || local.length > 64 || domain.length > 253) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..') ||
      /[<>(),;:"\\[\]]/.test(local)) return false;
  const labels = domain.split('.');
  return labels.length >= 2 && labels.every(label =>
    label.length > 0 && label.length <= 63 && !label.startsWith('-') &&
    !label.endsWith('-') && /^[\p{L}\p{M}\p{N}-]+$/u.test(label));
}

export function validProfileName(name: string): boolean {
  return name.length > 0 && name.length <= 80 &&
    /^[\p{L}\p{M} .’'\u200c\u200d-]+$/u.test(name) && /\p{L}/u.test(name);
}

export function googleProfileName(displayName: string | null) {
  const name = (displayName || '').trim();
  const [firstName, ...rest] = name.split(' ');
  const lastName = rest.join(' ').trim();
  return {
    firstName: validProfileName(firstName) ? firstName : 'Friend',
    lastName: validProfileName(lastName) ? lastName : '',
  };
}

export function extractGoogleIdToken(userInfo: any): string | null {
  return (
    userInfo?.data?.idToken ??
    userInfo?.idToken ??
    null
  );
}

const FRIENDLY_AUTH_ERRORS: Record<string, string> = {
  'auth/invalid-email': 'That email address looks invalid. Please check it and try again.',
  'auth/user-not-found': 'No account found with this email. Try creating one instead.',
  'auth/wrong-password': 'Incorrect password. Please try again.',
  'auth/invalid-credential': 'Incorrect email or password. Please try again.',
  'auth/email-already-in-use': 'An account with this email already exists. Try signing in.',
  'auth/weak-password': 'Password is too weak. Use 8+ characters with upper, lower, number and symbol.',
  'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
};

export function friendlyAuthError(error: any, fallback: string): string {
  if (!error) return fallback;
  const code = typeof error?.code === 'string' ? error.code : '';
  if (code && FRIENDLY_AUTH_ERRORS[code]) return FRIENDLY_AUTH_ERRORS[code];
  const msg = typeof error?.message === 'string' ? error.message : '';
  // react-native-google-signin config failures (wrong webClientId, SHA-1 not
  // registered, stale google-services.json) surface as DEVELOPER_ERROR /
  // code 10. This is never a wrong-password case — tell the user plainly.
  if (code === 'DEVELOPER_ERROR' || /DEVELOPER_ERROR/i.test(msg) || code === '10') {
    return 'Google sign-in is misconfigured on this build (DEVELOPER_ERROR). Please update the app and try again. If it persists, contact support.';
  }
  if (/auth\//.test(msg)) return fallback;
  return msg || fallback;
}
