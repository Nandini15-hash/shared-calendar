import { DateTime } from "luxon";

export type Slot = { start: string; end: string };
export type Busy = Slot & { id: string; title: string; owner: string };

export const WORK_START = 9; // 9 AM local
export const WORK_END = 18; // 6 PM local
const STEP_MIN = 30;

const t = (iso: string) => DateTime.fromISO(iso).toMillis();

// Back-to-back (end == start) is NOT a conflict.
export function overlaps(a: Slot, b: Slot): boolean {
  return t(a.start) < t(b.end) && t(b.start) < t(a.end);
}

export function findConflicts(req: Slot, events: Busy[], ignoreId?: string): Busy[] {
  return events.filter((e) => e.id !== ignoreId && overlaps(req, e));
}

export function suggestSlots(
  req: Slot,
  events: Busy[],
  tz = "Asia/Kolkata",
  count = 3,
  ignoreId?: string
): Slot[] {
  const reqStart = DateTime.fromISO(req.start, { zone: tz });
  const durMin = (t(req.end) - t(req.start)) / 60000;
  const dayStart = reqStart.startOf("day").set({ hour: WORK_START });
  const dayEnd = reqStart.startOf("day").set({ hour: WORK_END });

  const free: Slot[] = [];
  for (let c = dayStart; c.plus({ minutes: durMin }) <= dayEnd; c = c.plus({ minutes: STEP_MIN })) {
    const slot = { start: c.toISO()!, end: c.plus({ minutes: durMin }).toISO()! };
    if (findConflicts(slot, events, ignoreId).length === 0) free.push(slot);
  }

  // nearest to the requested time first
  free.sort(
    (a, b) =>
      Math.abs(t(a.start) - t(req.start)) - Math.abs(t(b.start) - t(req.start))
  );
  return free.slice(0, count);
}