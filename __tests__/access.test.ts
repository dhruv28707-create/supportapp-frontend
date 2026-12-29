import { contactSupport, dialNumber } from '../SRC/services/support';
import { Linking, Platform } from 'react-native';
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
  const store = 'https://play.google.com/store/apps/details?id=com.safespace';
  const fetch = jest.spyOn(global, 'fetch');
  for (const android of [null, 'https://example.org/', store + '.other', store.replace('safespace', 'supportapp'),
    store + '&id=other', store + '#fragment', store]) {
    fetch.mockResolvedValueOnce({ ok: true, json: async () => ({
      latestVersionCode: 3, storeUrls: { android },
    }) } as Response);
    const result = await checkForUpdate();
    if (android === store) expect(result?.storeUrl).toBe(store);
    else expect(result).toBeNull();
  }
});

test('dialer accepts formatted phone numbers without dial controls', () => {
  expect(dialNumber('+1 (202) 555-0142')).toBe('+12025550142');
  for (const invalid of ['1234567,123', '*1234567#', 'tel:1234567', '1234567;89', {}, null]) {
    expect(dialNumber(invalid)).toBeNull();
  }
});

test('support config works without a store update and opens only a clean draft', async () => {
  const update = jest.fn();
  const response = (supportEmail: string) => ({ ok: true, json: async () => ({ supportEmail }) } as Response);
  jest.spyOn(global, 'fetch').mockResolvedValueOnce(response('care@example.org'))
    .mockResolvedValueOnce(response('care@example.org?cc=someone@example.org'));
  expect(await checkForUpdate(update)).toBeNull();
  await checkForUpdate(update);
  expect(update).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenCalledWith('care@example.org');
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await contactSupport('care@example.org');
  expect(open).toHaveBeenCalledWith('mailto:care@example.org?subject=SafeSpace%20support');
});
