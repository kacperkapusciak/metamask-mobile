import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createRemoteDebugger } from 'appium-remote-debugger';
import type { Rect } from './native-tree.ts';
import type { WaitOptions } from './e2e-element.ts';

const exec = promisify(execFile);
const DEFAULT_WAIT_MS = 5_000;
const EXECUTE_TIMEOUT_MS = 15_000;
const POLL_MS = 250;

type RemoteDebugger = ReturnType<typeof createRemoteDebugger>;

export interface WebPage {
  id: string;
  url: string;
  title: string;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const quiet = Object.fromEntries(
  ['debug', 'info', 'warn', 'error', 'silly', 'verbose', 'http'].map(
    (level) => [level, () => undefined],
  ),
);

/**
 * Reads and drives the pages inside the app's WKWebViews through the
 * simulator's Web Inspector socket. The accessibility tree e2e reads has no
 * HTML ids, which is how the dapp page objects find everything.
 */
export class WebInspector {
  private debugger: RemoteDebugger | undefined;
  private selected: string | undefined;

  constructor(
    private readonly udid: string,
    private readonly bundleId: string,
    private readonly platformVersion: string,
  ) {}

  private async connect(): Promise<RemoteDebugger> {
    if (this.debugger?.isConnected) return this.debugger;
    const { stdout } = await exec('xcrun', [
      'simctl',
      'getenv',
      this.udid,
      'RWI_LISTEN_SOCKET',
    ]);
    const client = createRemoteDebugger(
      {
        bundleId: this.bundleId,
        isSafari: false,
        platformVersion: this.platformVersion,
        socketPath: stdout.trim(),
        garbageCollectOnExecute: false,
        pageLoadStrategy: 'none',
        log: quiet as never,
      },
      false,
    );
    await client.connect(5_000);
    this.debugger = client;
    return client;
  }

  async pages(): Promise<WebPage[]> {
    const client = await this.connect();
    const pages = (await client.selectApp(null, 3, true)) as {
      id: string | number;
      url?: string;
      title?: string;
    }[];
    return pages.map(({ id, url = '', title = '' }) => ({
      id: String(id),
      url,
      title,
    }));
  }

  async select(page: string): Promise<void> {
    if (this.selected === page) return;
    const client = await this.connect();
    const at = page.lastIndexOf('.');
    await client.selectPage(
      page.slice(0, at),
      Number(page.slice(at + 1)),
      true,
    );
    this.selected = page;
  }

  /** Waits for a page that is still rendering, so an element found now stays. */
  async settle(): Promise<void> {
    const deadline = Date.now() + 3_000;
    let last: string | undefined;
    while (Date.now() < deadline) {
      const state = await this.evaluate<string>(
        "document.readyState + ' ' + document.getElementsByTagName('*').length",
      ).catch(() => '');
      if (state.startsWith('complete') && state === last) return;
      last = state;
      await pause(150);
    }
  }

  async evaluate<T>(source: string): Promise<T> {
    let result: unknown;
    try {
      result = await this.execute(
        `(() => { try { return '=' + JSON.stringify({ value: (${source}) }); } catch (error) { return '=' + JSON.stringify({ error: String(error && error.message || error) }); } })()`,
      );
    } catch (error) {
      // A reload can leave the debugger on a target that is gone. The next
      // call connects to the page again.
      const page = this.selected;
      await this.disconnect();
      if (page) await this.select(page);
      throw error;
    }
    // The debugger parses and unwraps JSON strings itself, hence the `=`.
    const parsed = JSON.parse(String(result).slice(1)) as {
      value: T;
      error?: string;
    };
    if (parsed.error !== undefined) throw new Error(parsed.error);
    return parsed.value;
  }

  private async execute(source: string): Promise<unknown> {
    const client = await this.connect();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        client.execute(source),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('The web page did not answer in time')),
            EXECUTE_TIMEOUT_MS,
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  async disconnect(): Promise<void> {
    const client = this.debugger;
    this.debugger = undefined;
    this.selected = undefined;
    await client?.disconnect().catch(() => undefined);
  }
}

/** A DOM element, found again by its selector for every call. */
export class WebElement {
  constructor(
    private readonly web: WebInspector,
    readonly selector: string,
    private readonly position = 0,
  ) {}

