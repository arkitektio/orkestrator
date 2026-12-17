// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const decide = vi.fn(() => Promise.resolve({}));
const settleMove = vi.fn(() => Promise.resolve({}));
const detailAction = vi.hoisted(() => ({ current: undefined as unknown }));

vi.mock("@/rekuest/api/graphql", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/rekuest/api/graphql")>()),
  useDecideMutation: () => [decide, { loading: false }],
  useSettleMoveMutation: () => [settleMove, { loading: false }],
  useDetailActionQuery: () => ({ data: detailAction.current }),
}));
// The call layer (session or mutation): handed to the mutation mock's shape.
vi.mock("@/rekuest/session/calls", () => ({
  useTaskCalls: () => ({ decide: (input: unknown) => decide({ variables: { input } } as never) }),
}));
// What displays a structure is a module's business; here it says what it would show.
vi.mock("@/core/smart/display/StructureDisplay", () => ({
  StructureDisplay: ({ identifier, id }: { identifier: string; id: string }) => <span>{`${identifier}:${id}`}</span>,
}));
vi.mock("@/rekuest/components/logo/ActionLogo", () => ({ ActionLogo: () => <span data-testid="logo" /> }));
// Whether a person could do it is the server's to say (`canTakeOver`).
vi.mock("@/rekuest/human/TakeOver", () => ({ TakeOver: () => null }));
// The blok itself is the renderer's: here it says what it was handed, and answers when pressed.
vi.mock("../MaterializedBlokEmbed", () => ({
  MaterializedBlokEmbedById: (props: {
    id: string;
    ask?: { status: string; values?: unknown };
    onReturn?: (values: Record<string, unknown>) => unknown;
  }) => (
    <button
      data-testid="blok"
      data-ask={`${props.ask?.status}:${JSON.stringify(props.ask?.values ?? null)}`}
      onClick={() => props.onReturn?.({ image: { __identifier: "@mikro/image", object: "8" } })}
    >
      {`blok ${props.id}`}
    </button>
  ),
}));

import { HoldRemember, PortKind, TaskEventKind } from "@/rekuest/api/graphql";
import { holdFromEvent } from "@/rekuest/lib/holds";
import { HoldCard, HoldDecisionLine } from "./HoldCard";

const hold = {
  task: "c7",
  kind: "assign" as const,
  title: "Delegate to Segmenter",
  description: "It counts nuclei.",
  action: { id: "a1", name: "Segmenter" },
  agent: { id: "ag2", name: "segmenter-app" },
  callerAgent: { id: "ag1", name: "blok-assistant" },
  args: { image: { __identifier: "@mikro/image", object: "31" }, sigma: 2, release: "5" },
};

