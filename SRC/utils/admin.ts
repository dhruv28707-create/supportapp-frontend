import auth from '@react-native-firebase/auth';

/** Only decides whether to show the button; the backend enforces access. */
export async function isAdminUser(): Promise<boolean> {
  const result = await auth().currentUser?.getIdTokenResult();
  return (
    typeof result?.claims.email === 'string' &&
    result.claims.email.toLowerCase() === 'piyush28707@gmail.com' &&
    result.claims.email_verified === true &&
    result.signInProvider === 'google.com'
  );
}
