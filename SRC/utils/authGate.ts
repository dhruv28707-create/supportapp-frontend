import { GoogleSignin } from "@react-native-google-signin/google-signin";

/**
 * Auth gate: while held, the app treats the user as signed out (navigator stays
 * on the login stack and the plan hook makes no backend calls) even if Firebase
 * already has a session. LoginScreen holds it during a Google sign-in so it can
 * decide whether the account really exists BEFORE the app (and the backend's
 * automatic free-trial grant) sees a signed-in user.
 */
let heldCount = 0;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {}
  });
}

export function holdAuthGate(): void {
  heldCount += 1;
  notify();
}

export function releaseAuthGate(): void {
  heldCount = Math.max(0, heldCount - 1);
  notify();
}

export function isAuthGateHeld(): boolean {
  return heldCount > 0;
}

export function subscribeAuthGate(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Drops the device's cached Google session (bounded so it can never hang). */
export async function clearGoogleSession(): Promise<void> {
  const withinMs = <T,>(p: Promise<T>, ms: number) =>
    Promise.race([
      p,
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms)),
    ]);
  try {
    await withinMs(GoogleSignin.revokeAccess(), 3000);
  } catch {}
  try {
    await withinMs(GoogleSignin.signOut(), 3000);
  } catch {}
}