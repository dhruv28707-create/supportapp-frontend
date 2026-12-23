import { apiFetch } from '../api/client';

export async function registerDeviceToken(token: string): Promise<void> {
  const response = await apiFetch('/api/notifications/device', { method: 'POST', body: JSON.stringify({ token }) });
  if (!response.ok) throw new Error('Could not register this device for notifications.');
}

export async function sendDeveloperNotification(title: string, body: string): Promise<number> {
  const response = await apiFetch('/api/developer/notifications', { method: 'POST', body: JSON.stringify({ title, body }) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Could not send notification.');
  return typeof data.delivered === 'number' ? data.delivered : 0;
}
