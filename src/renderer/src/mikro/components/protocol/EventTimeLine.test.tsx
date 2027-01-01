// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EventTimeLine } from "./EventTimeLine";
import { endsEarly, type EventTime, pickDay, timeLabel, withStart } from "./eventTime";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

const start = new Date(2026, 11, 15, 11, 30);
const end = new Date(2026, 11, 15, 13, 0);
afterEach(cleanup);

describe("when an event was", () => {
  it("moves the end with the start, so it lasts as long", () => {
    const moved = withStart({ start, end }, new Date(2026, 11, 20, 9, 0));
    expect(moved.end).toEqual(new Date(2026, 11, 20, 10, 30));
    expect(endsEarly(moved)).toBe(false);
    expect(endsEarly({ start: end, end: start })).toBe(true);
  });

  it("never ends seconds before a start on the same day", () => {
    const now = new Date(2026, 11, 28, 11, 33, 29);
    expect(pickDay(new Date(2026, 11, 28), undefined, now)).toEqual(now);
  });

  it("names the day once", () => {
    expect(timeLabel(start)).toBe("15 Dec 2026, 11:30");
    expect(timeLabel(end, start)).toBe("13:00");
  });

  it("picks a day and an end from the line, keeping the clock", async () => {
    const onChange = vi.fn();
    const Line = () => {
      const [time, setTime] = useState<EventTime>({ start });
      return <EventTimeLine time={time} onChange={(next) => (onChange(next), setTime(next))} />;
    };
    render(<Line />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "End: no end" })));
    // No day before the start can be the end.
    expect(document.querySelector<HTMLButtonElement>(`[data-day="${new Date(2026, 11, 14).toLocaleDateString()}"]`)!.disabled).toBe(true);
    await act(async () => fireEvent.click(screen.getByText("2 h")));
    expect(onChange).toHaveBeenLastCalledWith({ start, end: new Date(2026, 11, 15, 13, 30) });
    expect(screen.getByRole("button", { name: "End: 13:30" })).toBeTruthy();

    // The closed calendar hands its focus back a tick later, which would close the next one.
    await act(() => new Promise((resolve) => setTimeout(resolve)));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /^Start/ })));
    await act(async () => fireEvent.click(document.querySelector(`[data-day="${new Date(2026, 11, 10).toLocaleDateString()}"]`)!));
    expect(onChange).toHaveBeenLastCalledWith({ start: new Date(2026, 11, 10, 11, 30), end: new Date(2026, 11, 10, 13, 30) });
  });
});
