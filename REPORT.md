# AI Code Evaluation & Testing Report

## 1. AI assistants used and how I prompted them

- **Claude (claude.ai chat)** for architecture, code generation, and debugging. I pasted the assessment, then worked through one small step at a time. For each error I pasted the exact terminal or browser output and asked for the cause and a fix.
- **Claude as the end-user agent**: the finished MCP server and `SKILL.md` are used from claude.ai to add, edit, and remove events.

Prompting approach: give the full requirements first, build in small verifiable steps (backend, then tests, then MCP, then UI), and test each step before moving on.

## 2. Bugs and edge cases found in AI-generated code or setup, and fixes

| # | Problem | Cause | Fix |
|---|---|---|---|
| 1 | Sign-in returned `MissingSecret` | `npx auth secret` wrote `BETTER_AUTH_SECRET`, but Auth.js reads `AUTH_SECRET` | Renamed the variable |
| 2 | MongoDB `querySrv ECONNREFUSED` | Local DNS blocked SRV lookups | Switched system DNS to 8.8.8.8 and used a direct (non-SRV) connection string |
| 3 | Google sign-in blocked (403 access_denied) | Account was not a test user on the OAuth consent screen | Added both accounts as test users |
| 4 | `pkceCodeVerifier could not be parsed` | Several sign-in tabs overwrote each other's cookie | Signed in once from a fresh incognito window |
| 5 | MCP endpoint returned 500 with no message | `mcp-handler` 2.x pulls a newer MCP library that needs zod 4; my tools use zod 3 | Pinned `@modelcontextprotocol/sdk@1.26.0` and `mcp-handler@1.1.0` |
| 6 | `Date.now()` error on the home page | Next.js Cache Components forbids reading the current time during prerender | Moved the "current week" into a `useEffect` |
| 7 | Hour labels in the calendar were shifted up | `-mt-2` moved every label and the following ones along with it | Used `relative -top-2` |
| 8 | Both users had the same color | Color came from a hash of the email, and two emails collided | Assigned colors by position in the sorted list of owners |
| 9 | Claude offered to "book anyway" over an overlap | Nothing told the model the backend refuses overlaps | Wrote `SKILL.md` rules: never offer overlapping bookings, only offer the returned alternatives |
| 10 | API key shared in a chat | Pasted while debugging | Generated new keys and updated `.env.local`, Vercel, and the Claude connector |
| 11 | Claude could not move or cancel "Sync" | The edit and remove tools find events by partial title, so "Sync" matched both "Design Sync" and "Sync", and the server refused to pick one | Used the full title ("Design Sync"). Safe behavior (never edits the wrong event); a future version should also match by time, or list the matches and ask which one |
| 12 | Google sign-in failed on the new Vercel domain (redirect_uri error) | The app was redeployed on a new domain that was not in the OAuth client's authorized redirect URIs | Added `https://shared-calendar-sand-five.vercel.app/api/auth/callback/google` in Google Cloud, then updated the README and both Claude connector URLs |

Timezone handling: all comparisons use absolute instants (luxon), so IST and UTC inputs are comparable. Slot suggestions are computed in `Asia/Kolkata`. A unit test confirms 14:00 IST overlaps 08:30–09:30 UTC.

Known limit: two users editing the same slot at the same moment can both pass the conflict check before either is written (a race). Google Calendar has no lock on this, so a production version would hold a short lock in the database.

## 3. Automated test results

`npx vitest run`

```
 ✓ lib/conflict.test.ts (5 tests)
   ✓ overlaps (3)
     ✓ detects partial overlap
     ✓ treats back-to-back as no conflict
     ✓ handles different time zones
   ✓ findConflicts (1)
     ✓ ignores the event being edited
   ✓ suggestSlots (1)
     ✓ returns at least 2 free slots inside working hours

 Test Files  1 passed (1)
      Tests  5 passed (5)
```

Manual end-to-end checks (two accounts):

- A booked 2:30–3:30 PM IST. B tried 2:00–3:00 PM: the API returned 409 with A's email, the exact range, and 3 free alternatives.
- The same conflict was handled in Claude, which reported the owner and offered the alternatives, then booked the chosen one.
- The same conflict in the web UI showed a warning with one-click slots.
- Edit and delete work from Claude, the website, and Google Calendar, and all three views stay in sync (the website refreshes every 10 seconds).