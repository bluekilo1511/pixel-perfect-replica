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
      </TrackerProvider>
    );
    expect(screen.getByText(/Khu Rèn Luyện Thể Lực & Sức Khỏe/i)).toBeDefined();
    expect(screen.getByText(/Đồng hồ bấm giờ tập luyện/i)).toBeDefined();
  });

  it("renders MeditationTab properly", () => {
    render(
      <TrackerProvider>
        <MeditationTab />
      </TrackerProvider>
    );
    expect(screen.getByText(/Không Gian Thiền & Tĩnh Tâm/i)).toBeDefined();
    expect(screen.getByText(/Chọn thời lượng thiền/i)).toBeDefined();
  });

  it("renders ChoresTab properly", () => {
    render(
      <TrackerProvider>
        <ChoresTab />
      </TrackerProvider>
    );
    expect(screen.getByText(/Khu Việc Vặt & Đời Sống/i)).toBeDefined();
    expect(screen.getByText(/Tạo việc vặt mới/i)).toBeDefined();
  });

  it("renders StudyHub properly with sub-tabs", () => {
    render(
      <TrackerProvider>
        <StudyHub />
      </TrackerProvider>
    );
    expect(screen.getByText(/Trung Tâm Học Tập & Học Đường/i)).toBeDefined();
    expect(screen.getByText(/Nhiệm vụ học/i)).toBeDefined();
    expect(screen.getByText(/Sổ điểm & Môn/i)).toBeDefined();
  });
});

describe("StudyHub interactive features", () => {
  it("renders subtabs and study task form correctly", () => {
    render(
      <TrackerProvider>
        <StudyHub initialSubTab="tasks" />
      </TrackerProvider>
    );
    expect(screen.getByText(/Nhiệm vụ học & Bấm giờ/i)).toBeDefined();
    expect(screen.getByText(/Sổ điểm & Môn/i)).toBeDefined();
    expect(screen.getByText(/Thời khóa biểu & Thi/i)).toBeDefined();
    expect(screen.getByText(/Thư viện & Mindmap/i)).toBeDefined();
    expect(screen.getByText(/Thêm bài tập \/ Tiết ôn tập/i)).toBeDefined();
  });
});
