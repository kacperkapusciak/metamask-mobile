import { execFile } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Device } from '@e2e-dev/mobile';
import { expect, type Screen } from 'e2e';
import { E2eElement, hasVisibleArea, pause } from './e2e-element.ts';
import {
  NativeTree,
  type NativeNode,
  type Rect,
  type SnapshotNode,
} from './native-tree.ts';
import { WebElement, WebInspector } from './webview.ts';

const exec = promisify(execFile);
const NATIVE_APP = 'NATIVE_APP';
const WEBVIEW_PREFIX = 'WEBVIEW_';
const APP_STATE = { notRunning: 1, background: 3, foreground: 4 };

interface Point {
  x: number;
  y: number;
}
type Direction = 'up' | 'down' | 'left' | 'right';

export interface DriverOptions {
  device: Device;
  screen: Screen;
  bundleId: string;
  platformVersion: string;
  viewport: { width: number; height: number };
}

const RUNNER_BUSY = /still finishing a (previous )?command/;

const TEXT_INPUTS = new Set([
  'XCUIElementTypeTextField',
  'XCUIElementTypeSecureTextField',
  'XCUIElementTypeSearchField',
  'XCUIElementTypeTextView',
]);

// The Appium sessions run with `autoAcceptAlerts`. WebDriverAgent looks for an
// alert every two seconds, so tests can still read one before it goes.
const AUTO_ACCEPT_MS = 2_000;

const isAlert = (node: NativeNode): boolean =>
  node.attributes.type === 'XCUIElementTypeAlert';

const isTextInput = (node: NativeNode): boolean =>
  TEXT_INPUTS.has(node.attributes.type ?? '');

const contains = (outer: Rect, inner: Rect): boolean =>
  inner.x >= outer.x - 1 &&
  inner.y >= outer.y - 1 &&
  inner.x + inner.width <= outer.x + outer.width + 1 &&
  inner.y + inner.height <= outer.y + outer.height + 1;

/**
 * The part of the WebdriverIO browser API that `tests/framework` calls,
 * carried out by e2e's `device` and `screen`. It replaces the Appium session,
 * so page objects, flows and helpers run unedited on both runners.
 */
export class E2eDriver {
  implicitWaitMs = 3_500;
  readonly sessionId: string;
  readonly isIOS = true;
  readonly isAndroid = false;
  readonly isMobile = true;
  readonly capabilities: Record<string, string>;
  private readonly web: WebInspector;
  private context = NATIVE_APP;
  private appState = APP_STATE.foreground;
  private alertSince: number | undefined;

  constructor(private readonly options: DriverOptions) {
    const { deviceId, deviceName } = options.device.unstable_raw;
    this.sessionId = `e2e-${deviceId}`;
    this.capabilities = {
      platformName: 'iOS',
      platformVersion: options.platformVersion,
      deviceName,
      udid: deviceId,
      bundleId: options.bundleId,
    };
    this.web = new WebInspector(
      deviceId,
      options.bundleId,
      options.platformVersion,
    );
  }

  get isNativeContext(): boolean {
    return this.context === NATIVE_APP;
  }

  // Reading the screen

  private async capture(): Promise<NativeTree> {
    const { client } = this.options.device.unstable_raw;
    const { nodes } = await client.capture.snapshot({ raw: true });
    return new NativeTree(nodes as SnapshotNode[]);
  }

  async tree(): Promise<NativeTree> {
    for (let attempt = 0; ; attempt++) {
      if (attempt === 8) throw new Error('An alert stays on the screen');
      try {
        const tree = await this.capture();
        if (!tree.nodes.some(isAlert)) {
          this.alertSince = undefined;
          return tree;
        }
        this.alertSince ??= Date.now();
        if (Date.now() - this.alertSince < AUTO_ACCEPT_MS) return tree;
        this.alertSince = undefined;
        await this.options.device.alert('accept');
        await expect
          .poll(async () => (await this.capture()).nodes.some(isAlert), {
            timeout: 5_000,
          })
          .toBe(false);
      } catch (error) {
        if (attempt >= 2) throw error;
        await pause(500);
      }
    }
  }

