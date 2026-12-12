import { describe, it, expect } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { TrackerProvider } from "@/lib/tracker/store";
import { FitnessTab } from "@/components/tracker/FitnessTab";
import { MeditationTab } from "@/components/tracker/MeditationTab";
import { ChoresTab } from "@/components/tracker/ChoresTab";
import { StudyHub } from "@/components/tracker/StudyHub";

describe("Life OS Modules", () => {
  it("renders FitnessTab properly", () => {
    render(
      <TrackerProvider>
        <FitnessTab />
      </TrackerProvider>,
    );
    expect(screen.getByText(/Khu Rèn Luyện Thể Lực & Sức Khỏe/i)).toBeDefined();
    expect(screen.getByText(/Đồng hồ bấm giờ tập luyện/i)).toBeDefined();
  });

  it("renders MeditationTab properly", () => {
    render(
      <TrackerProvider>
        <MeditationTab />
      </TrackerProvider>,
    );
    expect(screen.getByText(/Không Gian Thiền & Tĩnh Tâm/i)).toBeDefined();
    expect(screen.getByText(/Chọn thời lượng thiền/i)).toBeDefined();
  });

  it("renders ChoresTab properly", () => {
    render(
      <TrackerProvider>
        <ChoresTab />
      </TrackerProvider>,
    );
    expect(screen.getByText(/Thêm việc vặt/i)).toBeDefined();
    expect(screen.getByText(/Thói quen hay dùng/i)).toBeDefined();
  });

  it("renders StudyHub properly with sub-tabs", () => {
    render(
      <TrackerProvider>
        <StudyHub />
      </TrackerProvider>,
    );
    // Navigation lives only in the sidebar now — no duplicate in-page switcher.
    expect(screen.queryByText(/Thư viện & Mindmap/i)).toBeNull();
    expect(screen.getByText(/Thêm bài cần học/i)).toBeDefined();
  });
});

describe("StudyHub interactive features", () => {
  it("renders subtabs and study task form correctly", () => {
    render(
      <TrackerProvider>
        <StudyHub initialSubTab="tasks" />
      </TrackerProvider>,
    );
    expect(screen.getByText(/Thêm bài cần học/i)).toBeDefined();
    expect(screen.getAllByText(/Ngày mai/i).length).toBeGreaterThan(0);
    expect(screen.getByRole("option", { name: /Môn mới/i })).toBeDefined();
  });
});
