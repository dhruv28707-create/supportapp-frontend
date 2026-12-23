import messaging, { AuthorizationStatus } from '@react-native-firebase/messaging';
import { registerDeviceToken } from './notificationApi';

export async function registerForPushNotifications(): Promise<void> {
  const status = await messaging().requestPermission();
  if (status !== AuthorizationStatus.AUTHORIZED && status !== AuthorizationStatus.PROVISIONAL) return;
  const token = await messaging().getToken();
  if (token) await registerDeviceToken(token);
}
