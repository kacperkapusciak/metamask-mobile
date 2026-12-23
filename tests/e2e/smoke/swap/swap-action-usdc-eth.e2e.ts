// Ported from tests/smoke-appium/swap/swap-action-usdc-eth.spec.ts
import { test } from '../../support/test.ts';
import { withFixtures } from '../../../framework/fixtures/FixtureHelper.js';
import Assertions from '../../../framework/Assertions.js';
import WalletView from '../../../page-objects/wallet/WalletView.js';
import ActivitiesView from '../../../page-objects/Transactions/ActivitiesView.js';
import { SmokeSwap } from '../../../tags.js';
import {
  submitSwapUnifiedUI,
  checkSwapActivity,
} from '../../../helpers/swap/swap-unified-ui.js';
import { loginToAppPlaywright } from '../../../flows/wallet.flow.js';
import {
  buildSwapFixture,
  ANVIL_WITH_TOKENS_OPTIONS,
  swapTestSpecificMock,
} from '../../../helpers/swap/swap-action-smoke.helpers.js';

test.describe(
  SmokeSwap('Swap from Actions - USDC to ETH'),
  { timeout: 240_000 },
  () => {
    test('swaps USDC->ETH', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withFixtures(
        {
          fixture: buildSwapFixture,
          localNodeOptions: ANVIL_WITH_TOKENS_OPTIONS,
          testSpecificMock: swapTestSpecificMock,
          restartDevice: true,
          skipReactNativeReload: true,
          currentDeviceDetails,
        },
        async () => {
          await loginToAppPlaywright({ scenarioType: 'e2e' });
          await WalletView.tapWalletSwapButton();

          await submitSwapUnifiedUI('100', 'USDC', 'ETH', '0x1');
          await checkSwapActivity('USDC', 'ETH');
          await Assertions.expectElementToBeVisible(
            ActivitiesView.swappedActivityTitle,
            {
              timeout: 60000,
              description: 'Activity row reports the swap as completed',
            },
          );
        },
      );
    });
  },
);
