// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecordedFilter } from "./RecordedFilter";
import type { RecordedSought } from "./recordedSought";

afterEach(cleanup);

const Held = ({ start, told }: { start: RecordedSought; told: (next: RecordedSought) => void }) => {
  const [value, setValue] = useState(start);
  return (
    <RecordedFilter
      value={value}
      onChange={(next) => {
        setValue(next);
        told(next);
      }}
    />
  );
};

describe("the Recorded filter", () => {
  it("says what it asks, and marks what it cannot read", () => {
    const told = vi.fn();
    render(<Held start={[{ kind: "LASER", said: { wavelength: "561" } }]} told={told} />);
    const pill = screen.getByRole("button", { name: "Recorded with" });
    expect(pill.textContent).toBe("Laser 561 nm");

    fireEvent.click(pill);
    const field = screen.getByLabelText<HTMLInputElement>(/Wavelength/);
    fireEvent.change(field, { target: { value: "green" } });
    expect(field.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(field, { target: { value: "> 600" } });
    expect(field.getAttribute("aria-invalid")).toBe("false");
    expect(pill.textContent).toBe("Laser > 600 nm");

    fireEvent.click(screen.getByText("Not used"));
    expect(told).toHaveBeenLastCalledWith([{ kind: "LASER", not: true, said: { wavelength: "> 600" } }]);
    fireEvent.click(screen.getByRole("button", { name: "Drop Laser" }));
    expect(pill.textContent).toBe("Recorded with anything");
  });
});
