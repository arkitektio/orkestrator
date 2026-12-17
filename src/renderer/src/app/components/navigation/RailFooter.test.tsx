// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";

import type { ConnectionPath } from "@/core/connection/mesh/connectionPath";
import type { Directness } from "@/core/connection/mesh/directness";

const activeProfile = vi.fn();
const autoLoggingIn = vi.fn(() => false);
const parkSession = vi.fn();
const connectionPath = vi.fn((): ConnectionPath => ({ kind: "direct" }));
const NO_DIRECTNESS: Directness = { state: "unknown", machines: [], relays: [] };
const directness = vi.fn((): Directness => NO_DIRECTNESS);
const checkDirectness = vi.fn();

// The path hook reads live mesh status and asks main about the network; here
// only what the footer makes of its answer matters.
vi.mock("@/core/connection/mesh/useConnectionPath", () => ({
  useConnectionPath: () => connectionPath(),
}));

// The ping itself is the hook's (and main's); here only what the note shows.
vi.mock("@/core/connection/mesh/useMeshDirectness", () => ({
  useMeshDirectness: () => ({ ...directness(), check: checkDirectness }),
}));

vi.mock("@/core/connection/arkitekt/host", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/core/connection/arkitekt/host")>()),
  Arkitekt: {
    useActiveProfile: () => activeProfile(),
    useIsAutoLoggingIn: () => autoLoggingIn(),
    useDisconnect: () => parkSession,
  },
}));

import { openRailSwitcher } from "@/core/connection/profile/ui/railSwitcher";

vi.mock("@/app/components/profile/ProfileSwitcher", () => ({
  default: () => <div>switcher</div>,
}));

// The agent's engage item has its own test; it needs the settings store.
vi.mock("@/core/agent/AgentEngageToggle", () => ({
  useAgentEngage: () => ({ engaged: true, state: "connected", label: "Engaged", toggle: () => {} }),
  AgentEngageIcon: ({ state }: { state: string }) => <span data-testid="agent-icon" data-agent={state} />,
  AgentEngageItem: () => <div>Agent</div>,
}));

import { ThemeProvider } from "@/core/settings/theme/ThemeProvider";
import { RailFooter } from "./RailFooter";

const profile = (label: Record<string, unknown>) => ({
  id: "p1",
  label,
  identity: { baseUrl: "https://lok.test/", userId: "u1", organizationId: "o1" },
  status: "ok",
});

const renderFooter = () =>
  render(
    <MemoryRouter>
      <RailFooter />
    </MemoryRouter>,
  );

