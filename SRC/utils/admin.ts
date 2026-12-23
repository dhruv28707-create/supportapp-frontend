import auth from '@react-native-firebase/auth';

/** Only decides whether to show the button; the backend enforces access. */
export async function isAdminUser(): Promise<boolean> {
  const result = await auth().currentUser?.getIdTokenResult();
  return (
    result?.claims.email === 'piyush28707@gmail.com' &&
    result.signInProvider === 'google.com'
  );
}
