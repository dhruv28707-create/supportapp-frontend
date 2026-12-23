import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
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

  // Firebase already posts background messages to the default Android channel.
  return messaging().onMessage(async ({ notification, messageId }) => {
    if (notification) NativeModules.SafeSpaceNotifications.show(
      notification.title ?? 'SafeSpace', notification.body ?? '', messageId ?? String(Date.now()),
    );
  });
}
