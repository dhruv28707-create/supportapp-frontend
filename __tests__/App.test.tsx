/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import auth from '@react-native-firebase/auth';
import SplashScreen from '../SRC/screens/SplashScreen';

jest.mock('../SRC/services/appUpdate', () => ({ checkForUpdate: async () => null }));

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
