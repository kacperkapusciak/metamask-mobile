// Ported from tests/smoke-appium/snaps/test-snap-installed.spec.ts
import { test } from '../../support/test.ts';
import { SmokeSnaps } from '../../../tags.js';
import TestSnaps from '../../../page-objects/Browser/TestSnaps.js';
import { loginAndOpenTestSnaps } from '../../../flows/snaps.flow.js';
import { withSnapsFixtures } from '../../../smoke-appium/snaps/helpers/snap-smoke.helpers.js';

test.describe(
  SmokeSnaps('Installed Snap Tests'),
  { serial: true, timeout: 240_000 },
  () => {
    // Serial: later cases reuse the installed Snap / Appium session from the connect test.
    // Android install allows 60s per sheet. Login plus three sheets exceeds 150s.

    test('connects to the snap and displays the installed snaps', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withSnapsFixtures(
        currentDeviceDetails,
        { restartDevice: true },
        async () => {
          await loginAndOpenTestSnaps();
          await TestSnaps.installSnap('connectErrorSnapButton');
          await TestSnaps.checkInstalledSnaps(
            'npm:@metamask/preinstalled-example-snap, npm:@metamask/error-example-snap',
          );
        },
      );
    });

    test('can throw an error', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withSnapsFixtures(
        currentDeviceDetails,
        { restartDevice: false },
        async () => {
          await TestSnaps.tapButton('sendErrorButton');
          await TestSnaps.checkResultSpan('errorResultSpan', '"Hello, world!"');
        },
      );
    });
  },
);
