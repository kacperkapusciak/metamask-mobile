// Ported from tests/smoke-appium/snaps/test-snap-image.spec.ts
import { test } from '../../support/test.ts';
import { SmokeSnaps } from '../../../tags.js';
import TestSnaps from '../../../page-objects/Browser/TestSnaps.js';
import { loginAndOpenTestSnaps } from '../../../flows/snaps.flow.js';
import { withSnapsFixtures } from '../../../smoke-appium/snaps/helpers/snap-smoke.helpers.js';

test.describe(
  SmokeSnaps('Image Snap Tests'),
  { serial: true, timeout: 240_000 },
  () => {
    // Android install allows 60s per sheet. Login plus three sheets exceeds 150s.

    test('can connect to the Image Snap', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withSnapsFixtures(
        currentDeviceDetails,
        { restartDevice: true },
        async () => {
          await loginAndOpenTestSnaps();
          await TestSnaps.installSnap('connectImageButton');
        },
      );
    });

    test('can display SVGs', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withSnapsFixtures(
        currentDeviceDetails,
        { restartDevice: false },
        async () => {
          await TestSnaps.tapButton('showSVGImage');
          await TestSnaps.expectSnapUiImageVisible({
            description: 'Snap UI SVG image (snaps-ui-image)',
          });
          await TestSnaps.tapOkButton();
        },
      );
    });

    test('can display PNGs', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withSnapsFixtures(
        currentDeviceDetails,
        { restartDevice: false },
        async () => {
          await TestSnaps.tapButton('showPNGImage');
          await TestSnaps.expectSnapUiImageVisible({
            description: 'Snap UI PNG image (snaps-ui-image)',
          });
        },
      );
    });
  },
);
