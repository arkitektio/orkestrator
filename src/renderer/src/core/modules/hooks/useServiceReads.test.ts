import { describe, expect, it } from "vitest";

import { asStructures } from "./useServiceReads";

const known = new Set(["@mikro/scene", "@mikro/tabledataset"]);

describe("asStructures", () => {
  it("makes every object that is a structure of the service a reference too", () => {
    const data = { scenes: [{ __typename: "Scene", id: "7", createdThrough: { __typename: "Task", id: "3", tables: [{ __typename: "TableDataset", id: 9 }] } }] };
    expect(asStructures(data, "mikro", known)).toEqual({
      scenes: [
        {
          __typename: "Scene",
          id: "7",
          object: "7",
          __identifier: "@mikro/scene",
          createdThrough: { __typename: "Task", id: "3", tables: [{ __typename: "TableDataset", id: 9, object: "9", __identifier: "@mikro/tabledataset" }] },
        },
      ],
    });
  });

  it("leaves an object with an object field of its own as it is", () => {
    const data = { __typename: "Scene", id: "7", object: "mine" };
    expect(asStructures(data, "mikro", known)).toEqual(data);
  });
});
