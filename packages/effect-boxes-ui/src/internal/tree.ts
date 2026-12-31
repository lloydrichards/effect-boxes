/** @internal */
import { Array as Arr, Result } from "effect";
import type * as Terminal from "effect/Terminal";
import type { Renderer as UI } from "effect/ui";
import * as Box from "effect-boxes/Box";
import type { Content } from "../Types.js";
import {
  arrange,
  Decoration,
  FlexLayout,
  GridLayout,
  Value,
} from "./layout.js";

class Node {
  parent: Node | undefined;
  readonly children: Array<Node> = [];
  events: UI.Events | undefined;
  focused = false;
  value: Value | undefined;
  layout: FlexLayout | GridLayout | undefined;
  decoration: Decoration | undefined;

  constructor(
    readonly tag: string,
    public text = ""
  ) {}
}

// A broken link is a renderer invariant violation. Check both ends of a move
// before updating either collection, including moves within one parent.
const indexOf = (parent: Node, node: Node): number => {
  const index = parent.children.indexOf(node);
  if (index < 0 || node.parent !== parent)
    throw new Error("Missing child reference");
  return index;
};

const detach = (node: Node): number | undefined => {
  const parent = node.parent;
  if (!parent) return undefined;

  const index = indexOf(parent, node);
  parent.children.splice(index, 1);
  node.parent = undefined;
  return index;
};

const insertBefore = (
  parent: Node,
  node: Node,
  ref: Node | undefined
): void => {
  const index = ref ? indexOf(parent, ref) : parent.children.length;
  if (node === ref) return;

  for (
    let ancestor: Node | undefined = parent;
    ancestor;
    ancestor = ancestor.parent
  ) {
    if (ancestor === node) throw new Error("Cannot insert a node under itself");
  }

  const sameParent = node.parent === parent;
  const previous = detach(node);
  const shiftsLeft = sameParent && previous !== undefined && previous < index;
  parent.children.splice(shiftsLeft ? index - 1 : index, 0, node);
  node.parent = parent;
};

interface Projection {
  readonly content: Content;
  readonly focus: Node | undefined;
}

// Empty raw text holds a reconciliation slot. An explicit h.text.value("")
// still occupies a cell and takes part in layout.
const visibleChildren = (node: Node): ReadonlyArray<Node> =>
  Arr.filter(
    node.children,
    (child) => child.tag !== "#text" || child.text !== ""
  );

const projectGroup = (
  node: Node,
  tag: "row" | "column" | "grid",
  children: ReadonlyArray<Node>
): Result.Result<Projection, Error> => {
  const cells: Array<Box.Box<unknown>> = [];
  let focus = node.focused ? node : undefined;

  for (const child of children) {
    const result = project(child);
    if (Result.isFailure(result)) return Result.fail(result.failure);

    const projected = result.success;
    if (!Box.isBox(projected.content))
      return Result.fail(new Error("A Stack must be the sole root"));
    if (focus && projected.focus)
      return Result.fail(new Error("Multiple keyboard targets"));

    focus ??= projected.focus;
    cells.push(projected.content);
  }

  return Result.map(arrange(cells, tag, node.layout), (content) => ({
    content: node.decoration?.apply(content) ?? content,
    focus,
  }));
};

const project = (node: Node): Result.Result<Projection, Error> => {
  const focus = node.focused ? node : undefined;
  switch (node.tag) {
    case "#text":
      return Result.succeed({ content: Box.text(node.text), focus });
    case "text":
    case "box":
    case "stack":
      return node.value
        ? Result.succeed({ content: node.value.content, focus })
        : Result.fail(new Error(`Missing ${node.tag} value`));
    case "row":
    case "column":
    case "grid":
      return projectGroup(node, node.tag, visibleChildren(node));
    default:
      return Result.fail(new Error(`Unknown terminal element ${node.tag}`));
  }
};

const projectRoot = (container: Node): Result.Result<Projection, Error> => {
  const children = visibleChildren(container);
  const root = children[0];
  // A single root can be a flat Stack. Multiple roots form an implicit column.
  const result =
    root && children.length === 1
      ? project(root)
      : projectGroup(container, "column", children);

  return Result.map(result, ({ content, focus }) => ({
    content,
    focus: focus ?? root,
  }));
};

interface Tree {
  readonly host: UI.Host<Node>;
  readonly container: Node;
  readonly key: (input: Terminal.UserInput) => void;
}

/** @internal */
export const makeTree = (
  onCommit: (content: Content) => void,
  onFailure: (cause: unknown) => void
): Tree => {
  const container = new Node("root");
  let target: Node | undefined;
  let closing = false;

  const host: UI.Host<Node> = {
    elements: ["boxes"],
    controlled: new Set(),
    runsMounts: false,
    createElement: (tag) => new Node(tag),
    createText: (text) => new Node("#text", text),
    setText(node, text) {
      node.text = text;
    },
    setAttr() {},
    setProp(node, name, value) {
      switch (name) {
        case "focused":
          node.focused = value === true;
          break;
        case "value":
          node.value = value instanceof Value ? value : undefined;
          break;
        case "decoration":
          node.decoration = value instanceof Decoration ? value : undefined;
          break;
        case "layout":
          node.layout =
            value instanceof FlexLayout || value instanceof GridLayout
              ? value
              : undefined;
          break;
      }
    },
    setEvents(node, handlers, dispatch, options) {
      node.events = { handlers, dispatch, options };
    },
    insertBefore,
    remove: detach,
    parentOf: (node) => node.parent,
    nextOf: (node) => node.parent?.children[indexOf(node.parent, node) + 1],
    unmounting() {
      closing = true;
      target = undefined;
    },
    commit() {
      if (closing) return;
      // User decorators and the commit callback may throw. Never expose a
      // partially projected focus or dispatch another key after a failure.
      let failure: unknown;
      try {
        const result = projectRoot(container);
        if (Result.isSuccess(result)) {
          target = result.success.focus;
          onCommit(result.success.content);
          return;
        }
        failure = result.failure;
      } catch (cause) {
        failure = cause;
      }
      target = undefined;
      onFailure(failure);
    },
  };

  return {
    container,
    host,
    key(input) {
      for (let node = target; node; node = node.parent) {
        const events = node.events;
        if (events?.handlers.key !== undefined) {
          events.dispatch("key", events.handlers.key, input);
          return;
        }
      }
    },
  };
};
