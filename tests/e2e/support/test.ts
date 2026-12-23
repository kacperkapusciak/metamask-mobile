import { test as base } from '@e2e-dev/mobile';
import { setDeviceInfo } from '../../framework/DeviceInfoCache.ts';
import type { CurrentDeviceDetails } from '../../framework/fixtures/playwright/types.ts';
import { E2eDriver } from './driver/e2e-driver.ts';
import {
  APP_BUNDLE_ID,
  keepSoftwareKeyboard,
  platformVersionOf,
  workerIndexOf,
} from './devices.ts';

export type { CurrentDeviceDetails };

/**
 * `driver` is the e2e-backed stand-in for the Appium session, and
 * `currentDeviceDetails` names the simulator this worker drives.
 */
export const test = base.extend<
  { currentDeviceDetails: CurrentDeviceDetails },
  { driver: E2eDriver }
>({
  driver: [
    async ({ device, screen }, use) => {
      const { deviceId, deviceName } = device.unstable_raw;
      process.env.IOS_SIMULATOR_UDID = deviceId;
      process.env.E2E_WORKER_INDEX = String(workerIndexOf(deviceName));
      await keepSoftwareKeyboard(deviceId);
      // A worker that replaces another finds the device session closed.
      await device.openApp(APP_BUNDLE_ID);
      const viewport = await device.viewport();
      const platformVersion = await platformVersionOf(deviceId);
      setDeviceInfo('ios', viewport, platformVersion);
      const driver = new E2eDriver({
        device,
        screen,
        bundleId: APP_BUNDLE_ID,
        platformVersion,
        viewport,
      });
      globalThis.driver = driver as never;
      await use(driver);
      await driver.dispose();
    },
    { scope: 'worker', auto: true },
  ],
  currentDeviceDetails: async ({ device }, use) => {
    const { deviceId, deviceName } = device.unstable_raw;
    await use({
      platform: 'ios',
      deviceName,
      udid: deviceId,
      appId: APP_BUNDLE_ID,
      isBrowserstack: false,
      isRemoteCloud: false,
    });
  },
});
