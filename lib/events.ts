import { DateTime } from "luxon";
import { db } from "@/lib/mongo";
import { calendarFor, listEvents, CALENDAR_ID } from "@/lib/gcal";
import { findConflicts, suggestSlots, type Busy, type Slot } from "@/lib/conflict";

export type EventInput = {
  title: string;
  start: string; // ISO with offset, e.g. 2026-12-05T15:00:00+05:30
  end: string;
  timeZone?: string; // default Asia/Kolkata
  description?: string;
};

export type Result =
  | { ok: true; event: Busy }
  | { ok: false; conflicts: Busy[]; suggestions: Slot[] };

const DEFAULT_TZ = "Asia/Kolkata";

async function dayEvents(email: string, start: string, tz: string) {
  const d = DateTime.fromISO(start, { zone: tz });
  return listEvents(email, d.startOf("day").toISO()!, d.endOf("day").toISO()!);
}

async function reject(
  email: string,
  action: string,
  req: Slot,
  tz: string,
  events: Busy[],
  conflicts: Busy[],
  ignoreId?: string
): Promise<Result> {
  const suggestions = suggestSlots(req, events, tz, 3, ignoreId);
  const d = await db();
  await d.collection("conflicts").insertOne({
    at: new Date(),
    by: email,
    action,
    requested: req,
    conflictsWith: conflicts.map((c) => ({ id: c.id, owner: c.owner, start: c.start, end: c.end })),
    suggestions,
  });
  return { ok: false, conflicts, suggestions };
}

async function saveMeta(id: string, email: string, extra: object = {}) {
  const d = await db();
  await d.collection("events").updateOne(
    { eventId: id },
    { $set: { eventId: id, updatedBy: email, updatedAt: new Date(), ...extra }, $setOnInsert: { creator: email, createdAt: new Date() } },
    { upsert: true }
  );
}

export async function createEvent(email: string, input: EventInput): Promise<Result> {
  const tz = input.timeZone ?? DEFAULT_TZ;
  const events = await dayEvents(email, input.start, tz);
  const conflicts = findConflicts(input, events);
  if (conflicts.length) return reject(email, "create", input, tz, events, conflicts);

  const cal = await calendarFor(email);
  const res = await cal.events.insert({
    calendarId: CALENDAR_ID,
    requestBody: {
      summary: input.title,
      description: input.description,
      start: { dateTime: input.start, timeZone: tz },
      end: { dateTime: input.end, timeZone: tz },
      extendedProperties: { private: { owner: email } },
    },
  });
  const id = res.data.id!;
  await saveMeta(id, email, { title: input.title, start: input.start, end: input.end });
  return { ok: true, event: { id, title: input.title, owner: email, start: input.start, end: input.end } };
}

export async function updateEvent(
  email: string,
  id: string,
  patch: Partial<EventInput>
): Promise<Result> {
  const cal = await calendarFor(email);
  const cur = (await cal.events.get({ calendarId: CALENDAR_ID, eventId: id })).data;
  const tz = patch.timeZone ?? cur.start?.timeZone ?? DEFAULT_TZ;
  const next = {
    title: patch.title ?? cur.summary ?? "(no title)",
    start: patch.start ?? cur.start!.dateTime!,
    end: patch.end ?? cur.end!.dateTime!,
    description: patch.description ?? cur.description ?? undefined,
  };

  const events = await dayEvents(email, next.start, tz);
  const conflicts = findConflicts(next, events, id);
  if (conflicts.length) return reject(email, "update", next, tz, events, conflicts, id);

  await cal.events.patch({
    calendarId: CALENDAR_ID,
    eventId: id,
    requestBody: {
      summary: next.title,
      description: next.description,
      start: { dateTime: next.start, timeZone: tz },
      end: { dateTime: next.end, timeZone: tz },
    },
  });
  await saveMeta(id, email, { title: next.title, start: next.start, end: next.end });
  const owner = cur.extendedProperties?.private?.owner ?? cur.creator?.email ?? email;
  return { ok: true, event: { id, title: next.title, owner, start: next.start, end: next.end } };
}

export async function deleteEvent(email: string, id: string) {
  const cal = await calendarFor(email);
  await cal.events.delete({ calendarId: CALENDAR_ID, eventId: id });
  const d = await db();
  await d.collection("events").updateOne(
    { eventId: id },
    { $set: { deletedBy: email, deletedAt: new Date() } }
  );
}