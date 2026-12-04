import { describe, it, expect } from "vitest";
import { overlaps, findConflicts, suggestSlots, Busy } from "./conflict";

const ev = (id: string, s: string, e: string, owner = "A"): Busy => ({
  id, title: id, owner, start: s, end: e,
});

describe("overlaps", () => {
  it("detects partial overlap", () => {
    expect(overlaps(
      { start: "2026-12-05T14:00:00+05:30", end: "2026-12-05T15:00:00+05:30" },
      { start: "2026-12-05T14:30:00+05:30", end: "2026-12-05T15:30:00+05:30" }
    )).toBe(true);
  });
  it("treats back-to-back as no conflict", () => {
    expect(overlaps(
      { start: "2026-12-05T14:00:00+05:30", end: "2026-12-05T15:00:00+05:30" },
      { start: "2026-12-05T15:00:00+05:30", end: "2026-12-05T16:00:00+05:30" }
    )).toBe(false);
  });
  it("handles different time zones", () => {
    // 14:00 IST == 08:30 UTC
    expect(overlaps(
      { start: "2026-12-05T14:00:00+05:30", end: "2026-12-05T15:00:00+05:30" },
      { start: "2026-12-05T08:30:00Z", end: "2026-12-05T09:30:00Z" }
    )).toBe(true);
  });
});

describe("findConflicts", () => {
  it("ignores the event being edited", () => {
    const events = [ev("x", "2026-12-05T14:00:00+05:30", "2026-12-05T15:00:00+05:30")];
    const req = { start: "2026-12-05T14:00:00+05:30", end: "2026-12-05T15:00:00+05:30" };
    expect(findConflicts(req, events, "x")).toHaveLength(0);
  });
});

describe("suggestSlots", () => {
  it("returns at least 2 free slots inside working hours", () => {
    const events = [ev("a", "2026-12-05T14:30:00+05:30", "2026-12-05T15:30:00+05:30")];
    const req = { start: "2026-12-05T14:00:00+05:30", end: "2026-12-05T15:00:00+05:30" };
    const slots = suggestSlots(req, events);
    expect(slots.length).toBeGreaterThanOrEqual(2);
    for (const s of slots) {
      expect(findConflicts(s, events)).toHaveLength(0);
    }
  });
});