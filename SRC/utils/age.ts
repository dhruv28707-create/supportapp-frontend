export type AdultAgeCheck = { dateOfBirth: string; age: number };

export class DateOfBirthError extends Error {}
export class UnderageError extends Error {}

/** Converts DD/MM/YYYY to an ISO calendar date and calculates completed years. */
export function assessDateOfBirth(input: string, today = new Date()): AdultAgeCheck {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(input.trim());
  if (!match) throw new DateOfBirthError('Enter your date of birth as DD/MM/YYYY.');
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const birth = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || birth.getUTCFullYear() !== year || birth.getUTCMonth() !== month - 1 || birth.getUTCDate() !== day) {
    throw new DateOfBirthError('Enter a valid date of birth.');
  }
  let age = today.getUTCFullYear() - year;
  if (today.getUTCMonth() < month - 1 || (today.getUTCMonth() === month - 1 && today.getUTCDate() < day)) age -= 1;
  if (age < 0 || age > 130) throw new DateOfBirthError('Enter a valid date of birth.');
  if (age < 18) throw new UnderageError();
  return { dateOfBirth: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`, age };
}

export const UNDERAGE_MESSAGE =
  'SafeSpace is available only to adults aged 18 or older. Under the Digital Personal Data Protection Act, 2023, processing a child\'s personal data requires verifiable parent or guardian consent. To avoid collecting or managing that consent, we do not provide accounts to users under 18.';
