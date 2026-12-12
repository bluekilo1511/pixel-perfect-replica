import { describe, expect, it } from "vitest";
import { resolveBoundSubject, resolveStudySubject } from "./combos";
import { addPrepTasks } from "./tkb";
import { defaultData, makeTask, migrate, type AppData } from "./model";

const subjects = ["Toán", "Ngữ văn", "Tiếng Anh", "KHTN", "LS&ĐL", "Tin học", "GDCD"];

describe("resolveStudySubject", () => {
  it("tags môn lẻ instead of the combo", () => {
    expect(resolveStudySubject(subjects, "KHTN (Hóa)")).toBe("Hoá học");
    expect(resolveStudySubject(subjects, "Lí")).toBe("Vật lí");
    expect(resolveStudySubject(subjects, "LSĐL (Địa)")).toBe("Địa lí");
    expect(resolveStudySubject(subjects, "Sử")).toBe("Lịch sử");
  });
  it("matches short titles of normal subjects", () => {
    expect(resolveStudySubject(subjects, "N.Văn")).toBe("Ngữ văn");
    expect(resolveStudySubject(subjects, "T.Anh")).toBe("Tiếng Anh");
    expect(resolveStudySubject(subjects, "Tin")).toBe("Tin học");
    expect(resolveStudySubject(subjects, "KHTN")).toBe("KHTN");
    expect(resolveStudySubject(subjects, "LSĐL")).toBe("LS&ĐL");
    expect(resolveStudySubject(subjects, "Sinh hoạt lớp")).toBeUndefined();
  });
  it("bound môn lẻ wins over title", () => {
    expect(resolveBoundSubject(subjects, "Vật lí", "KHTN")).toBe("Vật lí");
    expect(resolveBoundSubject(subjects, "Lịch sử", "Sử")).toBe("Lịch sử");
  });
});

describe("prep tasks carry the subject", () => {
  it("tags Ôn tasks from slots bound to môn lẻ and short titles, and heals old ones", () => {
    const now = new Date(2026, 11, 6, 18, 0); // Sunday → Monday slots
    const d0 = { ...defaultData(), subjects } as AppData;
    const slots = [
      { id: "s1", title: "KHTN", start: "07:00", end: "07:45", mon: "Vật lí" },
      { id: "s2", title: "Sử", start: "08:00", end: "08:45" },
      { id: "s3", title: "N.Văn", start: "09:35", end: "10:20" },
    ];
    const days = d0.timetable.days.map((d, i) => (i === 1 ? { ...d, slots } : d));
    const d1 = { ...d0, timetable: { ...d0.timetable, days } } as AppData;
    const { data } = addPrepTasks(
      d1,
      now,
      slots.map((slot) => ({ slot: slot as never, minutes: 25 })),
    );
    expect(data.tasks.map((t) => t.subject)).toEqual(["Vật lí", "Lịch sử", "Ngữ văn"]);

    const broken = {
      ...data,
      tasks: data.tasks.map((t, i) =>
        i === 0 ? { ...t, subject: "KHTN" } : { ...t, subject: undefined },
      ),
    };
    const healed = migrate(JSON.parse(JSON.stringify(broken)));
    expect(healed.tasks.map((t) => t.subject)).toEqual(["Vật lí", "Lịch sử", "Ngữ văn"]);
    void makeTask;
  });
  it("keeps up to 24 subjects on reload", () => {
    const many = Array.from({ length: 20 }, (_, i) => `Môn ${i + 1}`);
    expect(migrate({ ...defaultData(), subjects: many }).subjects).toHaveLength(20);
  });
});
