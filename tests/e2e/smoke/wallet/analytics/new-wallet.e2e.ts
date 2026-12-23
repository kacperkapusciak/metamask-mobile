// Ported from tests/smoke-appium/wallet/analytics/new-wallet.spec.ts
import { test } from '../../../support/test.ts';
import { SmokeWalletPlatform } from '../../../../tags.js';
import { CreateNewWallet } from '../../../../flows/wallet.flow.js';
import { withFixtures } from '../../../../framework/fixtures/FixtureHelper.js';
import FixtureBuilder from '../../../../framework/fixtures/FixtureBuilder.js';
import {
  newWalletWithMetricsOptInExpectations,
  newWalletMetricsOptOutExpectations,
} from '../../../../helpers/analytics/expectations/new-wallet.analytics.js';
import { E2E_WALLET_SETUP_ATTRIBUTION_FIELDS } from '../../../../helpers/analytics/walletSetupAttributionE2eConstants.js';
import { withStrictWalletSetupAttributionMatch } from '../../../../helpers/analytics/withStrictWalletSetupAttributionMatch.js';

test.describe(SmokeWalletPlatform('Analytics during new wallet flow'), () => {
  test('tracks analytics events during new wallet flow', async ({
    driver: _driver,
    currentDeviceDetails,
  }) => {
    await withFixtures(
      {
        fixture: new FixtureBuilder().withOnboardingFixture().build(),
        restartDevice: true,
        currentDeviceDetails,
        analyticsExpectations: newWalletWithMetricsOptInExpectations,
      },
      async () => {
        await CreateNewWallet();
      },
    );
  });

  test('Wallet Setup Completed includes persisted UTM and attribution_id when marketing is on', async ({
    driver: _driver,
    currentDeviceDetails,
  }) => {
    await withFixtures(
      {
        fixture: new FixtureBuilder()
          .withOnboardingFixture()
          .withWalletSetupAttributionForE2e(E2E_WALLET_SETUP_ATTRIBUTION_FIELDS)
          .build(),
        restartDevice: true,
        currentDeviceDetails,
        analyticsExpectations: withStrictWalletSetupAttributionMatch(
          newWalletWithMetricsOptInExpectations,
        ),
      },
      async () => {
        await CreateNewWallet({ optInToMarketing: true });
      },
    );
  });

  test('does not track analytics events when opt-in to metrics is off', async ({
    driver: _driver,
    currentDeviceDetails,
  }) => {
    await withFixtures(
      {
        fixture: new FixtureBuilder().withOnboardingFixture().build(),
        restartDevice: true,
        currentDeviceDetails,
        analyticsExpectations: newWalletMetricsOptOutExpectations,
      },
      async () => {
        await CreateNewWallet({
          optInToMetrics: false,
        });
      },
    );
  });
});
