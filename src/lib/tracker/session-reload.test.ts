import { describe, expect, it } from "vitest";
import { defaultData, logMeditation, logWorkout, migrate } from "./model";

const today = "2026-12-12";
const reload = <T>(d: T) => migrate(JSON.parse(JSON.stringify(d)));

describe("sessionLog survives a reload", () => {
  it("keeps exercise/meditation kinds and taskId", () => {
    let d = logWorkout(defaultData(), {
      title: "Chạy",
      category: "cardio",
      minutes: 20,
      date: today,
    }).data;
    d = logMeditation(d, { minutes: 10, date: today, technique: "silent" }).data;
    d = {
      ...d,
      sessionLog: [
        ...d.sessionLog,
        { at: new Date().toISOString(), minutes: 30, kind: "pomodoro", taskId: "t1" },
      ],
    };
    const r = reload(d);
    expect(r.sessionLog.map((s) => s.kind)).toEqual(["exercise", "meditation", "pomodoro"]);
    expect(r.sessionLog[2]?.taskId).toBe("t1");
  });

  it("repairs entries an older build flattened to pomodoro", () => {
    const at = new Date().toISOString();
    const r = reload({
      ...defaultData(),
      sessionLog: [
        { at, minutes: 20, kind: "pomodoro", subject: "Thể dục" },
        { at, minutes: 10, kind: "pomodoro", subject: "Thiền định" },
      ],
    });
    expect(r.sessionLog.map((s) => s.kind)).toEqual(["exercise", "meditation"]);
  });
});
