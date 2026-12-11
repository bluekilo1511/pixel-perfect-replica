import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Casino } from "@/components/tracker/Casino";
import { PetShop } from "@/components/tracker/PetShop";
import { TrackerProvider } from "@/lib/tracker/store";

afterEach(cleanup);

describe("Casino smoke", () => {
  it("PetShop + Casino render together with no crash", () => {
    render(
      <TrackerProvider>
        <PetShop />
        <Casino />
      </TrackerProvider>,
    );
    expect(screen.getByText(/Sòng Bạc Hư Không/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /TÀI ×2/ })).toBeInTheDocument();
  });
});
