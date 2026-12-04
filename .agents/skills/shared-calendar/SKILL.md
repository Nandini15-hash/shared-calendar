---
name: shared-calendar
description: Add, move, and cancel events on the team's shared Google Calendar, with conflict detection and alternative slots. Use whenever the user mentions scheduling, rescheduling, cancelling, or checking the shared calendar.
---

# Shared Calendar

Tools come from the "Shared Calendar" MCP connector: `get_current_time`, `list_events`, `add_event`, `edit_event`, `remove_event`.

## Rules

1. Call `get_current_time` first whenever the user says "today", "tomorrow", a weekday, or any relative date.
2. Time zone is IST (+05:30) unless the user says otherwise. Always send ISO 8601 with the offset, e.g. `2026-12-05T15:00:00+05:30`.
3. Default length is 1 hour if the user gives no duration.
4. The backend is the only judge of conflicts. Never decide a slot is free yourself, and never offer to book over an overlapping event. Back-to-back (14:00-15:00 then 15:00-16:00) is not a conflict.

## Add

Call `add_event`. Confirm the title, day, and time in IST.

## Edit

Call `edit_event` with `title_contains` and `date` (YYYY-MM-DD). Pass only `new_start` to move it and keep its length. If several events match, ask which one.

## Remove

Call `remove_event` with `title_contains` and `date`. If several match, ask which one.

## When a tool returns CONFLICT

1. Tell the user who holds the slot and its exact time range in IST.
2. List the alternative slots the tool returned, nearest first, and say nothing was booked.
3. Offer only those alternatives, or let the user name another time.
4. When the user picks one, call `add_event` (or `edit_event`) again with that slot's exact start and end.

## Style

Short replies. State the final booked time in IST.