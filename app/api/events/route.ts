import { NextResponse } from "next/server";
import { whoIs } from "@/lib/who";
import { listEvents } from "@/lib/gcal";
import { createEvent } from "@/lib/events";


export async function GET(req: Request) {
  const email = await whoIs(req);
  if (!email) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const u = new URL(req.url);
  const now = new Date();
  const from = u.searchParams.get("from") ?? new Date(now.getTime() - 7 * 864e5).toISOString();
  const to = u.searchParams.get("to") ?? new Date(now.getTime() + 30 * 864e5).toISOString();
  try {
    return NextResponse.json({ events: await listEvents(email, from, to) });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const email = await whoIs(req);
  if (!email) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await req.json();
  try {
    const r = await createEvent(email, body);
    return NextResponse.json(r, { status: r.ok ? 201 : 409 });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}