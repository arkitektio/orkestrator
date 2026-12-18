// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { GrantedHub } from "../lib/compatibility";
import { HubCompatibility } from "./HubCompatibility";

const hub: GrantedHub = {
  hub: { id: "1", name: "lab", online: true, reportedAt: new Date().toISOString() },
  services: [
    { instanceId: "mikro", service: "live.arkitekt.mikro", name: "Mikro", version: "12.3.0", healthy: true, reason: null },
  ],
};

const mikro = { key: "mikro", service: "live.arkitekt.mikro", optional: false, version: ">=12.1,<14" };
const kraph = { key: "kraph", service: "live.arkitekt.kraph", optional: false };

describe("HubCompatibility", () => {
  it("shows what the hub runs next to what one flavour wants, with one verdict", () => {
    render(<HubCompatibility flavours={[{ id: "a", name: "cpu", requirements: [mikro] }]} hub={hub} />);
    expect(screen.getByText("On lab")).toBeTruthy();
    expect(screen.getByText("12.3.0")).toBeTruthy();
    expect(screen.getByText(">=12.1,<14")).toBeTruthy();
    expect(screen.getByText("Runs here")).toBeTruthy();
    expect(screen.getByLabelText("Meets it")).toBeTruthy();
  });

  it("gives each flavour a column when they want different services", () => {
    render(
      <HubCompatibility
        flavours={[
          { id: "a", name: "cpu", requirements: [mikro] },
          { id: "b", name: "cuda", requirements: [mikro, kraph] },
        ]}
        hub={hub}
      />,
    );
    expect(screen.getByText("cpu")).toBeTruthy();
    expect(screen.getByText("cuda")).toBeTruthy();
    expect(screen.getByText("Runs here")).toBeTruthy();
    expect(screen.getByText("Cannot run here")).toBeTruthy();
    expect(screen.getByLabelText("Not on this hub; it cannot run without it")).toBeTruthy();
  });

  it("only lists what the app wants when lok could not be asked", () => {
    render(<HubCompatibility flavours={[{ requirements: [mikro] }]} hub={null} />);
    expect(screen.getByText("live.arkitekt.mikro")).toBeTruthy();
    expect(screen.queryByText(/^On /)).toBeNull();
  });
});
