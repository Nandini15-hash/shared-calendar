"use client";
import { useCallback, useEffect, useState } from "react";
import { DateTime } from "luxon";

const TZ = "Asia/Kolkata";
const HOUR_START = 8;
const HOUR_END = 20;
const HOUR_PX = 48;
const FMT = "yyyy-LL-dd'T'HH:mm";
const ZONES = ["Asia/Kolkata", "UTC", "Europe/London", "America/New_York"];
const COLORS = ["#2563eb", "#db2777", "#16a34a", "#d97706", "#7c3aed", "#0891b2"];

type Ev = { id: string; title: string; owner: string; start: string; end: string };
type Slot = { start: string; end: string };
type Clash = { conflicts: Ev[]; suggestions: Slot[] };
type Form = { id?: string; title: string; start: string; end: string; tz: string; description: string };

const colorFor = (o: string) => {
  let h = 0;
  for (const c of o) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
};
const at = (iso: string) => DateTime.fromISO(iso, { zone: TZ });
const nice = (s: Slot) => `${at(s.start).toFormat("ccc d LLL, h:mm a")} – ${at(s.end).toFormat("h:mm a")} IST`;

export default function Home() {
  const [me, setMe] = useState<string | null | undefined>(undefined);
  const [week, setWeek] = useState<DateTime | null>(null);
  const [events, setEvents] = useState<Ev[]>([]);
  const [err, setErr] = useState("");
  const [modal, setModal] = useState<Form | null>(null);
  const [clash, setClash] = useState<Clash | null>(null);
  const [formErr, setFormErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [updated, setUpdated] = useState("");

  useEffect(() => {
    setWeek(DateTime.now().setZone(TZ).startOf("week"));
  }, []);

  const load = useCallback(async () => {
    if (!week) return;
    const from = week.toISO()!;
    const to = week.plus({ days: 7 }).toISO()!;
    try {
      const r = await fetch(`/api/events?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
      if (r.status === 401) { setMe(null); return; }
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Could not load events"); return; }
      setErr("");
      setEvents(j.events);
      setUpdated(DateTime.now().setZone(TZ).toFormat("h:mm:ss a"));
    } catch {
      setErr("Network error");
    }
  }, [week]);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((s) => setMe(s?.user?.email ?? null))
      .catch(() => setMe(null));
  }, []);

  useEffect(() => {
    if (!me || !week) return;
    load();
    const i = setInterval(load, 10000); // auto-refresh so AI / Google edits show up
    return () => clearInterval(i);
  }, [me, week, load]);

  const openNew = (s: DateTime) => {
    setClash(null); setFormErr("");
    setModal({ title: "", start: s.toFormat(FMT), end: s.plus({ hours: 1 }).toFormat(FMT), tz: TZ, description: "" });
  };
  const openEdit = (e: Ev) => {
    setClash(null); setFormErr("");
    setModal({ id: e.id, title: e.title, start: at(e.start).toFormat(FMT), end: at(e.end).toFormat(FMT), tz: TZ, description: "" });
  };

  async function submit(startIso?: string, endIso?: string) {
    if (!modal) return;
    const start = startIso ?? DateTime.fromISO(modal.start, { zone: modal.tz }).toISO()!;
    const end = endIso ?? DateTime.fromISO(modal.end, { zone: modal.tz }).toISO()!;
    if (!modal.title.trim()) { setFormErr("Title is required"); return; }
    if (DateTime.fromISO(end) <= DateTime.fromISO(start)) { setFormErr("End must be after start"); return; }
    setBusy(true); setFormErr("");
    try {
      const r = await fetch(modal.id ? `/api/events/${modal.id}` : "/api/events", {
        method: modal.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: modal.title.trim(), start, end, timeZone: modal.tz,
          description: modal.description || undefined,
        }),
      });
      const j = await r.json();
      if (r.status === 409 && j.ok === false) { setClash(j); return; }
      if (!r.ok) { setFormErr(j.error ?? "Something went wrong"); return; }
      setModal(null); setClash(null);
      load();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!modal?.id) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/events/${modal.id}`, { method: "DELETE" });
      if (!r.ok) { setFormErr("Could not delete"); return; }
      setModal(null);
      load();
    } finally {
      setBusy(false);
    }
  }

  if (me === undefined) return <main className="p-8 text-gray-500">Loading…</main>;

  if (me === null)
    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white rounded-xl shadow p-8 text-center space-y-4">
          <h1 className="text-2xl font-semibold">Team Shared Calendar</h1>
          <p className="text-gray-600">Sign in with your Google account to view and book.</p>
          <a href="/api/auth/signin" className="inline-block bg-blue-600 text-white px-5 py-2 rounded-lg">
            Sign in with Google
          </a>
        </div>
      </main>
    );

  if (!week) return <main className="p-8 text-gray-500">Loading…</main>;

  const days = Array.from({ length: 7 }, (_, i) => week.plus({ days: i }));
  const hours = Array.from({ length: HOUR_END - HOUR_START }, (_, i) => HOUR_START + i);
  const owners = Array.from(new Set(events.map((e) => e.owner))).sort();
  const colorOf = (o: string) => COLORS[owners.indexOf(o) % COLORS.length]; 
  const gridH = (HOUR_END - HOUR_START) * HOUR_PX;
  const today = DateTime.now().setZone(TZ);

  return (
    <main className="p-4 max-w-6xl mx-auto space-y-3 text-gray-900">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold mr-auto">Team Shared Calendar</h1>
        <span className="text-sm text-gray-500">{me}</span>
        <a href="/api/auth/signout" className="text-sm underline text-gray-600">Sign out</a>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <button className="border rounded px-3 py-1" onClick={() => setWeek(week.minus({ weeks: 1 }))}>‹ Prev</button>
        <button className="border rounded px-3 py-1" onClick={() => setWeek(DateTime.now().setZone(TZ).startOf("week"))}>Today</button>
        <button className="border rounded px-3 py-1" onClick={() => setWeek(week.plus({ weeks: 1 }))}>Next ›</button>
        <span className="font-medium ml-2">{week.toFormat("d LLL")} – {week.plus({ days: 6 }).toFormat("d LLL yyyy")} (IST)</span>
        <button className="border rounded px-3 py-1 ml-auto" onClick={load}>↻ Refresh</button>
        <button className="bg-blue-600 text-white rounded px-3 py-1" onClick={() => openNew(DateTime.now().setZone(TZ).plus({ hours: 1 }).startOf("hour"))}>
          + New event
        </button>
      </div>

      <div className="flex flex-wrap gap-3 text-sm items-center">
        {owners.map((o) => (
          <span key={o} className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full inline-block" style={{ background: colorOf(o) }} />
            {o.split("@")[0]}
          </span>
        ))}
        <span className="ml-auto text-gray-400">Auto-refreshes every 10s{updated && ` · updated ${updated}`}</span>
      </div>
      {err && <div className="bg-red-50 text-red-700 rounded p-2 text-sm">{err}</div>}

      <div className="overflow-x-auto border rounded-lg bg-white">
        <div className="min-w-[760px]">
          <div className="grid" style={{ gridTemplateColumns: "56px repeat(7, 1fr)" }}>
            <div />
            {days.map((d) => (
              <div key={d.toISODate()} className={`text-center py-2 text-sm border-l ${d.hasSame(today, "day") ? "bg-blue-50 font-semibold" : ""}`}>
                {d.toFormat("ccc d")}
              </div>
            ))}
          </div>
          <div className="grid" style={{ gridTemplateColumns: "56px repeat(7, 1fr)" }}>
            <div>
              {hours.map((h) => (
                <div key={h} style={{ height: HOUR_PX }} className="text-xs text-gray-400 text-right pr-2 relative -top-2">
                  {DateTime.fromObject({ hour: h }).toFormat("h a")}
                </div>
              ))}
            </div>
            {days.map((day) => (
              <div
                key={day.toISODate()}
                className="relative border-l cursor-pointer"
                style={{ height: gridH, backgroundImage: `repeating-linear-gradient(to bottom, #e5e7eb 0, #e5e7eb 1px, transparent 1px, transparent ${HOUR_PX}px)` }}
                onClick={(e) => {
                  const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
                  const mins = Math.floor((y / HOUR_PX) * 2) * 30 + HOUR_START * 60;
                  openNew(day.startOf("day").plus({ minutes: mins }));
                }}
              >
                {events
                  .filter((e) => at(e.start).hasSame(day, "day"))
                  .map((e) => {
                    const s = at(e.start), en = at(e.end);
                    const startMin = Math.max(s.hour * 60 + s.minute, HOUR_START * 60);
                    const endMin = Math.min(en.hour * 60 + en.minute || 24 * 60, HOUR_END * 60);
                    if (endMin <= startMin) return null;
                    return (
                      <div
                        key={e.id}
                        onClick={(ev) => { ev.stopPropagation(); openEdit(e); }}
                        className="absolute left-1 right-1 rounded px-1 text-xs text-white overflow-hidden shadow"
                        style={{
                          top: ((startMin - HOUR_START * 60) / 60) * HOUR_PX,
                          height: Math.max(((endMin - startMin) / 60) * HOUR_PX - 2, 18),
                          background: colorOf(e.owner),
                        }}
                        title={`${e.title} — ${e.owner}`}
                      >
                        <div className="font-medium truncate">{e.title}</div>
                        <div className="truncate opacity-90">{s.toFormat("h:mm")}–{en.toFormat("h:mm a")} · {e.owner.split("@")[0]}</div>
                      </div>
                    );
                  })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {modal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50" onClick={() => setModal(null)}>
          <div className="bg-white rounded-xl p-5 w-full max-w-md space-y-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold">{modal.id ? "Edit event" : "New event"}</h2>

            {clash && (
              <div className="bg-amber-50 border border-amber-300 rounded p-3 text-sm space-y-2">
                <div className="font-semibold text-amber-800">That time is already booked</div>
                {clash.conflicts.map((c) => (
                  <div key={c.id}>
                    <b>{c.owner}</b> has “{c.title}”: {nice(c)}
                  </div>
                ))}
                <div className="font-medium">Free slots the same day (click to book):</div>
                <div className="flex flex-wrap gap-2">
                  {clash.suggestions.map((s) => (
                    <button key={s.start} disabled={busy} className="border border-amber-400 rounded px-2 py-1 bg-white hover:bg-amber-100" onClick={() => submit(s.start, s.end)}>
                      {nice(s)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <label className="block text-sm">Title
              <input className="w-full border rounded px-2 py-1 mt-1" value={modal.title} onChange={(e) => setModal({ ...modal, title: e.target.value })} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-sm">Start
                <input type="datetime-local" className="w-full border rounded px-2 py-1 mt-1" value={modal.start} onChange={(e) => { setClash(null); setModal({ ...modal, start: e.target.value }); }} />
              </label>
              <label className="block text-sm">End
                <input type="datetime-local" className="w-full border rounded px-2 py-1 mt-1" value={modal.end} onChange={(e) => { setClash(null); setModal({ ...modal, end: e.target.value }); }} />
              </label>
            </div>
            <label className="block text-sm">Time zone
              <select className="w-full border rounded px-2 py-1 mt-1" value={modal.tz} onChange={(e) => setModal({ ...modal, tz: e.target.value })}>
                {ZONES.map((z) => <option key={z}>{z}</option>)}
              </select>
            </label>
            <label className="block text-sm">Description
              <textarea className="w-full border rounded px-2 py-1 mt-1" rows={2} value={modal.description} onChange={(e) => setModal({ ...modal, description: e.target.value })} />
            </label>
            {formErr && <div className="text-red-600 text-sm">{formErr}</div>}

            <div className="flex gap-2 pt-1">
              {modal.id && <button disabled={busy} className="text-red-600 border border-red-300 rounded px-3 py-1" onClick={remove}>Delete</button>}
              <button className="ml-auto border rounded px-3 py-1" onClick={() => setModal(null)}>Cancel</button>
              <button disabled={busy} className="bg-blue-600 text-white rounded px-3 py-1" onClick={() => submit()}>
                {busy ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}