describe("HoldCard", () => {
  it("shows the agent's words apart from what the server knows", () => {
    detailAction.current = undefined;
    render(<HoldCard hold={hold} />);
    expect(screen.getByText("Delegate to Segmenter")).toBeTruthy();
    expect(screen.getByText("It counts nuclei.")).toBeTruthy();
    expect(screen.getByText("blok-assistant")).toBeTruthy();
    expect(screen.getByText("asks to run")).toBeTruthy();
    expect(screen.getByText("segmenter-app")).toBeTruthy();
    expect(screen.getByText("Waiting for you")).toBeTruthy();
  });

  it("shows arguments as what they are: a wired structure as itself, the rest as values", () => {
    detailAction.current = undefined;
    render(<HoldCard hold={hold} />);
    expect(screen.getByText("@mikro/image:31")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
    // Without the action's ports, a bare id is just its value.
    expect(screen.getByText("5")).toBeTruthy();
  });

  it("labels arguments by the action's ports, and shows a bare id a port calls a structure as one", () => {
    detailAction.current = {
      action: {
        name: "Segment nuclei",
        logo: { id: "b1", hash: "h" },
        args: [
          { key: "release", label: "Release", kind: PortKind.Structure, identifier: "@kabinet/release" },
          { key: "sigma", label: "Smoothing", kind: PortKind.Float },
        ],
      },
    };
    render(<HoldCard hold={hold} />);
    expect(screen.getByText("Release")).toBeTruthy();
    expect(screen.getByText("@kabinet/release:5")).toBeTruthy();
    expect(screen.getByText("Smoothing")).toBeTruthy();
    expect(screen.getByText("Segment nuclei")).toBeTruthy();
    expect(screen.getByTestId("logo")).toBeTruthy();
  });

  it("decides the held task, with the note when one was written", () => {
    detailAction.current = undefined;
    const { unmount } = render(<HoldCard hold={hold} />);
    fireEvent.click(screen.getByText("Approve"));
    expect(decide).toHaveBeenLastCalledWith({ variables: { input: { task: "c7", approved: true, answer: null, values: null, remember: null } } });
    unmount();

    render(<HoldCard hold={hold} />);
    fireEvent.click(screen.getByText("Add a note"));
    fireEvent.change(screen.getByPlaceholderText(/Anything to tell it/), { target: { value: " use plate 2 " } });
    fireEvent.click(screen.getByText("Deny"));
    expect(decide).toHaveBeenLastCalledWith({
      variables: { input: { task: "c7", approved: false, answer: "use plate 2", values: null, remember: null } },
    });
  });

  it("approves for good from the menu beside Approve: the run, this asker, or anyone", async () => {
    detailAction.current = undefined;
    const asked = { ...hold, callerAction: { id: "a0", name: "Assistant reply" } };
    for (const [label, remember] of [
      ["For the rest of this run", "RUN"],
      ["Always, when Assistant reply asks", "ASKER"],
      ["Always, whoever asks", "ALWAYS"],
    ] as const) {
      const { unmount } = render(<HoldCard hold={asked} />);
      fireEvent.keyDown(screen.getByLabelText("Approve and don't ask again"), { key: "Enter" });
      fireEvent.click(await screen.findByText(label));
      expect(decide).toHaveBeenLastCalledWith({
        variables: { input: { task: "c7", approved: true, answer: null, values: null, remember } },
      });
      unmount();
    }
  });

  it("offers no auto list for a task's own hold: only a call an agent asked for is remembered", () => {
    render(<HoldCard hold={{ task: "t1", kind: "self", title: "Shall I go on?" }} />);
    expect(screen.getByText("Approve")).toBeTruthy();
    expect(screen.queryByLabelText("Approve and don't ask again")).toBeNull();
  });
});

describe("HoldDecisionLine", () => {
  it("says when nobody was asked because it is on the auto list, and when an approval was remembered", () => {
    const { rerender } = render(
      <HoldDecisionLine hold={hold} decision={{ task: "c7", approved: true, auto: true, allowance: "always" }} />,
    );
    expect(screen.getByText(/Ran without asking, always allowed/)).toBeTruthy();
    rerender(<HoldDecisionLine hold={hold} decision={{ task: "c7", approved: true, auto: false, remember: HoldRemember.Run }} />);
    expect(screen.getByText(/You allowed for this run/)).toBeTruthy();
  });

  it("asks where the thing is when a move failed halfway", () => {
    const value = {
      kind: "move",
      thing: { id: "1", name: "holder 2" },
      source: { id: "2", name: "bench.left" },
      target: { id: "3", name: "scope.stage" },
      agent: { id: "4", name: "arm" },
      error: "It lost its grip",
      by_hand: true,
      held: "c9",
    };
    const asked = holdFromEvent({ kind: TaskEventKind.Held, value, message: "Where is holder 2?", task: { id: "run" } })!;
    render(<HoldCard hold={asked} />);
    expect(screen.getByText("It lost its grip")).toBeTruthy();
    expect(screen.queryByText("Approve")).toBeNull();
    fireEvent.click(screen.getByText("It's there now"));
    expect(settleMove).toHaveBeenCalledWith({ variables: { input: { task: "c9", outcome: "THERE" } } });
  });

  it("says how it was answered", () => {
    const { rerender } = render(
      <HoldDecisionLine hold={hold} decision={{ task: "c7", approved: false, auto: false, answer: "not now" }} />,
    );
    expect(screen.getByText(/You declined/)).toBeTruthy();
    expect(screen.getByText(/not now/)).toBeTruthy();

    rerender(<HoldDecisionLine hold={hold} decision={{ task: "c7", approved: true, auto: true }} />);
    expect(screen.getByText(/Ran without asking/)).toBeTruthy();
  });
});

const ask = { task: "t9", kind: "self" as const, title: "Which image?", blok: "m3" };

describe("a hold through a blok", () => {
  it("is answered in the blok, and can only be dismissed besides", () => {
    render(<HoldCard hold={ask} />);
    expect(screen.queryByText("Approve")).toBeNull();
    expect(screen.getByTestId("blok").dataset.ask).toBe("WAITING:null");
    fireEvent.click(screen.getByTestId("blok"));
    expect(decide).toHaveBeenLastCalledWith({
      variables: {
        input: { task: "t9", approved: true, answer: null, values: { image: { __identifier: "@mikro/image", object: "8" } }, remember: null },
      },
    });
  });

  it("stays as the blok once answered, with the answer", () => {
    const values = { image: { __identifier: "@mikro/image", object: "8" } };
    render(<HoldDecisionLine hold={ask} decision={{ task: "t9", approved: true, auto: false, values, user: "s1" }} />);
    expect(screen.getByTestId("blok").dataset.ask).toBe(`ANSWERED:${JSON.stringify(values)}`);
  });
});
