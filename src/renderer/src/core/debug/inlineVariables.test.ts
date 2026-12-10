import { parse } from "graphql";
import { describe, expect, it } from "vitest";
import { asPythonString, inlineVariables, loadInputTypes, type InputTypes } from "./inlineVariables";

const named = (kind: string, name: string) => ({ kind, name });
const list = (ofType: object) => ({ kind: "LIST", ofType });
const nonNull = (ofType: object) => ({ kind: "NON_NULL", ofType });

const TYPES: InputTypes = {
  OffsetPaginationInput: {
    kind: "INPUT_OBJECT",
    inputFields: [
      { name: "offset", type: named("SCALAR", "Int") },
      { name: "limit", type: named("SCALAR", "Int") },
    ],
  },
  RootFilter: {
    kind: "INPUT_OBJECT",
    inputFields: [
      { name: "search", type: named("SCALAR", "String") },
      { name: "spec", type: list(nonNull(named("ENUM", "Spec"))) },
      { name: "acquiredAfter", type: named("SCALAR", "DateTime") },
      { name: "about", type: named("INPUT_OBJECT", "EntityFilter") },
    ],
  },
  EntityFilter: { kind: "INPUT_OBJECT", inputFields: [{ name: "kind", type: named("SCALAR", "ID") }] },
  Spec: { kind: "ENUM" },
};

const QUERY = parse(`
  query Roots($pagination: OffsetPaginationInput, $filters: RootFilter) {
    roots(kinds: [FILE], pagination: $pagination, filters: $filters) { id }
  }
`);

describe("inlineVariables", () => {
  it("writes the values in, enums bare and strings quoted, and drops the definitions", () => {
    const text = inlineVariables(
      QUERY,
      {
        pagination: { offset: 0, limit: 12 },
        filters: { search: "VOLUME", spec: ["VOLUME", "TIMESERIES"], acquiredAfter: "2026-01-01T00:00:00.000Z", about: { kind: "7" } },
      },
      TYPES,
    );
    expect(text).toBe(
      [
        "query Roots {",
        "  roots(",
        "    kinds: [FILE]",
        "    pagination: {offset: 0, limit: 12}",
        '    filters: {search: "VOLUME", spec: [VOLUME, TIMESERIES], acquiredAfter: "2026-01-01T00:00:00.000Z", about: {kind: "7"}}',
        "  ) {",
        "    id",
        "  }",
        "}",
      ].join("\n"),
    );
  });

  it("drops an argument whose variable has no value", () => {
    expect(inlineVariables(QUERY, { filters: {} }, TYPES)).toMatch(/roots\(kinds: \[FILE\], filters: \{\}\)/);
  });
});

describe("loadInputTypes", () => {
  it("asks level by level for the input types the variables reach", async () => {
    const asked: string[][] = [];
    const types = await loadInputTypes(QUERY, async (query) => {
      const names = [...JSON.stringify(query.loc?.source.body).matchAll(/__type\(name: \\"(\w+)\\"\)/g)].map((m) => m[1]);
      asked.push(names);
      return Object.fromEntries(names.map((name, index) => [`t${index}`, TYPES[name] ?? { kind: "SCALAR" }]));
    });
    expect(asked[0]).toEqual(["OffsetPaginationInput", "RootFilter"]);
    expect(asked[1]).toEqual(expect.arrayContaining(["Int", "String", "Spec", "DateTime", "EntityFilter"]));
    expect(types.Spec.kind).toBe("ENUM");
    expect(types.EntityFilter.kind).toBe("INPUT_OBJECT");
  });
});

describe("asPythonString", () => {
  it("wraps the query in a triple-quoted string", () => {
    expect(asPythonString("query A {\n  a\n}")).toBe('query = """\nquery A {\n  a\n}\n"""\n');
  });

  it("escapes what would end or change the string", () => {
    expect(asPythonString('a(s: "x\\"y") b(s: """t""")')).toBe(
      'query = """\na(s: "x\\\\"y") b(s: \\"\\"\\"t\\"\\"\\")\n"""\n',
    );
  });
});
