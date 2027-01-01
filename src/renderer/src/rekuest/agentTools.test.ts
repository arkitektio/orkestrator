import { mountedBlokScope } from "@arkitektio/bsx/bsx/index";
import { describe, expect, it, vi } from "vitest";
import { globalRegistry } from "@/core/agent/registry";
import { provideBlokRenderer } from "@/core/blok/render/renderBlok";
import { FinishMediaUploadDocument, RequestMediaUploadDocument, StageBlokDocument } from "@/rekuest/api/graphql";
import { registerOpenBlokEditor } from "./components/editor/openBlokEditors";
import "./agentTools";

const put = vi.hoisted(() => vi.fn());
vi.mock("aws4fetch", () => ({ AwsClient: class { fetch = put; } }));

const tool = (name: string) => {
  const entry = globalRegistry.entries.find((candidate) => candidate.name === name);
  if (!entry) throw new Error(`${name} is not registered`);
  return entry;
};

const call = async (name: string, args: Record<string, unknown>, app: unknown = {}) => {
  const answered = { returned: undefined as Record<string, unknown> | undefined, error: undefined as string | undefined };
  await tool(name).func({
    args,
    app,
    return: (value: Record<string, unknown>) => (answered.returned = value),
    error: (message: string) => (answered.error = message),
  } as never);
  return answered;
};

const SOURCE = '<Blok kind="custom" context="panel">\n  <Text text="Hello" />\n</Blok>\n';

describe("the blok tools an assistant is offered", () => {
  it("take the blok as a structure, so a replyer finds them by their ports", () => {
    for (const name of ["read_blok", "write_blok"]) {
      expect(tool(name).definition.args?.[0]).toMatchObject({ key: "blok", identifier: "@rekuest/blok" });
    }
  });

  it("read the open editor's draft, with the guide to writing one", async () => {
    const close = registerOpenBlokEditor("7", {
      read: () => ({ name: "Stage", source: SOURCE, scope: mountedBlokScope(["custom"], [], []), agents: "none" }),
      write: () => {},
    });
    const { returned } = await call("read_blok", { blok: "7" });
    close();
    expect(returned?.source).toBe(SOURCE);
    expect(returned?.agents).toBe("none");
    expect(String(returned?.guide)).toContain('<Blok kind="custom" context="panel">');
    expect(String(returned?.guide)).toContain("Button");
  });

  it("write into the editor only what would save, and say why not", async () => {
    const write = vi.fn();
    const close = registerOpenBlokEditor("7", {
      read: () => ({ name: "Stage", source: SOURCE, scope: mountedBlokScope(["custom"], [], []), agents: "none" }),
      write,
    });
    const refused = await call("write_blok", { blok: "7", source: SOURCE.replace('text="Hello"', "text={agents.lamp.light.on}") });
    expect(refused.error).toMatch(/would not save[\s\S]*line 2/);
    expect(write).not.toHaveBeenCalled();

    const next = SOURCE.replace("Hello", "Hi");
    const done = await call("write_blok", { blok: "7", source: next });
    expect(done.error).toBeUndefined();
    expect(write).toHaveBeenCalledWith(next);
    close();

    // Not open: nothing is written behind the person's back.
    expect((await call("write_blok", { blok: "7", source: next })).error).toMatch(/not open in the editor/);
  });

  it("look a component up, or say it does not exist", async () => {
    const { returned } = await call("describe_blok_components", { components: "Button, Nope" });
    expect(String(returned?.reference)).toContain("<Button>");
    expect(String(returned?.reference)).toContain("<Nope> does not exist.");
  });

  it("draw a draft, stage it in rekuest with its picture and return it with what is wrong", async () => {
    put.mockResolvedValue({ ok: true });
    const grant = { accessKey: "a", secretKey: "s", sessionToken: "t", region: "r", bucket: "media", key: "k", store: "12", maxBytes: 100 };
    const mutate = vi.fn(async ({ mutation }: { mutation: unknown }) => ({
      data:
        mutation === RequestMediaUploadDocument
          ? { requestMediaUpload: grant }
          : mutation === FinishMediaUploadDocument
            ? { finishMediaUpload: { id: "12" } }
            : mutation === StageBlokDocument && { stageBlok: { id: "3" } },
    }));
    const app = { connection: { serviceMap: { rekuest: { client: { mutate } }, s3: { client: { url: "http://lab/data" } } } } };
    const draw = vi.fn(async () => ({ picture: new Blob(["png"], { type: "image/png" }), width: 332, height: 90, problems: ["cut off"] }));

    // Nobody to draw it: said, not waited for.
    expect((await call("render_blok", { name: "found", source: SOURCE }, app)).error).toMatch(/not connected/);

    const stop = provideBlokRenderer(draw);
    const query = SOURCE.replace("  <Text", '  <query name="found" service="mikro" document="query { x }" />\n  <Text');
    const { returned, error } = await call("render_blok", { name: "found", source: query, width: 100, demo: '{"args": {"a": 1}}' }, app);
    const refused = await call("render_blok", { name: "found", source: "<Blok" }, app);
    stop();

    expect(error).toBeUndefined();
    expect(returned).toEqual({ blok: "3", problems: [expect.stringContaining("demo.queries.found"), "cut off"] });
    expect(draw).toHaveBeenCalledWith(expect.objectContaining({ width: 160, height: null }));
    // Once: what could not be drawn leaves the draft as it was.
    expect(mutate.mock.calls.filter(([{ mutation }]) => mutation === StageBlokDocument)).toEqual([
      [{ mutation: StageBlokDocument, variables: { input: { name: "found", source: query, preview: "12", width: 160, demo: { args: { a: 1 } } } } }],
    ]);
    expect(put).toHaveBeenCalledWith("http://lab/data/media/k", expect.objectContaining({ method: "PUT" }));
    expect(refused.error).toMatch(/not BSX that can be drawn/);
  });
});
