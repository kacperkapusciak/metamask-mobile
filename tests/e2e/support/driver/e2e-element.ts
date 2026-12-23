import type { E2eDriver } from './e2e-driver.ts';
import {
  isEmptyRect,
  type NativeNode,
  type NativeTree,
  type Rect,
} from './native-tree.ts';

const DEFAULT_WAIT_MS = 5_000;
const POLL_MS = 200;

export const pause = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export interface WaitOptions {
  timeout?: number;
  interval?: number;
  reverse?: boolean;
  timeoutMsg?: string;
}

/**
 * A native element the page objects hold. It keeps the selector, not a handle,
 * and finds the node again for every read and action.
 */
export class E2eElement {
  constructor(
    private readonly driver: E2eDriver,
    readonly selector: string,
    private readonly position = 0,
    private readonly scope?: E2eElement,
  ) {}

  get elementId(): Promise<string | undefined> {
    return this.locate().then((node) => node && String(node.index));
  }

  $(selector: string): E2eElement {
    return new E2eElement(this.driver, selector, 0, this);
  }

  pick(tree: NativeTree): NativeNode | undefined {
    const scope = this.scope?.pick(tree);
    if (this.scope && !scope) return undefined;
    return tree.find(this.selector, scope)[this.position];
  }

  async locate(): Promise<NativeNode | undefined> {
    return this.pick(await this.driver.tree());
  }

  private async require(action: string): Promise<NativeNode> {
    const deadline =
      Date.now() + Math.max(this.driver.implicitWaitMs, DEFAULT_WAIT_MS);
    for (;;) {
      const node = await this.locate();
      if (node) return node;
      if (Date.now() >= deadline) {
        throw new Error(
          `Can't call ${action} on element with selector "${this.selector}" because element wasn't found`,
        );
      }
      await pause(POLL_MS);
    }
  }

  async isExisting(): Promise<boolean> {
    const deadline = Date.now() + this.driver.implicitWaitMs;
    for (;;) {
      if (await this.locate()) return true;
      if (Date.now() >= deadline) return false;
      await pause(POLL_MS);
    }
  }

  async isDisplayed(): Promise<boolean> {
    const node = await this.locate();
    return node !== undefined && this.driver.isVisible(node);
  }

  async isEnabled(): Promise<boolean> {
    return (await this.require('isEnabled')).attributes.enabled === 'true';
  }

  async isClickable(): Promise<boolean> {
    const node = await this.locate();
    return (
      node !== undefined &&
      this.driver.isVisible(node) &&
      node.attributes.enabled === 'true'
    );
  }

  async getAttribute(name: string): Promise<string | null> {
    const { attributes } = await this.require('getAttribute');
    return attributes[name] ?? null;
  }

  async getText(): Promise<string> {
    const { attributes } = await this.require('getText');
    return attributes.value ?? attributes.label ?? '';
  }

  /** Waits for an animation to end: callers turn the rect into a touch point. */
  async getElementRect(): Promise<Rect> {
    let { rect } = await this.require('getElementRect');
    for (let checks = 0; checks < 15; checks++) {
      await pause(100);
      const next = (await this.locate())?.rect;
      if (!next || (next.x === rect.x && next.y === rect.y)) break;
      rect = next;
    }
    return rect;
  }

  async getLocation(): Promise<{ x: number; y: number }> {
    const { x, y } = await this.getElementRect();
    return { x, y };
  }

  async getSize(): Promise<{ width: number; height: number }> {
    const { width, height } = await this.getElementRect();
    return { width, height };
  }

  async waitForDisplayed(options: WaitOptions = {}): Promise<true> {
    return this.waitFor(() => this.isDisplayed(), 'displayed', options);
  }

  async waitForEnabled(options: WaitOptions = {}): Promise<true> {
    return this.waitFor(
      async () => (await this.locate())?.attributes.enabled === 'true',
      'enabled',
      options,
    );
  }

  async waitForExist(options: WaitOptions = {}): Promise<true> {
    return this.waitFor(
      async () => (await this.locate()) !== undefined,
      'existing',
      options,
    );
  }

  private async waitFor(
    check: () => Promise<boolean>,
    state: string,
    {
      timeout = DEFAULT_WAIT_MS,
      interval = POLL_MS,
      reverse = false,
      timeoutMsg,
    }: WaitOptions,
  ): Promise<true> {
    const deadline = Date.now() + timeout;
    for (;;) {
      if ((await check()) !== reverse) return true;
      if (Date.now() >= deadline) {
        throw new Error(
          timeoutMsg ??
            `element ("${this.selector}") still ${reverse ? '' : 'not '}${state} after ${timeout}ms`,
        );
      }
      await pause(interval);
    }
  }

  async click(): Promise<void> {
    await this.require('click');
    await this.driver.tapElement(this);
  }

  async touchAction(
    actions: { action: string; x?: number; y?: number }[],
  ): Promise<void> {
    const { rect } = await this.require('touchAction');
    for (const { action, x = 0, y = 0 } of actions) {
      if (action !== 'tap') {
        throw new Error(`Unsupported touchAction: ${action}`);
      }
      await this.driver.tapPoint({ x: rect.x + x, y: rect.y + y });
    }
  }

  async setValue(text: string | number): Promise<void> {
    await this.require('setValue');
    await this.driver.fillElement(this, String(text));
  }

  async addValue(text: string | number): Promise<void> {
    await this.require('addValue');
    await this.driver.typeInElement(this, String(text));
  }

  async clearValue(): Promise<void> {
    await this.require('clearValue');
    await this.driver.fillElement(this, '');
  }

  async scrollIntoView(
    options: {
      direction?: 'up' | 'down' | 'left' | 'right';
      maxScrolls?: number;
      percent?: number;
      duration?: number;
      scrollableElement?: E2eElement;
      from?: { x: number; y: number };
      to?: { x: number; y: number };
    } = {},
  ): Promise<void> {
    const { maxScrolls = 10, direction = 'up' } = options;
    for (let scrolls = 0; ; scrolls++) {
      if (await this.isDisplayed()) {
        if (scrolls > 0) await this.getElementRect();
        return;
      }
      if (scrolls === maxScrolls) break;
      await this.driver.swipe({ ...options, direction });
    }
    throw new Error(
      `Element "${this.selector}" not found within scroll limit of ${maxScrolls} scrolls by scrolling "${direction}"`,
    );
  }
}

export const hasVisibleArea = (node: NativeNode): boolean =>
  !isEmptyRect(node.visibleRect);
