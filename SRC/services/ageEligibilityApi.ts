import { apiFetch } from '../api/client';

export async function recordAdultAge(dateOfBirth: string): Promise<void> {
  const response = await apiFetch('/api/user/age', { method: 'POST', body: JSON.stringify({ dateOfBirth }) });
  if (response.ok) return;
  let body: { error?: string; code?: string } = {};
  try { body = await response.json(); } catch {}
  throw Object.assign(new Error(body.error || 'Could not confirm your age. Please try again.'), { code: body.code });
}

export async function hasRecordedAdultAge(): Promise<boolean> {
  const response = await apiFetch('/api/user/age');
  if (!response.ok) throw new Error('Could not check age eligibility.');
  return (await response.json())?.eligible === true;
}
