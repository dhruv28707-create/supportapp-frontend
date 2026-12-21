import { isTransientNetworkError } from '../SRC/utils/network';

test('recognizes transient network failures for retry', () => {
  expect(isTransientNetworkError(new Error('Network request failed'))).toBe(true);
  expect(isTransientNetworkError({ name: 'AbortError' })).toBe(true);
  expect(isTransientNetworkError(new Error('Invalid AI response'))).toBe(false);
});
