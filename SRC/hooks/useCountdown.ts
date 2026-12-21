import { useEffect, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

type TargetTime = number | string | null | undefined;

function secondsUntil(target: TargetTime): number {
  if (target === null || target === undefined || target === '') return 0;
  let targetMs: number;
  if (typeof target === 'number') {
    targetMs = target;
  } else {
    const num = Number(target);
    if (!isNaN(num)) {
      targetMs = num;
    } else {
      targetMs = new Date(target).getTime();
    }
  }
  if (isNaN(targetMs)) return 0;
  const diff = targetMs - Date.now();
  return Math.max(0, Math.floor(diff / 1000));
}

export function useCountdown(target: TargetTime): number {
  const [seconds, setSeconds] = useState(() => secondsUntil(target));

  useEffect(() => {
    setSeconds(secondsUntil(target));
    if (!target) return;
    const id = setInterval(() => setSeconds(secondsUntil(target)), 1000);
    return () => clearInterval(id);
  }, [target]);

  return seconds;
}

/** Formats a seconds value as HH:MM:SS. */
export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

/** Formats a seconds value as a short human string like "2h 14m" or "45s". */
export function formatRefreshIn(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe <= 0) return 'now';
  if (safe < 60) return `${safe}s`;
  const m = Math.floor(safe / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function useOnlineStatus(cacheMs = 10_000): boolean {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    // Connectivity is a device fact, not a backend health-check result. A
    // slow cold start must never make a connected person look offline.
    const unsubscribe = NetInfo.addEventListener((state) => {
      setOnline(state.isConnected !== false && state.isInternetReachable !== false);
    });
    return unsubscribe;
  }, [cacheMs]);

  return online;
}
