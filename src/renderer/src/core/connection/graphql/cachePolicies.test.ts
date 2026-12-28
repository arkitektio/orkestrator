import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { InMemoryCache } from "@apollo/client";
import { parse } from "graphql";
import { collaborationKey, compoundKey, LOK_TYPE_POLICIES, MIKRO_TYPE_POLICIES } from "./cachePolicies";

describe("compoundKey (elektro Cell / Section)", () => {
  it("keys on the compound id, so two models' somas never merge", () => {
    expect(compoundKey({ __typename: "Section", id: "soma", compoundId: "12:pyr:soma" })).toBe(
      "Section:12:pyr:soma",
    );
    expect(compoundKey({ __typename: "Section", id: "soma", compoundId: "13:pyr:soma" })).toBe(
      "Section:13:pyr:soma",
    );
  });

  it("leaves an object without a compound id un-normalized", () => {
    expect(compoundKey({ __typename: "Section", id: "soma" })).toBe(false);
    expect(compoundKey({ __typename: "Cell", id: "pyr", compoundId: null })).toBe(false);
  });
});

describe("collaborationKey (lok and mikro Collaboration)", () => {
  const LOK = parse(`
    query GetCollaboration($id: ID!) {
      collaboration(key: $id) {
        id: key
        lokId: id
        key
        name
      }
    }
  `);
  const MIKRO = parse(`
    query GetCollaboration($id: ID!) {
      collaboration(key: $id) {
        id: key
        name
      }
    }
  `);

  it("keys lok's collaboration by its key, not lok's own id", () => {
    const cache = new InMemoryCache({ typePolicies: LOK_TYPE_POLICIES });
    cache.writeQuery({
      query: LOK,
      variables: { id: "k1" },
      data: { collaboration: { __typename: "Collaboration", id: "k1", lokId: "42", key: "k1", name: "n" } },
    });
    expect(Object.keys(cache.extract())).toContain("Collaboration:k1");
    expect(cache.identify({ __typename: "Collaboration", id: "k1" })).toBe("Collaboration:k1");
  });

  it("keys mikro's row by the key it selects as id, so an evict by the smart object's id finds it", () => {
    const cache = new InMemoryCache({ typePolicies: MIKRO_TYPE_POLICIES });
    cache.writeQuery({
      query: MIKRO,
      variables: { id: "k1" },
      data: { collaboration: { __typename: "Collaboration", id: "k1", name: "n" } },
    });
    expect(Object.keys(cache.extract())).toContain("Collaboration:k1");
    expect(cache.evict({ id: cache.identify({ __typename: "Collaboration", id: "k1" }) })).toBe(true);
  });

  it("leaves an object with neither un-normalized", () => {
    expect(collaborationKey({ __typename: "Collaboration" })).toBe(false);
  });
});

describe("InstrumentElement", () => {
  it("keeps two recordings' lasers apart, though both are called `laser`", () => {
    const query = parse(`
      query Facts($id: ID!) {
        arrayDataset(id: $id) { id recordedWith { id elements { id label } } }
      }
    `);
    const cache = new InMemoryCache({ typePolicies: MIKRO_TYPE_POLICIES });
    const recorded = (id: string, label: string) => ({
      arrayDataset: {
        __typename: "ArrayDataset",
        id,
        recordedWith: {
          __typename: "Instrument",
          id,
          elements: [{ __typename: "InstrumentElement", id: "laser", label }],
        },
      },
    });
    cache.writeQuery({ query, variables: { id: "1" }, data: recorded("1", "405 nm") });
    cache.writeQuery({ query, variables: { id: "2" }, data: recorded("2", "640 nm") });
    expect(cache.readQuery({ query, variables: { id: "1" } })).toEqual(recorded("1", "405 nm"));
  });
});

describe("Instrument.elements", () => {
  it("keeps what the page holds when a list asks for less of the same instrument", () => {
    const page = parse(`query Page { instrument(id: "1") { id elements { id label kind } } }`);
    const list = parse(`query List { instruments { id elements { id label } } }`);
    const cache = new InMemoryCache({ typePolicies: MIKRO_TYPE_POLICIES });
    const holding = (element: object) => ({ __typename: "Instrument", id: "1", elements: [{ __typename: "InstrumentElement", id: "laser", ...element }] });
    cache.writeQuery({ query: page, data: { instrument: holding({ label: "old", kind: "LASER" }) } });
    cache.writeQuery({ query: list, data: { instruments: [holding({ label: "405 nm" })] } });
    expect(cache.readQuery({ query: page })).toEqual({ instrument: holding({ label: "405 nm", kind: "LASER" }) });
  });
});

describe("the parts of a recorded MR scanner or electron microscope", () => {
  it("are named within their recording, as an instrument's are", () => {
    const schema = readFileSync("graphql/schemas/mikro.graphql", "utf8");
    const parts = [...schema.matchAll(/^type (\w+) implements (?:Mr|Em)Component /gm)].map(([, name]) => name);
    expect(parts.length).toBeGreaterThan(15);
    for (const type of [...parts, "EmSpecimen"]) {
      expect(MIKRO_TYPE_POLICIES[type]?.keyFields, type).toBe(false);
    }
  });
});
