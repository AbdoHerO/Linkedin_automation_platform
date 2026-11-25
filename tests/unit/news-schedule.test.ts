import { describe, expect, it } from "vitest";

import { nextWeeklyNewsAt } from "@/lib/news/schedule";

const base = { enabled: true, day: 1, time: "10:00", timezone: "UTC", lastRunAt: null as Date | null };

describe("next weekly tech news", () => {
  it("is the next chosen weekday at the chosen time, and null when off", () => {
    // Wednesday 2030-01-02 → Monday 2030-01-07 10:00
    expect(nextWeeklyNewsAt(base, new Date("2030-01-02T12:00:00Z"))?.toISOString()).toBe("2030-01-07T10:00:00.000Z");
    // Monday before 10:00 → today
    expect(nextWeeklyNewsAt(base, new Date("2030-01-07T08:00:00Z"))?.toISOString()).toBe("2030-01-07T10:00:00.000Z");
    // Monday after 10:00 → next week
    expect(nextWeeklyNewsAt(base, new Date("2030-01-07T11:00:00Z"))?.toISOString()).toBe("2030-01-14T10:00:00.000Z");
    expect(nextWeeklyNewsAt({ ...base, enabled: false }, new Date("2030-01-02T12:00:00Z"))).toBeNull();
  });

  it("skips today once today's post has been written, and follows the time zone", () => {
    const ran = { ...base, lastRunAt: new Date("2030-01-07T08:05:00Z") };
    expect(nextWeeklyNewsAt(ran, new Date("2030-01-07T09:00:00Z"))?.toISOString()).toBe("2030-01-14T10:00:00.000Z");
    // Paris (UTC+1 in January): Monday 10:00 local = 09:00 UTC
    expect(nextWeeklyNewsAt({ ...base, timezone: "Europe/Paris" }, new Date("2030-01-02T12:00:00Z"))?.toISOString()).toBe("2030-01-07T09:00:00.000Z");
  });
});
