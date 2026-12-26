import { googleProfileName, isValidEmail, normalizeEmail, validProfileName } from '../SRC/utils/auth';

test('login, reset and registration accept a single mailbox including aliases', () => {
  expect(isValidEmail(normalizeEmail(" O'Connor+test@Example.org "))).toBe(true);
  for (const value of ['<b>user</b>@example.org', 'a..b@example.org', 'a@-bad.example',
    'a@b.org\n', 'a,b@c.org', 'x'.repeat(65) + '@example.org', 'a@example.org;other@example.org']) {
    expect(isValidEmail(normalizeEmail(value))).toBe(false);
  }
});

test('names accept local scripts, spaces and punctuation but exclude markup and control characters', () => {
  for (const value of ['આશા', 'अनुष्का', 'Mary Ann', 'Jean-Luc', 'D’Souza', "O'Connor", 'J.']) {
    expect(validProfileName(value)).toBe(true);
  }
  for (const value of ['A;B', '<b>name</b>', 'A\nB', 'A'.repeat(81), '...', 'name=1']) {
    expect(validProfileName(value)).toBe(false);
  }
  expect(googleProfileName('<b>name</b>')).toEqual({ firstName: 'Friend', lastName: '' });
  expect(googleProfileName('Asha')).toEqual({ firstName: 'Asha', lastName: '' });
});
