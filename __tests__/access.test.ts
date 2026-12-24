import { Platform } from 'react-native';
import auth from '@react-native-firebase/auth';
import { isAdminUser } from '../SRC/utils/admin';
import { apiFetch } from '../SRC/api/client';
import { checkForUpdate } from '../SRC/services/appUpdate';

jest.mock('react-native-device-info', () => ({ getBuildNumber: () => '1' }));

afterEach(() => jest.restoreAllMocks());

test('admin controls require a verified Google account', async () => {
  const claims = { email: 'piyush28707@gmail.com', email_verified: true };
  const token = jest.fn()
    .mockResolvedValueOnce({ claims, signInProvider: 'google.com' })
    .mockResolvedValueOnce({ claims, signInProvider: 'password' })
    .mockResolvedValueOnce({ claims: { ...claims, email_verified: false }, signInProvider: 'google.com' });
  Object.assign(auth().currentUser!, { getIdTokenResult: token });
  expect(await isAdminUser()).toBe(true);
  expect(await isAdminUser()).toBe(false);
  expect(await isAdminUser()).toBe(false);
});

test('authenticated calls only accept backend API paths', async () => {
  await expect(apiFetch('https://example.org/')).rejects.toThrow('Invalid backend path');
});

test('Android updates must point to the SafeSpace Play Store listing', async () => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
  const store = 'https://play.google.com/store/apps/details?id=com.supportapp';
  const fetch = jest.spyOn(global, 'fetch');
  for (const android of ['https://example.org/', store + '.other', store]) {
    fetch.mockResolvedValueOnce({ ok: true, json: async () => ({
      latestVersionCode: 3, storeUrls: { android },
    }) } as Response);
    const result = await checkForUpdate();
    if (android === store) expect(result?.storeUrl).toBe(store);
    else expect(result).toBeNull();
  }
});
