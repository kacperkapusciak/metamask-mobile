// Ported from tests/smoke-appium/snaps/test-snap-cronjob.spec.ts
import { test } from '../../support/test.ts';
import { SmokeSnaps } from '../../../tags.js';
import { Assertions } from '../../../framework/index.js';
import TestSnaps from '../../../page-objects/Browser/TestSnaps.js';
import { loginAndOpenTestSnaps } from '../../../flows/snaps.flow.js';
import { withSnapsFixtures } from '../../../smoke-appium/snaps/helpers/snap-smoke.helpers.js';

test.describe(SmokeSnaps('Cronjob Snap Tests'), () => {
  test('can connect to the Cronjob Snap which triggers a dialog', async ({
    driver: _driver,
    currentDeviceDetails,
  }) => {
    await withSnapsFixtures(currentDeviceDetails, {}, async () => {
      await loginAndOpenTestSnaps();
      await TestSnaps.installSnap('connectCronjobSnapButton');
      await Assertions.expectTextDisplayed(
        'This dialog was triggered by a cronjob.',
        { timeout: 30_000 },
      );
    });
  });
});
