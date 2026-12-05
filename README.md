# Team Shared Calendar

Multi-user shared Google Calendar with timezone-aware conflict detection, alternative-slot suggestions, a Next.js web UI, and an MCP server so Claude can add, move, and cancel events by voice or text.

- **Live app:** https://shared-calendar-sand-five.vercel.app
- **MCP endpoint:** https://shared-calendar-sand-five.vercel.app/api/mcp
- **Stack:** Next.js (App Router) on Vercel, MongoDB Atlas, Google Calendar API, `mcp-handler` (Streamable HTTP MCP), Auth.js (Google sign-in)

## How it works

```
Browser (Google sign-in) ─┐
                          ├─> Next.js API routes ─> conflict engine ─> Google Calendar (shared calendar)
Claude (MCP + SKILL.md) ──┘          │
                                     └─> MongoDB Atlas (users, event metadata, conflict log)
```

- `lib/conflict.ts` – overlap check (back-to-back is not a conflict) and slot suggestions (9 AM – 6 PM IST, 30-min steps, nearest first).
- `lib/events.ts` – create / update / delete. Checks conflicts first, writes to Google Calendar, stores creator and timestamps in MongoDB, and logs every rejected booking.
- `lib/gcal.ts` – Google Calendar client acting as the calling user (refresh token kept in MongoDB, never in the browser).
- `app/api/events` – `GET/POST /api/events`, `PATCH/DELETE /api/events/{id}`. A conflict returns **409** with the owner of the clashing slot and 3 alternatives.
- `app/api/[transport]/route.ts` – MCP server with tools `get_current_time`, `list_events`, `add_event`, `edit_event`, `remove_event`.
- `.agents/skills/shared-calendar/SKILL.md` – workflow guide for the AI.
- `app/page.tsx` – week calendar UI with user colors, manual add/edit/delete, conflict banner with one-click slots, 10-second auto-refresh and a Refresh button. There is no chatbot in the UI.

## Local setup

1. `npm install`
2. Create a Google Cloud project, enable the **Google Calendar API**, and create an OAuth **Web** client. Redirect URIs:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://<your-vercel-domain>/api/auth/callback/google`
3. Add both Google accounts as **Test users**, with scopes `calendar.events` and `calendar.readonly`.
4. In Google Calendar, create a shared calendar and share it with the second account (**Make changes to events**).
5. Create a MongoDB Atlas free cluster and a database user.
6. Create `.env.local` (never commit it):

```
AUTH_GOOGLE_ID=...
AUTH_GOOGLE_SECRET=...
AUTH_SECRET=...            # npx auth secret (make sure the name is AUTH_SECRET)
MONGODB_URI=...
CALENDAR_ID=...@group.calendar.google.com
API_KEYS=randomkeyA:userA@gmail.com,randomkeyB:userB@gmail.com
```

7. `npm run dev`, open http://localhost:3000, and sign in once with **each** Google account (this stores their refresh tokens).
8. Tests: `npx vitest run`

## Deploy

Import the repo in Vercel, add the same environment variables plus `AUTH_TRUST_HOST=true`, and deploy.

## Connect Claude (MCP)

1. In claude.ai go to **Settings → Connectors → Add custom connector**.
2. URL: `https://<your-vercel-domain>/api/mcp?key=<that user's API key>`
3. Enable the connector in a chat, then speak or type, e.g.:
   - "Schedule a 1-hour design sync tomorrow at 3 PM IST."
   - "Move my design sync to 4:30 PM."
   - "Cancel the design sync tomorrow."

Each API key maps to one Google account, so User A and User B each use their own key. Keys are read from the `API_KEYS` environment variable and are never committed. The key goes in the URL because claude.ai custom connectors cannot send custom headers; `Authorization: Bearer <key>` is also accepted.

## Reviewer demo access

No passwords are shared. The OAuth app is in Testing mode, so only listed test users can sign in. Ask the author to add your Google account as a test user, or watch the demo video, which shows both accounts.

## Conflict rules

- Overlap = `startA < endB && startB < endA`, compared as absolute instants (so IST and UTC inputs are comparable).
- 14:00–15:00 and 15:00–16:00 do **not** conflict.
- On a conflict nothing is booked; the API returns who holds the slot, the exact range, and 3 free alternatives the same day inside 9 AM – 6 PM IST.