describe("RailFooter", () => {
  beforeEach(() => {
    autoLoggingIn.mockReturnValue(false);
    parkSession.mockClear();
    connectionPath.mockReturnValue({ kind: "direct" });
    directness.mockReturnValue(NO_DIRECTNESS);
    checkDirectness.mockClear();
  });

  it("is the only sign that a launch is still proving its token", () => {
    // The app opens straight into the shell, so there is no splash and no page
    // skeleton to say "wait" — the footer carries it, without hiding the
    // account, which is known from the cached label.
    activeProfile.mockReturnValue(
      profile({ organizationName: "Acme Labs", username: "jhnnsrs" }),
    );
    autoLoggingIn.mockReturnValue(true);
    renderFooter();

    expect(screen.getByText("Acme Labs")).toBeInTheDocument();
    expect(screen.getByText("Signing in…")).toBeInTheDocument();
    expect(screen.getByTestId("rail-footer-signing-in")).toBeInTheDocument();
    expect(screen.queryByText("jhnnsrs")).toBeNull();
  });

  it("goes back to naming the account once the session is live", () => {
    activeProfile.mockReturnValue(
      profile({ organizationName: "Acme Labs", username: "jhnnsrs" }),
    );
    renderFooter();

    expect(screen.getByText(/jhnnsrs/)).toBeInTheDocument();
    expect(screen.queryByTestId("rail-footer-signing-in")).toBeNull();
  });

  it("names the organization, which is the app's most consequential state", () => {
    // Every id on screen belongs to one organization; it used to be a badge
    // buried two levels inside an avatar menu.
    activeProfile.mockReturnValue(
      profile({ organizationName: "Acme Labs", username: "jhnnsrs", deploymentName: "lok.test" }),
    );
    renderFooter();

    expect(screen.getByText("Acme Labs")).toBeInTheDocument();
    expect(screen.getByText(/jhnnsrs/)).toBeInTheDocument();
  });

  it("leads with the hub and keeps the organization under it", () => {
    // Two approvals of one organization differ only by hub, so the hub is the
    // thing being chosen between; the organization places it.
    activeProfile.mockReturnValue(
      profile({
        hubName: "Imaging",
        organizationName: "Acme Labs",
        username: "jhnnsrs",
        deploymentName: "lok.test",
      }),
    );
    renderFooter();

    expect(screen.getByText("Imaging")).toBeInTheDocument();
    expect(screen.getByText(/^Acme Labs · jhnnsrs/)).toBeInTheDocument();
  });

  it("falls back to the deployment before lok has named the organization", () => {
    activeProfile.mockReturnValue(profile({ deploymentName: "lok.test" }));
    renderFooter();
    // Name and detail both come out as the deployment — it is all there is.
    expect(screen.getAllByText("lok.test").length).toBeGreaterThan(0);
  });

  it("still says something useful when signed out", () => {
    // It renders from the profile book, not a lok query, so it works offline
    // and while signed out.
    activeProfile.mockReturnValue(null);
    renderFooter();
    expect(screen.getByText("Not signed in")).toBeInTheDocument();
  });

  it("parks the session for managing accounts instead of opening a dialog", async () => {
    // Adding an account hands off to an external browser for up to a minute,
    // which a menu that closes on every click cannot host. This puts the real
    // sign-in screen back, with nothing signed out.
    activeProfile.mockReturnValue(profile({ organizationName: "Acme Labs" }));
    renderFooter();

    await userEvent.click(screen.getByText("Acme Labs"));
    await userEvent.click(await screen.findByText("Manage accounts…"));

    expect(parkSession).toHaveBeenCalled();
    // Opening a Radix menu through `userEvent` and waiting out its animation is
    // slow enough to trip the 5s default when the whole suite runs in parallel.
  }, 20000);

  it("opens on request, so other surfaces can point here instead of listing accounts", async () => {
    // Settings → Account has a "Switch account" button rather than a second
    // copy of the list; this is the seam it calls.
    activeProfile.mockReturnValue(profile({ organizationName: "Acme Labs" }));
    renderFooter();

    expect(screen.queryByText("Switch organization")).toBeNull();

    await act(async () => {
      openRailSwitcher();
    });

    expect(await screen.findByText("Switch organization")).toBeInTheDocument();
  }, 20000);

  it("keeps the agent's state in the row and its switch in the menu, and leaves Settings to its rail tile", async () => {
    activeProfile.mockReturnValue(profile({ organizationName: "Acme Labs" }));
    renderFooter();

    expect(screen.getByTestId("agent-icon")).toHaveAttribute("data-agent", "connected");
    await userEvent.click(screen.getByText("Acme Labs"));

    expect(await screen.findByText("Agent")).toBeInTheDocument();
    expect(screen.queryByText("Settings")).toBeNull();
  }, 20000);

  it("switches the theme in place and stays open, so the change can be seen", async () => {
    activeProfile.mockReturnValue(profile({ organizationName: "Acme Labs" }));
    localStorage.removeItem("rail-footer-theme-test");
    render(
      <MemoryRouter>
        <ThemeProvider storageKey="rail-footer-theme-test">
          <RailFooter />
        </ThemeProvider>
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByText("Acme Labs"));
    expect(await screen.findByTestId("rail-footer-theme-system")).toHaveAttribute("aria-checked", "true");

    await userEvent.click(screen.getByTestId("rail-footer-theme-dark"));

    expect(screen.getByTestId("rail-footer-theme-dark")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("rail-footer-theme-system")).toHaveAttribute("aria-checked", "false");
    expect(localStorage.getItem("rail-footer-theme-test")).toBe("dark");
    expect(screen.getByText("Switch organization")).toBeInTheDocument();
  }, 20000);

  describe("how services are reached", () => {
    const frame = () => document.querySelector("[data-path]");

    it("adds no frame and no note when everything is direct", () => {
      activeProfile.mockReturnValue(profile({ organizationName: "Acme Labs" }));
      renderFooter();

      expect(frame()).toHaveAttribute("data-path", "direct");
      expect(screen.queryByTestId("rail-footer-path-note")).toBeNull();
      expect(screen.queryByTestId("rail-footer-path-badge")).toBeNull();
    });

    it("marks the avatar, not the row, and explains the Arkitekt mesh", () => {
      activeProfile.mockReturnValue(profile({ organizationName: "Acme Labs" }));
      connectionPath.mockReturnValue({
        kind: "arkitekt-mesh",
        meshLabel: "Lab",
        viaMesh: 2,
        total: 3,
        relayed: 1,
        offlinePeers: 0,
      });
      renderFooter();

      expect(frame()).toHaveAttribute("data-path", "arkitekt-mesh");
      expect(screen.getByTestId("rail-footer-path-badge").className).toContain("text-primary");
      const note = screen.getByTestId("rail-footer-path-note");
      expect(note).toHaveTextContent("Arkitekt mesh · Lab");
      expect(screen.getByText("Connected through Arkitekt mesh · Lab")).toBeInTheDocument();
    });

    const onMesh: ConnectionPath = { kind: "arkitekt-mesh", meshLabel: "Lab", viaMesh: 2, total: 2, relayed: 0, offlinePeers: 0 };

    it("warns next to the mesh symbol when the tunnel is relayed, and names the relay", () => {
      activeProfile.mockReturnValue(profile({ organizationName: "Acme Labs" }));
      connectionPath.mockReturnValue(onMesh);
      directness.mockReturnValue({
        state: "relayed",
        relays: ["fra"],
        machines: [
          { name: "hub", path: "direct", measured: true },
          { name: "gpu", path: "relayed", relay: "fra", measured: true },
        ],
      });
      renderFooter();

      expect(screen.getByTestId("rail-footer-path-warning")).toBeInTheDocument();
      const line = screen.getByTestId("rail-footer-path-directness");
      expect(line).toHaveTextContent("relayed via fra");
      expect(line).toHaveAttribute("title", "gpu: relayed via fra");
      expect(screen.getByText("Connected through Arkitekt mesh · Lab, relayed via fra")).toBeInTheDocument();
    });

    it("says the tunnel is direct, without a warning", () => {
      activeProfile.mockReturnValue(profile({ organizationName: "Acme Labs" }));
      connectionPath.mockReturnValue(onMesh);
      directness.mockReturnValue({ state: "direct", relays: [], machines: [{ name: "hub", path: "direct", measured: true }] });
      renderFooter();

      expect(screen.queryByTestId("rail-footer-path-warning")).toBeNull();
      expect(screen.getByTestId("rail-footer-path-directness")).toHaveTextContent("direct tunnel");
    });

    it("asks again when the pointer comes to the switcher, on the mesh only", async () => {
      activeProfile.mockReturnValue(profile({ organizationName: "Acme Labs" }));
      connectionPath.mockReturnValue(onMesh);
      const { unmount } = renderFooter();
      await userEvent.hover(frame());
      expect(checkDirectness).toHaveBeenCalledTimes(1);
      unmount();

      checkDirectness.mockClear();
      connectionPath.mockReturnValue({ kind: "vpn", interfaces: ["wg0"] });
      renderFooter();
      await userEvent.hover(frame());
      expect(checkDirectness).not.toHaveBeenCalled();
      // Another VPN's tunnel is the OS's: nothing is said of how it runs.
      expect(screen.queryByTestId("rail-footer-path-directness")).toBeNull();
    });

    it("names another VPN by its interface", () => {
      activeProfile.mockReturnValue(profile({ organizationName: "Acme Labs" }));
      connectionPath.mockReturnValue({ kind: "vpn", interfaces: ["wg0"] });
      renderFooter();

      expect(frame()).toHaveAttribute("data-path", "vpn");
      expect(screen.getByTestId("rail-footer-path-note")).toHaveTextContent("VPN · wg0");
    });
  });
});
