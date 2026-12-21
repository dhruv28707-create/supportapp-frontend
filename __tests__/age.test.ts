import { assessDateOfBirth, UnderageError } from '../SRC/utils/age';

test('allows someone who turns 18 today', () => {
  expect(assessDateOfBirth('15/12/2008', new Date('2026-12-15T00:00:00Z'))).toMatchObject({ age: 18 });
});

test('rejects someone who turns 18 tomorrow', () => {
  expect(() => assessDateOfBirth('16/12/2008', new Date('2026-12-15T00:00:00Z'))).toThrow(UnderageError);
});
