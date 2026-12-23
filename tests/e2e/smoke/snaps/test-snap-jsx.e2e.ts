// Ported from tests/smoke-appium/snaps/test-snap-jsx.spec.ts
import { test } from '../../support/test.ts';
import { SmokeSnaps } from '../../../tags.js';
import Assertions from '../../../framework/Assertions.js';
import TestSnaps from '../../../page-objects/Browser/TestSnaps.js';
import { loginAndOpenTestSnaps } from '../../../flows/snaps.flow.js';
import { withSnapsFixtures } from '../../../smoke-appium/snaps/helpers/snap-smoke.helpers.js';

test.describe(
  SmokeSnaps('JSX Snap Tests'),
  { serial: true, timeout: 240_000 },
  () => {
    // Android install allows 60s per sheet. Login plus three sheets exceeds 150s.

    test('can connect to the JSX Snap', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withSnapsFixtures(
        currentDeviceDetails,
        { restartDevice: true },
        async () => {
          await loginAndOpenTestSnaps();
          await TestSnaps.installSnap('connectJsx');
        },
      );
    });

    test('displays a modifiable JSX interface', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withSnapsFixtures(
        currentDeviceDetails,
        { restartDevice: false },
        async () => {
          await TestSnaps.tapButton('displayJsxButton');
          await Assertions.expectElementToBeVisible(
            TestSnaps.jsxCountElement('0'),
          );
          await TestSnaps.tapJsxIncrementButton();
          await Assertions.expectElementToBeVisible(
            TestSnaps.jsxCountElement('1'),
          );
        },
      );
    });
  },
);