  private get finder(): string {
    const selector = JSON.stringify(this.selector);
    return /^\(?\.?\//.test(this.selector)
      ? `document.evaluate(${selector}, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null).snapshotItem(${this.position})`
      : `document.querySelectorAll(${selector})[${this.position}]`;
  }

  private async on<T>(action: string, body: string): Promise<T> {
    const deadline = Date.now() + DEFAULT_WAIT_MS;
    for (;;) {
      const result = await this.web.evaluate<{ found: boolean; value: T }>(
        `(() => { const el = ${this.finder}; return el ? { found: true, value: (() => { ${body} })() } : { found: false }; })()`,
      );
      if (result.found) return result.value;
      if (Date.now() >= deadline) {
        throw new Error(
          `Can't call ${action} on element with selector "${this.selector}" because element wasn't found`,
        );
      }
      await pause(POLL_MS);
    }
  }

  get elementId(): Promise<string | undefined> {
    return this.present().then((found) => (found ? this.selector : undefined));
  }

  private present(): Promise<boolean> {
    return this.web.evaluate<boolean>(`Boolean(${this.finder})`);
  }

  isExisting(): Promise<boolean> {
    return this.present();
  }

  isDisplayed(): Promise<boolean> {
    return this.web.evaluate<boolean>(
      `(() => { const el = ${this.finder}; if (!el) return false; const box = el.getBoundingClientRect(); const style = getComputedStyle(el); return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none'; })()`,
    );
  }

  isEnabled(): Promise<boolean> {
    return this.on('isEnabled', 'return !el.disabled;');
  }

  async isClickable(): Promise<boolean> {
    return (await this.isDisplayed()) && (await this.isEnabled());
  }

  getText(): Promise<string> {
    return this.on(
      'getText',
      "return (el.innerText ?? el.textContent ?? '').trim();",
    );
  }

  getAttribute(name: string): Promise<string | null> {
    return this.on(
      'getAttribute',
      `const name = ${JSON.stringify(name)}; const own = name === 'value' ? el.value : undefined; return own ?? el.getAttribute(name);`,
    );
  }

  getElementRect(): Promise<Rect> {
    return this.on(
      'getElementRect',
      'const { x, y, width, height } = el.getBoundingClientRect(); return { x, y, width, height };',
    );
  }

  async getLocation() {
    const { x, y } = await this.getElementRect();
    return { x, y };
  }

  async getSize() {
    const { width, height } = await this.getElementRect();
    return { width, height };
  }

  async click(): Promise<void> {
    await this.on(
      'click',
      "if (typeof el.focus === 'function') el.focus(); el.click(); return true;",
    );
  }

  private write(action: string, value: string): Promise<boolean> {
    return this.on(
      action,
      `el.focus?.();
       const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
       const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
       setter.call(el, ${value});
       el.dispatchEvent(new Event('input', { bubbles: true }));
       el.dispatchEvent(new Event('change', { bubbles: true }));
       return true;`,
    );
  }

  async setValue(text: string | number): Promise<void> {
    await this.write('setValue', JSON.stringify(String(text)));
  }

  async addValue(text: string | number): Promise<void> {
    await this.write('addValue', `el.value + ${JSON.stringify(String(text))}`);
  }

  async clearValue(): Promise<void> {
    await this.write('clearValue', "''");
  }

  async scrollIntoView(): Promise<void> {
    await this.on(
      'scrollIntoView',
      "el.scrollIntoView({ block: 'center' }); return true;",
    );
  }

  waitForDisplayed(options: WaitOptions = {}): Promise<true> {
    return this.waitFor(() => this.isDisplayed(), 'displayed', options);
  }

  waitForExist(options: WaitOptions = {}): Promise<true> {
    return this.waitFor(() => this.present(), 'existing', options);
  }

  waitForEnabled(options: WaitOptions = {}): Promise<true> {
    return this.waitFor(() => this.isEnabled(), 'enabled', options);
  }

  private async waitFor(
    check: () => Promise<boolean>,
    state: string,
    { timeout = DEFAULT_WAIT_MS, reverse = false, timeoutMsg }: WaitOptions,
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
      await pause(POLL_MS);
    }
  }
}
