import { google } from "googleapis";
import { db } from "@/lib/mongo";
import type { Busy } from "@/lib/conflict";

export const CALENDAR_ID = process.env.CALENDAR_ID!;

// Calendar client that acts as one signed-in user.
export async function calendarFor(email: string) {
  const d = await db();
  const user = await d.collection("users").findOne({ email });
  if (!user?.refreshToken) {
    throw new Error(`${email} must sign in on the website once first`);
  }
  const oauth = new google.auth.OAuth2(
    process.env.AUTH_GOOGLE_ID,
    process.env.AUTH_GOOGLE_SECRET
  );
  oauth.setCredentials({ refresh_token: user.refreshToken });
  return google.calendar({ version: "v3", auth: oauth });
}

// All events in a time range, with the owner we stored on each one.
export async function listEvents(
  email: string,
  timeMin: string,
  timeMax: string
): Promise<Busy[]> {
  const cal = await calendarFor(email);
  const res = await cal.events.list({
    calendarId: CALENDAR_ID,
    timeMin,
    timeMax,
    singleEvents: true,
    orderBy: "startTime",
    maxResults: 250,
  });
  return (res.data.items ?? [])
    .filter((e) => e.status !== "cancelled" && e.start?.dateTime && e.end?.dateTime)
    .map((e) => ({
      id: e.id!,
      title: e.summary ?? "(no title)",
      owner:
        e.extendedProperties?.private?.owner ??
        e.creator?.email ??
        "unknown",
      start: e.start!.dateTime!,
      end: e.end!.dateTime!,
    }));
}