  isVisible(node: NativeNode): boolean {
    return hasVisibleArea(node);
  }

  $(selector: string): E2eElement {
    return this.isNativeContext
      ? new E2eElement(this, selector)
      : (new WebElement(this.web, selector) as unknown as E2eElement);
  }

  async $$(selector: string): Promise<E2eElement[]> {
    if (!this.isNativeContext) {
      const count = await this.web.evaluate<number>(
        /^\(?\.?\//.test(selector)
          ? `document.evaluate(${JSON.stringify(selector)}, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null).snapshotLength`
          : `document.querySelectorAll(${JSON.stringify(selector)}).length`,
      );
      return Array.from(
        { length: count },
        (_, index) =>
          new WebElement(this.web, selector, index) as unknown as E2eElement,
      );
    }
    const deadline = Date.now() + this.implicitWaitMs;
    for (;;) {
      const { length } = (await this.tree()).find(selector);
      if (length > 0 || Date.now() >= deadline) {
        return Array.from(
          { length },
          (_, index) => new E2eElement(this, selector, index),
        );
      }
      await pause(200);
    }
  }

  async getPageSource(): Promise<string> {
    return this.isNativeContext
      ? (await this.tree()).toXml()
      : this.web.evaluate<string>('document.documentElement.outerHTML');
  }

  async getWindowSize(): Promise<{ width: number; height: number }> {
    return this.options.viewport;
  }

  async takeScreenshot(): Promise<string> {
    const file = path.join(tmpdir(), `${this.sessionId}-${Date.now()}.png`);
    await exec('xcrun', [
      'simctl',
      'io',
      this.options.device.unstable_raw.deviceId,
      'screenshot',
      file,
    ]);
    try {
      return await readFile(file, 'base64');
    } finally {
      await rm(file, { force: true });
    }
  }

  async getTitle(): Promise<string> {
    return this.web.evaluate<string>('document.title');
  }

  async setTimeout({ implicit }: { implicit?: number }): Promise<void> {
    if (implicit !== undefined) this.implicitWaitMs = implicit;
  }

  async updateSettings(): Promise<void> {
    // Snapshot depth limits are a WebDriverAgent setting.
  }

  // Touch

  async tapPoint({ x, y }: Point): Promise<void> {
    const { width, height } = this.options.viewport;
    const point = {
      x: Math.min(Math.max(Math.round(x), 0), width - 1),
      y: Math.min(Math.max(Math.round(y), 0), height - 1),
    };
    const deadline = Date.now() + 60_000;
    for (;;) {
      try {
        return await this.options.screen.tapAt(point);
      } catch (error) {
        // The runner refuses the touch while an earlier capture of a long web
        // page overruns, so nothing was tapped yet.
        if (!RUNNER_BUSY.test(String(error)) || Date.now() >= deadline) {
          throw error;
        }
        await pause(2_000);
      }
    }
  }

  /** Taps the middle of the part that shows, scrolling to it first as XCUITest does. */
  async tapElement(element: E2eElement): Promise<void> {
    const node = await this.reveal(element);
    const { x, y, width, height } = node.visibleRect;
    await this.tapPoint({ x: x + width / 2, y: y + height / 2 });
  }

  private async reveal(element: E2eElement): Promise<NativeNode> {
    let node = await element.locate();
    if (element.selector.startsWith('//XCUIElementTypeKeyboard')) {
      // The keys are in the tree before the keyboard has slid in.
      await expect
        .poll(
          async () => {
            node = await element.locate();
            return node !== undefined && this.isVisible(node);
          },
          { timeout: 10_000 },
        )
        .toBe(true);
    }
    for (let scrolls = 0; node && !this.isVisible(node); scrolls++) {
      const { width, height } = this.options.viewport;
      const { rect } = node;
      if (scrolls === 5 || rect.width < 1 || rect.height < 1) break;
      const direction: Direction =
        rect.y >= height * 0.8
          ? 'up'
          : rect.y + rect.height <= height * 0.2
            ? 'down'
            : rect.x >= width / 2
              ? 'left'
              : 'right';
      await this.swipe({ direction, percent: 0.5 });
      node = await this.settled(element, node);
    }
    if (!node || !this.isVisible(node)) {
      throw new Error(`Element "${element.selector}" is not on the screen`);
    }
    return this.settled(element, node);
  }

  /** Waits for a moving element to stop, for the idle wait XCUITest does before a touch. */
  private async settled(
    element: E2eElement,
    node: NativeNode,
  ): Promise<NativeNode> {
    let last = node;
    for (let checks = 0; checks < 20; checks++) {
      await pause(150);
      const next = await element.locate();
      if (!next) continue;
      const still = (['x', 'y', 'width', 'height'] as const).every(
        (key) => Math.abs(next.rect[key] - last.rect[key]) < 1,
      );
      last = next;
      if (still) break;
    }
    return last;
  }

  async swipe({
    direction = 'up',
    duration = 1_500,
    percent = 0.95,
    from,
    to,
    scrollableElement,
  }: {
    direction?: Direction;
    duration?: number;
    percent?: number;
    from?: Point;
    to?: Point;
    scrollableElement?: E2eElement;
  } = {}): Promise<void> {
    const given = [from?.x, from?.y, to?.x, to?.y].every(Number.isFinite);
    let start = from as Point;
    let end = to as Point;
    if (!given) {
      const area = scrollableElement
        ? await scrollableElement.getElementRect()
        : { x: 0, y: 0, ...this.options.viewport };
      const midX = area.x + area.width / 2;
      const midY = area.y + area.height / 2;
      const insetX = (area.width * (1 - percent)) / 2;
      const insetY = (area.height * (1 - percent)) / 2;
      const top = { x: midX, y: area.y + insetY };
      const bottom = { x: midX, y: area.y + area.height - insetY };
      const left = { x: area.x + insetX, y: midY };
      const right = { x: area.x + area.width - insetX, y: midY };
      [start, end] = {
        up: [bottom, top],
        down: [top, bottom],
        left: [right, left],
        right: [left, right],
      }[direction];
    }
    await this.drag(start, end, duration);
  }

  private async drag(start: Point, end: Point, duration: number) {
    const { width, height } = this.options.viewport;
    const clamp = ({ x, y }: Point) => ({
      x: Math.min(Math.max(Math.round(x), 1), width - 1),
      y: Math.min(Math.max(Math.round(y), 1), height - 1),
    });
    await this.options.screen.swipe({
      from: clamp(start),
      to: clamp(end),
      duration: Math.min(Math.max(Math.round(duration), 16), 10_000),
    });
  }

  /** W3C pointer actions, for the one-finger press, hold and move sequences used here. */
  action(kind: string, _options?: unknown) {
    if (kind !== 'pointer') throw new Error(`Unsupported action: ${kind}`);
    const steps: { type: string; point?: Point; ms?: number }[] = [];
    const add = (step: (typeof steps)[number]) => {
      steps.push(step);
      return builder;
    };
    const builder = {
      move: (target: Partial<Point> & { duration?: number }) =>
        add({
          type: 'move',
          point: { x: target.x ?? 0, y: target.y ?? 0 },
          ms: target.duration,
        }),
      down: () => add({ type: 'down' }),
      pause: (ms: number) => add({ type: 'pause', ms }),
      up: () => add({ type: 'up' }),
      perform: () => this.perform(steps),
    };
    return builder;
  }

  private async perform(
    steps: { type: string; point?: Point; ms?: number }[],
  ): Promise<void> {
    let position: Point = { x: 0, y: 0 };
    let pressed: Point | undefined;
    let held = 0;
    let moving = 0;
    for (const { type, point, ms = 0 } of steps) {
      if (type === 'down') {
        pressed = position;
        held = 0;
        moving = 0;
      } else if (type === 'move' && point) {
        position = point;
        if (pressed) moving += ms;
      } else if (type === 'pause') {
        if (pressed) held += ms;
        else await pause(ms);
      } else if (type === 'up' && pressed) {
        const moved =
          Math.abs(position.x - pressed.x) + Math.abs(position.y - pressed.y);
        if (moved > 2) {
          await this.drag(pressed, position, moving || 300);
        } else if (held >= 400) {
          await this.options.device.unstable_raw.client.interactions.longPress({
            x: Math.round(pressed.x),
            y: Math.round(pressed.y),
            durationMs: held,
          });
        } else {
          await this.tapPoint(pressed);
        }
        pressed = undefined;
      }
    }
  }

  // Keyboard

  async fillElement(element: E2eElement, text: string): Promise<void> {
    const input = await this.textInputOf(element);
    if (!input) {
      // The app's accessibility tree hides the input inside a labelled parent.
      const typed = (await element.locate())?.attributes.value ?? '';
      await this.pressDelete(typed.length);
      if (text) await this.typeText(text);
      return;
    }
    const { x, y, width, height } = input.visibleRect;
    const point = {
      x: Math.round(x + width / 2),
      y: Math.round(y + height / 2),
    };
    const { client } = this.options.device.unstable_raw;
    if (/\s$/.test(text)) {
      // The seed phrase field moves on at a space, so `fill` cannot read it back.
      await this.tapPoint(point);
      await this.waitForKeyboard();
      await this.typeText(text);
      return;
    }
    await client.interactions.fill({ ...point, text });
  }

  /** The text input an element is or holds. Tapping the element may bring it up. */
  private async textInputOf(
    element: E2eElement,
  ): Promise<NativeNode | undefined> {
    const node = await this.reveal(element);
    if (isTextInput(node)) return node;
    const inside = (outer: NativeNode, tree: NativeTree) =>
      tree.nodes.find(
        (item) =>
          isTextInput(item) &&
          this.isVisible(item) &&
          contains(outer.rect, item.rect),
      );
    const input = inside(node, await this.tree());
    if (input) return input;
    await this.tapElement(element);
    await this.waitForKeyboard();
    const tree = await this.tree();
    const now = element.pick(tree);
    return now && inside(now, tree);
  }

  private async waitForKeyboard(): Promise<void> {
    await expect
      .poll(() => this.isKeyboardShown(), { timeout: 5_000 })
      .toBe(true);
  }

  private async pressDelete(times: number): Promise<void> {
    const key = (await this.tree()).find(
      "//XCUIElementTypeKeyboard//XCUIElementTypeKey[@name='delete']",
    )[0];
    if (!key) return;
    const { x, y, width, height } = key.rect;
    for (let i = 0; i < times; i++) {
      await this.tapPoint({ x: x + width / 2, y: y + height / 2 });
    }
  }

  async typeInElement(element: E2eElement, text: string): Promise<void> {
    if (!(await this.isKeyboardShown())) {
      await this.tapElement(element);
      await this.waitForKeyboard();
    }
    await this.typeText(text);
  }

  private async typeText(text: string): Promise<void> {
    await this.options.device.unstable_raw.client.interactions.type({ text });
  }

  async keys(keys: string | string[]): Promise<void> {
    await this.typeText([keys].flat().join(''));
  }

  async isKeyboardShown(): Promise<boolean> {
    return (await this.tree()).keyboardTop !== undefined;
  }

  /** Presses the keyboard's done key, which is how WebDriverAgent hides it on an iPhone. */
  async hideKeyboard(): Promise<void> {
    if (!(await this.isKeyboardShown())) return;
    const done = new E2eElement(
      this,
      "//XCUIElementTypeKeyboard//*[@name='done' or @label='done']",
    );
    if (!(await done.isDisplayed())) {
      throw new Error('The keyboard has no done key to hide it with');
    }
    await this.tapElement(done);
    const deadline = Date.now() + 2_000;
    while ((await this.isKeyboardShown()) && Date.now() < deadline) {
      await pause(100);
    }
  }

  // App

  async back(): Promise<void> {
    await this.options.device.back();
  }

  async activateApp(bundleId: string): Promise<void> {
    await this.options.device.openApp(bundleId);
    this.appState = APP_STATE.foreground;
  }

  async terminateApp(bundleId: string): Promise<void> {
    await this.web.disconnect();
    await exec('xcrun', [
      'simctl',
      'terminate',
      this.options.device.unstable_raw.deviceId,
      bundleId,
    ]).catch(() => undefined);
    this.appState = APP_STATE.notRunning;
  }

  async setGeoLocation(location: {
    latitude: number | string;
    longitude: number | string;
  }): Promise<void> {
    await this.options.device.setLocation({
      latitude: Number(location.latitude),
      longitude: Number(location.longitude),
    });
  }

  // Web views

  async getContexts(): Promise<
    { id: string; url?: string; title?: string; bundleId?: string }[]
  > {
    const pages = await this.web.pages();
    return [
      { id: NATIVE_APP },
      ...pages.map(({ id, url, title }) => ({
        id: `${WEBVIEW_PREFIX}${id}`,
        url,
        title,
        bundleId: this.options.bundleId,
      })),
    ];
  }

  async switchContext(
    target: string | { url?: RegExp | string; title?: RegExp | string },
  ): Promise<void> {
    if (typeof target === 'string') {
      if (target !== NATIVE_APP) {
        await this.web.select(target.slice(WEBVIEW_PREFIX.length));
        await this.web.settle();
      }
      this.context = target;
      return;
    }
    const matches = (actual = '', wanted?: RegExp | string) =>
      wanted === undefined ||
      (typeof wanted === 'string'
        ? actual.includes(wanted)
        : wanted.test(actual));
    const deadline = Date.now() + 15_000;
    for (;;) {
      const found = (await this.getContexts()).find(
        ({ id, url, title }) =>
          id !== NATIVE_APP &&
          matches(url, target.url) &&
          matches(title, target.title),
      );
      if (found) {
        await this.switchContext(found.id);
        return;
      }
      if (Date.now() >= deadline) {
        throw new Error(`No web view matches ${String(target.url)}`);
      }
      await pause(500);
    }
  }

  // Scripts

  async executeScript(script: string, args: unknown[] = []): Promise<unknown> {
    return this.execute(script, ...args);
  }

  async execute(
    script: string | ((...args: never[]) => unknown),
    ...args: unknown[]
  ): Promise<unknown> {
    if (typeof script === 'string' && script.startsWith('mobile: ')) {
      return this.command(
        script.slice('mobile: '.length),
        (args[0] ?? {}) as Record<string, unknown>,
      );
    }
    const body =
      typeof script === 'string' ? `function () { ${script} }` : String(script);
    return this.web.evaluate(`(${body}).apply(null, ${JSON.stringify(args)})`);
  }

  private async command(
    name: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    const { device, bundleId } = this.options;
    switch (name) {
      case 'launchApp':
        await this.web.disconnect();
        this.context = NATIVE_APP;
        await device.openApp(String(args.bundleId ?? bundleId), {
          relaunch: true,
          launchArguments: (args.arguments ?? []) as string[],
        });
        this.appState = APP_STATE.foreground;
        return undefined;
      case 'activateApp':
        return this.activateApp(String(args.appId ?? args.bundleId));
      case 'queryAppState':
        return this.appState;
      case 'deepLink':
        return device.openLink(String(args.url));
      case 'pressButton':
        if (args.name !== 'home') break;
        await device.home();
        this.appState = APP_STATE.background;
        return undefined;
      case 'backgroundApp':
        await device.home();
        await pause(Number(args.seconds) * 1_000);
        return this.activateApp(bundleId);
      case 'hideKeyboard':
        return this.hideKeyboard();
      case 'alert':
        return this.alert(args);
      default:
    }
    throw new Error(`Unsupported command: mobile: ${name}`);
  }

  private async alert(args: Record<string, unknown>): Promise<unknown> {
    if (args.action !== 'getButtons') {
      return this.options.device.alert(
        args.action === 'dismiss' ? 'dismiss' : 'accept',
      );
    }
    const alert = '//XCUIElementTypeAlert//XCUIElementTypeButton';
    return (await this.tree())
      .find(alert)
      .map((node) => node.attributes.label ?? node.attributes.name);
  }

  async dispose(): Promise<void> {
    await this.web.disconnect();
  }
}
