// @vitest-environment jsdom
import { Form } from "@/core/ui/form";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { afterEach, describe, expect, it, vi } from "vitest";

Element.prototype.scrollIntoView = vi.fn();
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

const asked = vi.hoisted(() => ({ lotsOf: [] as string[] }));
vi.mock("../../api/graphql", async () => {
  const actual = await vi.importActual<typeof import("../../api/graphql")>("../../api/graphql");
  const kind = (id: string, label: string) => ({ id, key: label, label, category: actual.KindCategory.Reagent, tags: ["antibody"], symbol: null, entityCount: 1 });
  const neun = kind("k1", "anti-NeuN");
  return {
    ...actual,
    useParticipantKindsQuery: ({ variables }: { variables: { filters: { AND?: { ids?: string[] } } } }) => ({
      data: { entityKinds: variables.filters.AND?.ids ? [neun] : [neun, kind("k2", "anti-GFP")] },
    }),
    useParticipantsOfKindQuery: ({ variables, skip }: { variables: { kind: string }; skip: boolean }) => {
      if (skip) return {};
      asked.lotsOf.push(variables.kind);
      return { data: { entities: [{ id: "7", name: "Lot 7", kind: neun, partOf: null, lastUsed: null, expiresOn: "2020-01-01" }] } };
    },
    useNextThingNameQuery: () => ({ data: { nextThingName: "Lot 8" } }),
    useCreateEntityMutation: () => [vi.fn()],
    useEnsureEntityKindMutation: () => [vi.fn()],
    useEntityKindOptionsLazyQuery: () => [vi.fn()],
    useEntityOptionsLazyQuery: () => [vi.fn()],
  };
});

import { DocumentView } from "@/core/richtext/document/DocumentEditor";
import { type ProtocolRoleFragment, RoleDirection } from "../../api/graphql";
import { ParticipantPicker } from "./ParticipantPicker";
import { mentionedFromProtocol, RoleMentionPlugin, RoleMentionProvider } from "./roleMentions";

const role: ProtocolRoleFragment = { key: "antibody", direction: RoleDirection.In, kinds: [], categories: [], tags: ["antibody"], min: 1, max: null, implicit: false, allowUnknown: false, parameters: [] };

const Picker = ({ of, onPick, onUnknown }: { of: ProtocolRoleFragment; onPick: () => void; onUnknown?: () => void }) => {
  const form = useForm({ defaultValues: { participants: [] } });
  return (
    <Form {...form}>
      <ParticipantPicker role={of} rows={[]} known={new Map()} kinds={new Map()} mayBeUnknown={!!onUnknown} onPick={onPick} onMake={vi.fn()} onUnknown={onUnknown ?? vi.fn()} onRemove={vi.fn()} onClose={vi.fn()} />
    </Form>
  );
};

afterEach(() => {
  cleanup();
  asked.lotsOf = [];
});

describe("picking who takes part", () => {
  it("goes from the kinds that match to the lots of one", async () => {
    const onPick = vi.fn();
    render(<Picker of={role} onPick={onPick} />);
    expect(screen.getByText("anti-GFP")).toBeTruthy();
    expect(screen.queryByText("Lot 7")).toBeNull();
    await act(async () => fireEvent.click(screen.getByText("anti-NeuN")));
    expect(asked.lotsOf).toContain("k1");
    expect(screen.getByText(/^expired/)).toBeTruthy();
    expect(screen.getByText("New lot “Lot 8”")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByText("Lot 7")));
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: "7" }));
    // And back to the kinds.
    await act(async () => fireEvent.click(screen.getByText("All kinds")));
    expect(screen.getByText("anti-GFP")).toBeTruthy();
  });

  it("starts at the lots when the role is for one kind", () => {
    render(<Picker of={{ ...role, tags: [], kinds: [{ id: "k1", key: "AntiNeuN", label: "anti-NeuN" }] }} onPick={vi.fn()} />);
    expect(screen.getByText("Lot 7")).toBeTruthy();
    expect(screen.queryByText("All kinds")).toBeNull();
    expect(screen.queryByText("Not known which")).toBeNull();
  });

  it("takes only the kind where nobody knows which one it was", async () => {
    const onUnknown = vi.fn();
    render(<Picker of={role} onPick={vi.fn()} onUnknown={onUnknown} />);
    expect(screen.queryByText("Not known which")).toBeNull();
    await act(async () => fireEvent.click(screen.getByText("anti-NeuN")));
    await act(async () => fireEvent.click(screen.getByText("Not known which")));
    expect(onUnknown).toHaveBeenCalledWith(expect.objectContaining({ id: "k1" }));
  });

  it("opens from the participant's chip in the text, filled or not", () => {
    const onFill = vi.fn();
    const text = [{ type: "p", children: [{ text: "Add " }, { type: "role", role: "antibody", children: [{ text: "" }] }, { text: "" }] }];
    const { rerender } = render(
      <RoleMentionProvider value={{ items: mentionedFromProtocol([role]), filling: true, onFill }}>
        <DocumentView plugins={[RoleMentionPlugin]} value={text} />
      </RoleMentionProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /antibody/ }));
    expect(onFill).toHaveBeenCalledWith("antibody");
    rerender(
      <RoleMentionProvider value={{ items: mentionedFromProtocol([role], [{ id: "p", role: "antibody", kind: { label: "anti-NeuN" }, entity: { id: "7", name: "Lot 7" } }]), filling: true, onFill }}>
        <DocumentView plugins={[RoleMentionPlugin]} value={text} />
      </RoleMentionProvider>,
    );
    // A real button: Enter and Space reach it as clicks, and it submits no form.
    const filled = screen.getByRole<HTMLButtonElement>("button", { name: /Lot 7/ });
    expect([filled.tagName, filled.type]).toEqual(["BUTTON", "button"]);
    fireEvent.click(filled);
    expect(onFill).toHaveBeenCalledTimes(2);
  });
});
