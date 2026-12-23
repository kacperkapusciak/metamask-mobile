import { DOMImplementation } from '@xmldom/xmldom';
import xpath from 'xpath';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The fields this suite reads from an agent-device snapshot node. */
export interface SnapshotNode {
  index: number;
  parentIndex?: number;
  type?: string;
  role?: string;
  label?: string;
  value?: string;
  identifier?: string;
  rect?: Rect;
  enabled?: boolean;
  hittable?: boolean;
}

export interface NativeNode {
  index: number;
  parent?: NativeNode;
  attributes: Record<string, string>;
  rect: Rect;
  /** The part of `rect` left after every clipping ancestor and the screen. */
  visibleRect: Rect;
  source: SnapshotNode;
}

const NO_SIZE = { width: 0, height: 0 };
const EMPTY: Rect = { x: 0, y: 0, width: 0, height: 0 };
const CLIPPING_TYPES = new Set([
  'Application',
  'Window',
  'ScrollView',
  'Table',
  'CollectionView',
  'WebView',
]);

export function intersect(a: Rect, b: Rect): Rect {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  return right <= x || bottom <= y
    ? { x, y, width: 0, height: 0 }
    : { x, y, width: right - x, height: bottom - y };
}

export const isEmptyRect = (rect: Rect): boolean =>
  rect.width < 1 || rect.height < 1;

/**
 * One capture of the iOS accessibility hierarchy, exposed with the attribute
 * names XCUITest uses (`name`, `label`, `value`, `type`, `visible`), so the
 * page objects' accessibility ids, XPath and predicates select what they did.
 */
export class NativeTree {
  readonly nodes: NativeNode[] = [];
  private document: ReturnType<DOMImplementation['createDocument']> | undefined;

  /** Top edge of the software keyboard, when one is up. */
  readonly keyboardTop: number | undefined;

  private readonly covered: ReadonlySet<number>;

  constructor(captured: readonly SnapshotNode[]) {
    const source = withoutCopiedLabels(captured);
    const keyboard = keyboardOf(source);
    this.keyboardTop = keyboard?.top;
    const byIndex = new Map<number, NativeNode>();
    const clips = new Map<number, Rect>();
    const covered = coveredByModal(source);
    this.covered = covered;
    for (const item of source) {
      if (item.parentIndex !== undefined && covered.has(item.parentIndex)) {
        covered.add(item.index);
      }
      const parent =
        item.parentIndex === undefined
          ? undefined
          : byIndex.get(item.parentIndex);
      if (parent && repeatsParentText(item, parent)) {
        byIndex.set(item.index, parent);
        continue;
      }
      const rect = item.rect ?? EMPTY;
      const clip = parent ? clips.get(parent.index) : undefined;
      const shown = clip ? intersect(rect, clip) : rect;
      const uncovered = covered.has(item.index)
        ? { ...shown, ...NO_SIZE }
        : shown;
      const visibleRect =
        keyboard && !keyboard.nodes.has(item.index)
          ? intersect(uncovered, { ...shown, y: 0, height: keyboard.top })
          : uncovered;
      const node: NativeNode = {
        index: item.index,
        parent,
        rect,
        visibleRect,
        source: item,
        attributes: toAttributes(item, rect, visibleRect),
      };
      byIndex.set(item.index, node);
      clips.set(
        item.index,
        CLIPPING_TYPES.has(item.type ?? '') || !clip ? shown : clip,
      );
      this.nodes.push(node);
    }
  }

  /** Matches in document order, those behind a presented screen last. */
  find(selector: string, scope?: NativeNode): NativeNode[] {
    const found = this.query(selector, scope);
    return [
      ...found.filter(({ index }) => !this.covered.has(index)),
      ...found.filter(({ index }) => this.covered.has(index)),
    ];
  }

