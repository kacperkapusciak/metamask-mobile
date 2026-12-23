// Ported from tests/smoke-appium/snaps/test-snap-get-preferences.spec.ts
import { test } from '../../support/test.ts';
import { SmokeSnaps } from '../../../tags.js';
import FixtureBuilder from '../../../framework/fixtures/FixtureBuilder.js';
import TestSnaps from '../../../page-objects/Browser/TestSnaps.js';
import { loginAndOpenTestSnaps } from '../../../flows/snaps.flow.js';
import { withSnapsFixtures } from '../../../smoke-appium/snaps/helpers/snap-smoke.helpers.js';

test.describe(SmokeSnaps('Get Preferences Snap Tests'), () => {
  test('gets the client preferences', async ({
    driver: _driver,
    currentDeviceDetails,
  }) => {
    await withSnapsFixtures(
      currentDeviceDetails,
      {
        fixture: new FixtureBuilder()
          .withPreferencesController({
            privacyMode: true,
            showTestNetworks: true,
          })
          .build(),
      },
      async () => {
        await loginAndOpenTestSnaps();
        await TestSnaps.installSnap('connectGetPreferencesButton');
        await TestSnaps.tapButton('getPreferencesButton');
        // Locale varies locally; CI emulators are en-US.
        await TestSnaps.checkResultJsonExcluding(
          'preferencesResultSpan',
          process.env.CI ? [] : ['locale'],
          {
            ...(process.env.CI ? { locale: 'en-US' } : {}),
            currency: 'usd',
            hideBalances: true,
            useSecurityAlerts: true,
            simulateOnChainActions: true,
            useTokenDetection: true,
            batchCheckBalances: true,
            displayNftMedia: true,
            useNftDetection: true,
            useExternalPricingData: true,
            showTestnets: true,
          },
        );
      },
    );
  });
});
