import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { TextInput } from 'react-native';
import auth from '@react-native-firebase/auth';
import EmailCodeScreen from '../SRC/screens/EmailCodeScreen';
import { apiFetch } from '../SRC/api/client';

afterEach(() => jest.restoreAllMocks());

test('requires email approval before entering the app and retries a wrong code', async () => {
  const reply = (verified: boolean, ok = true) =>
    ({ ok, status: ok ? 200 : 400, json: async () => ({ verified }) } as Response);
  const network = jest.spyOn(global, 'fetch')
    .mockResolvedValueOnce(reply(false))
    .mockResolvedValueOnce(reply(false, false))
    .mockResolvedValueOnce(reply(true))
    .mockResolvedValueOnce(reply(true));
  const done = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  await act(async () => {
    tree = Renderer.create(<EmailCodeScreen user={auth().currentUser!} onComplete={done} />);
  });
  expect(done).not.toHaveBeenCalled();
  expect(tree.root.findAllByProps({ accessibilityRole: 'link' }).length).toBeGreaterThan(0);
  const input = () => tree.root.findByType(TextInput);
  await act(async () => { input().props.onChangeText('a1 b2 c3'); });
  expect(input().props.value).toBe('A1B2C3');
  await act(async () => { await input().props.onSubmitEditing(); });
  expect(done).not.toHaveBeenCalled();
  await act(async () => { await input().props.onSubmitEditing(); });
  expect(done).toHaveBeenCalledTimes(1);
  expect(network.mock.calls[0][1]?.headers).toMatchObject({ 'x-firebase-appcheck': 'limited-app-check' });
  await apiFetch('/api/user/age');
  expect(network.mock.calls[3][1]?.headers).toMatchObject({ 'x-firebase-appcheck': 'test-app-check' });
  await act(async () => { tree.unmount(); });
}, 20000);
