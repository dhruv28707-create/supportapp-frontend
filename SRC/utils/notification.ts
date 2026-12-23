import { Alert, PermissionsAndroid, Platform } from 'react-native';
import messaging from '@react-native-firebase/messaging';

// Must match ALL_USERS_TOPIC in the backend.
const TOPIC = 'all_users';

/** Asks permission, joins the broadcast topic and shows messages while the app is open. */
export function setupNotifications(): () => void {
  if (Platform.OS !== 'android') return () => {};
  (async () => {
    if (Number(Platform.Version) >= 33) {
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    }
    await messaging().subscribeToTopic(TOPIC);
  })().catch(() => {}); // Notifications must never break app start.

  return messaging().onMessage(async ({ notification }) => {
    if (notification) Alert.alert(notification.title ?? 'SafeSpace', notification.body);
  });
}
