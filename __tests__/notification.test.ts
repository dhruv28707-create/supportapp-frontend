import { Alert, NativeModules, Platform } from 'react-native';
import messaging from '@react-native-firebase/messaging';
import { setupNotifications } from '../SRC/utils/notification';

test('foreground broadcasts use the Android notification tray without a dialog', async () => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
  const show = jest.fn();
  NativeModules.SafeSpaceNotifications = { show };
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const client = messaging();
  jest.mocked(messaging).mockReturnValue(client);
  const unsubscribe = setupNotifications();
  const receive = jest.mocked(client.onMessage).mock.calls[0][0];
  await receive({ fcmOptions: {}, messageId: '123', notification: { title: 'Testing', body: 'Hello 👋' } });
  await receive({ fcmOptions: {}, data: { silent: 'true' } });
  expect(show).toHaveBeenCalledTimes(1);
  expect(show).toHaveBeenCalledWith('Testing', 'Hello 👋', '123');
  expect(alert).not.toHaveBeenCalled();
  unsubscribe();
});
