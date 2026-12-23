// Ported from tests/smoke-appium/snaps/test-snap-client-status.spec.ts
import { test } from '../../support/test.ts';
import { SmokeSnaps } from '../../../tags.js';
import TestSnaps from '../../../page-objects/Browser/TestSnaps.js';
import sdkPackageJson from '@metamask/snaps-sdk/package.json';
import packageJson from '../../../../package.json';
import { loginAndOpenTestSnaps } from '../../../flows/snaps.flow.js';
import { withSnapsFixtures } from '../../../smoke-appium/snaps/helpers/snap-smoke.helpers.js';

// TODO: Re-introduce locked-client status when we can interact with snaps while locked
// (the client must be unlocked to interact with the Snap).
test.describe(
  SmokeSnaps('Client Status Snap Tests'),
  { serial: true, timeout: 240_000 },
  () => {
    // Serial: later cases reuse the installed Snap / Appium session from the connect test.
    // Android install allows 60s per sheet. Login plus three sheets exceeds 150s.

    test('connects to the Client Status Snap', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withSnapsFixtures(
        currentDeviceDetails,
        { restartDevice: true },
        async () => {
          await loginAndOpenTestSnaps();
          await TestSnaps.installSnap('connectClientStatusSnapButton');
        },
      );
    });

    test('returns the client status', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withSnapsFixtures(
        currentDeviceDetails,
        { restartDevice: false },
        async () => {
          await TestSnaps.tapButton('sendClientStatusButton');
          await TestSnaps.checkClientStatus({
            locked: false,
            active: true,
            clientVersion: packageJson.version,
            platformVersion: sdkPackageJson.version,
          });
        },
      );
    });
  },
);
