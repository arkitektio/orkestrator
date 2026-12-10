import {
  Kind,
  parse,
  print,
  visit,
  type ConstValueNode,
  type DocumentNode,
  type OperationDefinitionNode,
  type TypeNode,
} from "graphql";

/**
 * A query with its variables written into it: what "Copy as code" copies, so
 * the text runs on its own, exactly as the page asked it.
 *
 * A value's literal depends on its type: an enum is bare (`VOLUME`), a string
 * quoted (`"VOLUME"`). The app carries no schema at runtime, so the types are
 * asked of the service itself (`loadInputTypes`), and only the input types the
 * operation's variables reach.
 */

/** A type as introspection writes it: wrappers around a named type. */
export type TypeRef = {
  kind: string;
  name?: string | null;
  ofType?: TypeRef | null;
};

/** What a named input type is: its kind, and for an input object its fields. */
export type InputTypeInfo = {
  kind: string;
  inputFields?: { name: string; type: TypeRef }[] | null;
};

export type InputTypes = Record<string, InputTypeInfo>;

const TYPE_REF = `kind name ofType { kind name ofType { kind name ofType { kind name ofType { kind name ofType { kind name } } } } }`;

/** One request for a handful of named types, each under its own alias. */
const typesQuery = (names: string[]) =>
  parse(
    `query CopyAsCodeTypes { ${names
      .map((name, index) => `t${index}: __type(name: ${JSON.stringify(name)}) { kind inputFields { name type { ${TYPE_REF} } } }`)
      .join(" ")} }`,
  );

const namedOf = (type: TypeRef): string | null | undefined => (type.ofType ? namedOf(type.ofType) : type.name);

const namedOfNode = (type: TypeNode): string => (type.kind === Kind.NAMED_TYPE ? type.name.value : namedOfNode(type.type));

const operationOf = (document: DocumentNode) =>
  document.definitions.find((definition): definition is OperationDefinitionNode => definition.kind === Kind.OPERATION_DEFINITION);

/**
 * The input types an operation's variables reach, asked of the service level
 * by level (an input object's fields name the next ones). `ask` runs one query
 * and returns its data.
 */
export const loadInputTypes = async (
  document: DocumentNode,
  ask: (query: DocumentNode) => Promise<Record<string, InputTypeInfo | null> | undefined>,
): Promise<InputTypes> => {
  const types: InputTypes = {};
  let pending = [...new Set((operationOf(document)?.variableDefinitions ?? []).map((definition) => namedOfNode(definition.type)))];
  while (pending.length) {
    const data = (await ask(typesQuery(pending))) ?? {};
    const next = new Set<string>();
    pending.forEach((name, index) => {
      const info = data[`t${index}`];
      types[name] = info ?? { kind: "UNKNOWN" };
      for (const field of info?.inputFields ?? []) {
        const fieldType = namedOf(field.type);
        if (fieldType && !(fieldType in types) && !pending.includes(fieldType)) next.add(fieldType);
      }
    });
    pending = [...next];
  }
  return types;
};

const typeRefOfNode = (type: TypeNode, types: InputTypes): TypeRef => {
  if (type.kind === Kind.NON_NULL_TYPE) return { kind: "NON_NULL", ofType: typeRefOfNode(type.type, types) };
  if (type.kind === Kind.LIST_TYPE) return { kind: "LIST", ofType: typeRefOfNode(type.type, types) };
  return { kind: types[type.name.value]?.kind ?? "UNKNOWN", name: type.name.value };
};

/** A value with no type to go by (a JSON scalar, a field the service did not name). */
const untyped = (value: unknown): ConstValueNode => {
  if (value === null || value === undefined) return { kind: Kind.NULL };
  if (Array.isArray(value)) return { kind: Kind.LIST, values: value.map(untyped) };
  if (typeof value === "boolean") return { kind: Kind.BOOLEAN, value };
  if (typeof value === "number") return Number.isInteger(value) ? { kind: Kind.INT, value: String(value) } : { kind: Kind.FLOAT, value: String(value) };
  if (value instanceof Date) return { kind: Kind.STRING, value: value.toISOString() };
  if (typeof value === "object")
    return {
      kind: Kind.OBJECT,
      fields: Object.entries(value as Record<string, unknown>)
        .filter(([, field]) => field !== undefined)
        .map(([name, field]) => ({ kind: Kind.OBJECT_FIELD, name: { kind: Kind.NAME, value: name }, value: untyped(field) })),
    };
  return { kind: Kind.STRING, value: String(value) };
};

/** A JS value as the GraphQL literal of `type`. */
export const valueToAst = (value: unknown, type: TypeRef | undefined, types: InputTypes): ConstValueNode => {
  if (value === null || value === undefined) return { kind: Kind.NULL };
  if (!type) return untyped(value);
  if (type.kind === "NON_NULL") return valueToAst(value, type.ofType ?? undefined, types);
  if (type.kind === "LIST") {
    // A single value where a list goes is a list of one, as input coercion reads it.
    const items = Array.isArray(value) ? value : [value];
    return { kind: Kind.LIST, values: items.map((item) => valueToAst(item, type.ofType ?? undefined, types)) };
  }
  const info = type.name ? types[type.name] : undefined;
  const kind = info?.kind ?? type.kind;
  if (kind === "ENUM") return { kind: Kind.ENUM, value: String(value) };
  if (kind === "INPUT_OBJECT" && value && typeof value === "object" && !Array.isArray(value)) {
    const fields = new Map((info?.inputFields ?? []).map((field) => [field.name, field.type]));
    return {
      kind: Kind.OBJECT,
      fields: Object.entries(value as Record<string, unknown>)
        .filter(([, field]) => field !== undefined)
        .map(([name, field]) => ({
          kind: Kind.OBJECT_FIELD,
          name: { kind: Kind.NAME, value: name },
          value: valueToAst(field, fields.get(name), types),
        })),
    };
  }
  if (type.name === "Float" && typeof value === "number") return { kind: Kind.FLOAT, value: String(value) };
  return untyped(value);
};

/**
 * The operation with every variable replaced by its value, and no variable
 * definitions left. An argument (or input field) whose variable has no value
 * is dropped, as the server would read it when the variable is left out.
 */
export const inlineVariables = (
  document: DocumentNode,
  variables: Record<string, unknown> = {},
  types: InputTypes = {},
): string => {
  const definitions = new Map(
    (operationOf(document)?.variableDefinitions ?? []).map((definition) => [
      definition.variable.name.value,
      typeRefOfNode(definition.type, types),
    ]),
  );
  const missing = (name: string) => variables[name] === undefined;
  const inlined = visit(document, {
    OperationDefinition: (node) => ({ ...node, variableDefinitions: [] }),
    Argument: (node) => (node.value.kind === Kind.VARIABLE && missing(node.value.name.value) ? null : undefined),
    ObjectField: (node) => (node.value.kind === Kind.VARIABLE && missing(node.value.name.value) ? null : undefined),
    Variable: (node) => valueToAst(variables[node.name.value], definitions.get(node.name.value), types),
  });
  return print(inlined).trim();
};

/**
 * The query as a Python string: a triple-quoted `query = """…"""`. Backslashes
 * and a `"""` inside (a string value holding one) are escaped, so Python reads
 * back exactly the GraphQL text.
 */
export const asPythonString = (graphql: string): string =>
  `query = """\n${graphql.replace(/\\/g, "\\\\").replace(/"""/g, '\\"\\"\\"')}\n"""\n`;