  private query(selector: string, scope?: NativeNode): NativeNode[] {
    if (selector.startsWith('~')) {
      const name = selector.slice(1);
      return this.nodes.filter((node) => node.attributes.name === name);
    }
    const predicate = selector.match(/^-ios predicate string:([\s\S]*)$/);
    if (predicate) {
      const test = compilePredicate(predicate[1]);
      return this.nodes.filter((node) => test(node.attributes));
    }
    if (/^[(./]/.test(selector) && !/^\.[A-Za-z]/.test(selector)) {
      return this.byXPath(selector, scope);
    }
    if (/^\.XCUIElementType/.test(selector)) {
      return this.nodes.filter(
        (node) => node.attributes.type === selector.slice(1),
      );
    }
    throw new Error(`Unsupported native selector: ${selector}`);
  }

  /** What the screen shows, to tell whether it still changes. */
  get fingerprint(): string {
    return this.nodes
      .map(({ attributes: { type, name, label, value, x, y } }) =>
        [type, name, label, value, x, y].join(),
      )
      .join('\n');
  }

  toXml(): string {
    return this.dom().toString();
  }

  private byXPath(expression: string, scope?: NativeNode): NativeNode[] {
    const document = this.dom();
    const context = scope
      ? (xpath.select1(
          `//*[@e2e-index="${scope.index}"]`,
          document as never,
        ) as Node)
      : (document as never);
    const found = xpath.select(expression, context as never) as Element[];
    const byIndex = new Map(this.nodes.map((node) => [node.index, node]));
    return found.flatMap((element) => {
      const node = byIndex.get(Number(element.getAttribute?.('e2e-index')));
      return node ? [node] : [];
    });
  }

  private dom() {
    if (this.document) {
      return this.document;
    }
    const document = new DOMImplementation().createDocument(
      null,
      'AppiumAUT',
      null,
    );
    const elements = new Map<number, unknown>();
    for (const node of this.nodes) {
      const element = document.createElement(node.attributes.type);
      for (const [name, value] of Object.entries(node.attributes)) {
        element.setAttribute(name, value);
      }
      element.setAttribute('e2e-index', String(node.index));
      const parent = (node.parent && elements.get(node.parent.index)) as
        | typeof element
        | undefined;
      (parent ?? document.documentElement)?.appendChild(element);
      elements.set(node.index, element);
    }
    this.document = document;
    return document;
  }
}

const PLAIN_VIEWS = new Set(['Other', 'ScrollView']);

/**
 * Over a web page the capture comes from XCTest, which copies a control's
 * label onto the plain views around it. A tap on such a view would miss the
 * control, so only the innermost node, and views with a test id, keep it.
 */
function withoutCopiedLabels(
  source: readonly SnapshotNode[],
): readonly SnapshotNode[] {
  if (source.some(({ role }) => role)) return source;
  const byIndex = new Map(source.map((item) => [item.index, item]));
  const copies = new Set<number>();
  for (const { label, parentIndex } of source) {
    if (!label) continue;
    let above = byIndex.get(parentIndex ?? -1);
    while (above) {
      if (
        above.label === label &&
        !above.identifier &&
        PLAIN_VIEWS.has(above.type ?? '')
      ) {
        copies.add(above.index);
      }
      above = byIndex.get(above.parentIndex ?? -1);
    }
  }
  return source.map((item) =>
    copies.has(item.index) ? { ...item, label: undefined } : item,
  );
}

/** A React Native text view reports its string twice. XCUITest lists it once. */
const repeatsParentText = (item: SnapshotNode, { source }: NativeNode) =>
  item.type === 'StaticText' &&
  source.type === 'StaticText' &&
  item.label === source.label;

/**
 * UIKit puts each presented screen in its own transition view, and XCUITest
 * reports only what is in the front one as visible.
 */
function coveredByModal(source: readonly SnapshotNode[]): Set<number> {
  const front = new Map<number, number>();
  const covered = new Set<number>();
  for (const { index, parentIndex, role } of source) {
    if (role !== 'UITransitionView' || parentIndex === undefined) continue;
    const behind = front.get(parentIndex);
    if (behind !== undefined) covered.add(behind);
    front.set(parentIndex, index);
  }
  return covered;
}

const KEYBOARD_ROOTS = new Set(['Window', 'Application']);

/** The keyboard's top edge and every node of the window that draws it. */
function keyboardOf(
  source: readonly SnapshotNode[],
): { top: number; nodes: Set<number> } | undefined {
  const byIndex = new Map(source.map((item) => [item.index, item]));
  const screen = source[0]?.rect;
  const keyboard = source.find(
    ({ type, rect }) =>
      type === 'Keyboard' &&
      rect &&
      screen &&
      !isEmptyRect(intersect(rect, screen)),
  );
  if (!keyboard?.rect) return undefined;
  const rootOf = (item: SnapshotNode): number => {
    let current = item;
    while (
      current.parentIndex !== undefined &&
      !KEYBOARD_ROOTS.has(current.type ?? '')
    ) {
      const parent = byIndex.get(current.parentIndex);
      if (!parent) break;
      current = parent;
    }
    return current.index;
  };
  const root = rootOf(keyboard);
  const nodes = new Set(
    source.filter((item) => rootOf(item) === root).map(({ index }) => index),
  );
  const bar = source.find(
    ({ identifier, rect }) =>
      identifier === 'SystemInputAssistantView' && rect && rect.height > 0,
  );
  return { top: Math.min(keyboard.rect.y, bar?.rect?.y ?? Infinity), nodes };
}

// XML cannot carry most control characters.
const clean = (value: string): string =>
  // eslint-disable-next-line no-control-regex
  value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

function toAttributes(
  item: SnapshotNode,
  rect: Rect,
  visibleRect: Rect,
): Record<string, string> {
  const type = `XCUIElementType${(item.type ?? 'Other').replace(/\W/g, '') || 'Other'}`;
  const attributes: Record<string, string> = {
    type,
    enabled: String(item.enabled ?? true),
    visible: String(!isEmptyRect(visibleRect)),
    accessible: String(Boolean(item.label)),
    x: String(rect.x),
    y: String(rect.y),
    width: String(rect.width),
    height: String(rect.height),
  };
  const name = item.identifier || item.label;
  const value =
    item.value ??
    (type === 'XCUIElementTypeStaticText' ? item.label : undefined);
  if (name) attributes.name = clean(name);
  if (item.label) attributes.label = clean(item.label);
  if (value) attributes.value = clean(value);
  return attributes;
}

type Predicate = (attributes: Record<string, string>) => boolean;

/** The NSPredicate subset the page objects use. */
export function compilePredicate(source: string): Predicate {
  const tokens =
    source.match(
      /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\(|\)|==|!=|\[c\]|[A-Za-z_]+|\d+/g,
    ) ?? [];
  let position = 0;
  const peek = () => tokens[position]?.toUpperCase();
  const next = () => tokens[position++];

  const parseOr = (): Predicate => {
    let left = parseAnd();
    while (peek() === 'OR') {
      next();
      const [a, b] = [left, parseAnd()];
      left = (attributes) => a(attributes) || b(attributes);
    }
    return left;
  };
  const parseAnd = (): Predicate => {
    let left = parseUnary();
    while (peek() === 'AND') {
      next();
      const [a, b] = [left, parseUnary()];
      left = (attributes) => a(attributes) && b(attributes);
    }
    return left;
  };
  const parseUnary = (): Predicate => {
    if (peek() === 'NOT') {
      next();
      const inner = parseUnary();
      return (attributes) => !inner(attributes);
    }
    if (peek() === '(') {
      next();
      const inner = parseOr();
      if (next() !== ')') throw new Error(`Unbalanced predicate: ${source}`);
      return inner;
    }
    return parseComparison();
  };
  const parseComparison = (): Predicate => {
    const attribute = next();
    const operator = next()?.toUpperCase();
    const ignoreCase = peek() === '[C]';
    if (ignoreCase) next();
    const raw = next();
    if (!attribute || !operator || raw === undefined) {
      throw new Error(`Unsupported predicate: ${source}`);
    }
    const quoted = /^["']/.test(raw);
    const expected = quoted ? raw.slice(1, -1).replace(/\\(.)/g, '$1') : raw;
    const fold = (value: string) => (ignoreCase ? value.toLowerCase() : value);
    const read = (attributes: Record<string, string>) => {
      const value = attributes[attribute];
      if (quoted || value === undefined) return value;
      return value === 'true' ? '1' : value === 'false' ? '0' : value;
    };
    const wanted = fold(
      !quoted && /^(true|yes)$/i.test(expected)
        ? '1'
        : !quoted && /^(false|no)$/i.test(expected)
          ? '0'
          : expected,
    );
    const compare =
      (check: (actual: string) => boolean): Predicate =>
      (attributes) => {
        const actual = read(attributes);
        return actual !== undefined && check(fold(actual));
      };
    switch (operator) {
      case '==':
        return compare((actual) => actual === wanted);
      case '!=':
        return (attributes) => fold(read(attributes) ?? '') !== wanted;
      case 'CONTAINS':
        return compare((actual) => actual.includes(wanted));
      case 'BEGINSWITH':
        return compare((actual) => actual.startsWith(wanted));
      case 'ENDSWITH':
        return compare((actual) => actual.endsWith(wanted));
      case 'MATCHES': {
        const inline = expected.startsWith('(?i)');
        const pattern = new RegExp(
          `^(?:${inline ? expected.slice(4) : expected})$`,
          inline || ignoreCase ? 'is' : 's',
        );
        return (attributes) => {
          const actual = read(attributes);
          return actual !== undefined && pattern.test(actual);
        };
      }
      default:
        throw new Error(
          `Unsupported predicate operator ${operator}: ${source}`,
        );
    }
  };

  const result = parseOr();
  if (position !== tokens.length) {
    throw new Error(`Unsupported predicate: ${source}`);
  }
  return result;
}
