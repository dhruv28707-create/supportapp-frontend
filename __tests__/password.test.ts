import { failedPasswordRules } from '../SRC/utils/password';

test('weak passwords fail', () => {
  expect(failedPasswordRules('abc123').length).toBeGreaterThan(0);
  expect(failedPasswordRules('password')).toContain('One uppercase letter');
});

test('strong password passes', () => {
  expect(failedPasswordRules('Abcdef1!')).toEqual([]);
});