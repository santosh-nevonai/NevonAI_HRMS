'use client';

import { useState } from 'react';
import { api, ApiError } from '@/lib/api-client';
import { currentPosition } from '@/lib/geo';
import { useHrms } from '@/providers/hrms-provider';
import type { AttendanceEntry } from '@/types/me';

/** Web clock-in/out against /api/me/attendance. Shares a location fix when the browser allows it. */
export function useClock(clockedIn: boolean, onChange: () => void) {
  const { toast } = useHrms();
  const [busy, setBusy] = useState(false);

  async function clock() {
    setBusy(true);
    try {
      if (clockedIn) {
        await api('/api/me/attendance/clock-out', { method: 'POST' });
        toast('Clock-out recorded.');
      } else {
        const geo = await currentPosition();
        const entry = await api<AttendanceEntry & { placeLabel: string }>('/api/me/attendance/clock-in', { body: geo ?? {} });
        toast(`Clock-in recorded · ${entry.placeLabel}.`);
      }
      onChange();
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'Could not reach the server. Try again.');
      onChange();
    } finally {
      setBusy(false);
    }
  }

  return { clock, busy };
}

/** Where the session was recorded, for display. */
export function placeText(entry: AttendanceEntry | null | undefined) {
  if (!entry) return null;
  if (entry.insideGeofence === null) return 'Location not shared';
  return entry.insideGeofence ? `${entry.place ?? 'Office'} · inside geofence` : `Outside geofence${entry.distanceM ? ` (${(entry.distanceM / 1000).toFixed(1)} km away)` : ''}`;
}
