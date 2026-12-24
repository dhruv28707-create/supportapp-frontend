import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { AccessibilityInfo, Animated } from 'react-native';
import { Skeleton, ThinkingOrb } from '../SRC/components/LoadingFeedback';

afterEach(() => jest.restoreAllMocks());

test('the orb identifies the companion and stops its loop on unmount', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  const loop = { start: jest.fn(), stop: jest.fn(), reset: jest.fn() };
  jest.spyOn(Animated, 'loop').mockReturnValue(loop);
  let tree!: Renderer.ReactTestRenderer;
  await act(async () => {
    tree = Renderer.create(<ThinkingOrb name="Brother" accent="#2E7D32" ink="#003300" />);
  });
  expect(tree.root.findAllByProps({ accessibilityLabel: 'Brother is thinking' }).length).toBeGreaterThan(0);
  expect(loop.start).toHaveBeenCalledTimes(1);
  loop.stop.mockClear();
  await act(async () => tree.unmount());
  expect(loop.stop).toHaveBeenCalled();
});

test('reduced motion keeps the orb and all skeletons static and labelled', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const loop = { start: jest.fn(), stop: jest.fn(), reset: jest.fn() };
  jest.spyOn(Animated, 'loop').mockReturnValue(loop);
  let tree!: Renderer.ReactTestRenderer;
  await act(async () => {
    tree = Renderer.create(<>
      <ThinkingOrb name="Mentor" accent="#A08F20" ink="#362F00" />
      <Skeleton screen="chat" />
      <Skeleton screen="companions" />
      <Skeleton screen="pricing" />
      <Skeleton screen="history" />
    </>);
  });
  for (const label of ['Mentor is thinking', 'Loading messages', 'Loading companions', 'Loading prices', 'Loading conversations']) {
    expect(tree.root.findAllByProps({ accessibilityLabel: label }).length).toBeGreaterThan(0);
  }
  expect(loop.start).not.toHaveBeenCalled();
  await act(async () => tree.unmount());
});
