/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import auth from '@react-native-firebase/auth';
import SplashScreen from '../SRC/screens/SplashScreen';
import EmailCodeScreen from '../SRC/screens/EmailCodeScreen';
import { Text, TextInput } from 'react-native';

jest.mock('../SRC/services/appUpdate', () => ({ checkForUpdate: async () => null }));

test('a restored session checks once during splash without flashing the sign-in card', async () => {
  jest.useFakeTimers();
  let resolveSession!: (response: Response) => void;
  const pending = new Promise<Response>(resolve => { resolveSession = resolve; });
  const network = jest.spyOn(global, 'fetch').mockReturnValueOnce(pending)
    .mockImplementation(() => new Promise<Response>(() => {}));
  (auth().onAuthStateChanged as jest.Mock).mockImplementationOnce(listener => {
    listener(auth().currentUser);
    return jest.fn();
  });
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  try {
    await ReactTestRenderer.act(async () => { renderer = ReactTestRenderer.create(<App />); });
    expect(renderer.root.findAllByType(SplashScreen)).toHaveLength(1);
    expect(network.mock.calls[0][0]).toContain('/api/auth/otp');
    await ReactTestRenderer.act(async () => { jest.advanceTimersByTime(1600); });
    expect(renderer.root.findAllByType(SplashScreen)).toHaveLength(0);
    const gate = renderer.root.findByType(EmailCodeScreen);
    expect(gate.findAllByType(Text)).toHaveLength(0);
    expect(gate.findAllByType(TextInput)).toHaveLength(0);
    expect(network).toHaveBeenCalledTimes(1);
    await ReactTestRenderer.act(async () => {
      resolveSession({ ok: true, json: async () => ({ verified: true }) } as Response);
    });
    expect(renderer.root.findAllByType(EmailCodeScreen)).toHaveLength(0);
    expect(network.mock.calls[1][0]).toContain('/api/user/age');
  } finally {
    await ReactTestRenderer.act(async () => { renderer?.unmount(); });
    network.mockRestore();
    jest.useRealTimers();
  }
});

test('starts checking the session during splash and exits the animation within 1.6s', async () => {
  jest.useFakeTimers();
  let renderer!: ReactTestRenderer.ReactTestRenderer;

  await ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(<App />);
  });

  expect(renderer.root.findAllByType(SplashScreen)).toHaveLength(1);
  expect(auth().onAuthStateChanged).toHaveBeenCalled();
  await ReactTestRenderer.act(async () => {
    jest.advanceTimersByTime(1600);
  });
  expect(renderer.root.findAllByType(SplashScreen)).toHaveLength(0);

  await ReactTestRenderer.act(() => {
    renderer.unmount();
  });
  jest.useRealTimers();
});
