import { z } from "zod";
import { DateTime } from "luxon";
import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { createEvent, updateEvent, deleteEvent } from "@/lib/events";
import { listEvents } from "@/lib/gcal";

const TZ = "Asia/Kolkata";
const fmt = (iso: string) =>
  DateTime.fromISO(iso, { zone: TZ }).toFormat("ccc d LLL, h:mm a");
const say = (t: string) => ({ content: [{ type: "text" as const, text: t }] });

// API_KEYS="key1:a@gmail.com,key2:b@gmail.com"
function emailForKey(key?: string | null): string | null {
  if (!key) return null;
  for (const pair of (process.env.API_KEYS ?? "").split(",")) {
    const i = pair.indexOf(":");
    if (i > 0 && pair.slice(0, i).trim() === key) return pair.slice(i + 1).trim();
  }
  return null;
}

async function findByTitle(email: string, title: string, date: string) {
  const d = DateTime.fromISO(date, { zone: TZ });
  const evs = await listEvents(email, d.startOf("day").toISO()!, d.endOf("day").toISO()!);
  return evs.filter((e) => e.title.toLowerCase().includes(title.toLowerCase()));
}

function conflictText(r: { conflicts: any[]; suggestions: any[] }) {
  const who = r.conflicts
    .map((c) => `${c.owner} has "${c.title}" from ${fmt(c.start)} to ${fmt(c.end)} IST`)
    .join("; ");
  const alts = r.suggestions
    .map((s) => `- ${fmt(s.start)} to ${fmt(s.end)} IST (start=${s.start}, end=${s.end})`)
    .join("\n");
  return `CONFLICT: ${who}. Nothing was booked. Free alternatives the same day:\n${alts}\nAsk the user which one they want, then book it.`;
}

const handler = createMcpHandler(
  (server) => {
    server.tool(
      "get_current_time",
      "Current date and time in IST. Call this first to resolve 'today' or 'tomorrow'.",
      {},
      async () => say(DateTime.now().setZone(TZ).toISO()!)
    );

    server.tool(
      "list_events",
      "List shared-calendar events on one day (YYYY-MM-DD, IST).",
      { date: z.string() },
      async ({ date }, extra) => {
        const email = extra.authInfo?.extra?.email as string;
        const d = DateTime.fromISO(date, { zone: TZ });
        const evs = await listEvents(email, d.startOf("day").toISO()!, d.endOf("day").toISO()!);
        if (!evs.length) return say("No events that day.");
        return say(evs.map((e) => `${fmt(e.start)}-${fmt(e.end)}: ${e.title} (${e.owner})`).join("\n"));
      }
    );

    server.tool(
      "add_event",
      "Add an event. start/end are ISO 8601 with the +05:30 offset, e.g. 2026-12-05T15:00:00+05:30.",
      { title: z.string(), start: z.string(), end: z.string(), description: z.string().optional() },
      async (args, extra) => {
        const email = extra.authInfo?.extra?.email as string;
        const r = await createEvent(email, args);
        if (!r.ok) return say(conflictText(r));
        return say(`Booked "${r.event.title}" ${fmt(r.event.start)} to ${fmt(r.event.end)} IST.`);
      }
    );

    server.tool(
      "edit_event",
      "Move or rename an event. Find it by part of its title and its date (YYYY-MM-DD). If only new_start is given, the duration is kept.",
      {
        title_contains: z.string(),
        date: z.string(),
        new_start: z.string().optional(),
        new_end: z.string().optional(),
        new_title: z.string().optional(),
      },
      async (a, extra) => {
        const email = extra.authInfo?.extra?.email as string;
        const found = await findByTitle(email, a.title_contains, a.date);
        if (found.length === 0) return say("No matching event that day.");
        if (found.length > 1)
          return say("Several match, ask which one:\n" + found.map((e) => `- ${e.title} ${fmt(e.start)} (${e.owner})`).join("\n"));
        const ev = found[0];
        let end = a.new_end;
        if (a.new_start && !end) {
          const mins = DateTime.fromISO(ev.end).diff(DateTime.fromISO(ev.start), "minutes").minutes;
          end = DateTime.fromISO(a.new_start).plus({ minutes: mins }).toISO()!;
        }
        const r = await updateEvent(email, ev.id, {
          title: a.new_title,
          start: a.new_start,
          end,
        });
        if (!r.ok) return say(conflictText(r));
        return say(`Updated "${r.event.title}" to ${fmt(r.event.start)} - ${fmt(r.event.end)} IST.`);
      }
    );

    server.tool(
      "remove_event",
      "Delete an event, found by part of its title and its date (YYYY-MM-DD).",
      { title_contains: z.string(), date: z.string() },
      async (a, extra) => {
        const email = extra.authInfo?.extra?.email as string;
        const found = await findByTitle(email, a.title_contains, a.date);
        if (found.length === 0) return say("No matching event that day.");
        if (found.length > 1)
          return say("Several match, ask which one:\n" + found.map((e) => `- ${e.title} ${fmt(e.start)} (${e.owner})`).join("\n"));
        await deleteEvent(email, found[0].id);
        return say(`Removed "${found[0].title}" (${fmt(found[0].start)}).`);
      }
    );
  },
  {},
  {basePath: "/api", maxDuration: 60, verboseLogs: true}
);

// Key may come as "Authorization: Bearer KEY" or as ?key=KEY in the URL
// (claude.ai connectors can't send custom headers).
const authed = withMcpAuth(
  handler,
  async (req, bearer) => {
    const key = bearer ?? new URL(req.url).searchParams.get("key");
    const email = emailForKey(key);
    if (!email) return undefined;
    return { token: key!, clientId: email, scopes: [], extra: { email } };
  },
  { required: true }
);

export { authed as GET, authed as POST, authed as DELETE };