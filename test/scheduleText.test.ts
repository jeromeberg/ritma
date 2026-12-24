import assert from "node:assert/strict";
import { test } from "node:test";
import { describeSchedule, parseSchedule, toCron } from "../src/shared/schedule.ts";

test("day and time schedules are read, written and described", () => {
  const cases: [string, number[], string, string][] = [
    ["0 8 * * *", [0, 1, 2, 3, 4, 5, 6], "0 8 * * *", "Every day at 08:00"],
    ["30 7 * * mon-FRI", [1, 2, 3, 4, 5], "30 7 * * 1-5", "Weekdays at 07:30"],
    ["0 9 * * 6,7", [0, 6], "0 9 * * 0,6", "Weekends at 09:00"],
    ["0 9 * * sat-sun", [0, 6], "0 9 * * 0,6", "Weekends at 09:00"],
    ["5 18 * * 7", [0], "5 18 * * 0", "Every Sunday at 18:05"],
    ["0 8 * * 5,1,3,1", [1, 3, 5], "0 8 * * 1,3,5", "Monday, Wednesday and Friday at 08:00"],
    ["0 8 * * 0-7", [0, 1, 2, 3, 4, 5, 6], "0 8 * * *", "Every day at 08:00"],
  ];
  for (const [cron, days, written, description] of cases) {
    const schedule = parseSchedule(cron)!;
    assert.deepEqual(schedule.days, days, cron);
    assert.equal(toCron(schedule), written);
    assert.equal(describeSchedule(cron), description);
  }
});

test("other cron schedules stay as text", () => {
  for (const cron of [
    "*/5 * * * *",
    "0 8 1 * *",
    "0 8 * 6 *",
    "0 8 * * 1#2",
    "0 8 * * */2",
    "0 25 * * *",
    "60 8 * * *",
    "0 8 * * 5-1",
    "0 8 * *",
    "nonsense",
  ]) {
    assert.equal(parseSchedule(cron), null, cron);
    assert.equal(describeSchedule(cron), cron);
  }
});
