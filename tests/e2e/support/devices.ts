import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

export const APP_BUNDLE_ID = 'io.metamask.MetaMask';

/** Simulators to run on, one worker each: `E2E_IOS_DEVICES="iPhone 17,iPhone 17 Pro"`. */
export const DEVICES = (process.env.E2E_IOS_DEVICES ?? 'iPhone 17')
  .split(',')
  .map((name) => name.trim())
  .filter(Boolean);

export const workerIndexOf = (deviceName: string): number =>
  Math.max(DEVICES.indexOf(deviceName), 0) +
  Number(process.env.E2E_WORKER_OFFSET ?? 0);

export async function platformVersionOf(udid: string): Promise<string> {
  const { stdout } = await promisify(execFile)('xcrun', [
    'simctl',
    'getenv',
    udid,
    'SIMULATOR_RUNTIME_VERSION',
  ]);
  return stdout.trim();
}

/**
 * Keeps the software keyboard on screen when iOS believes a hardware one is
 * attached, which Appium also sets for each session.
 */
export async function keepSoftwareKeyboard(udid: string): Promise<void> {
  await promisify(execFile)('xcrun', [
    'simctl',
    'spawn',
    udid,
    'defaults',
    'write',
    'com.apple.keyboard.preferences',
    'AutomaticMinimizationEnabled',
    '-bool',
    'false',
  ]);
}
