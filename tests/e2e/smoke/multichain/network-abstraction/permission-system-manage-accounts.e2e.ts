// Ported from tests/smoke-appium/multichain/network-abstraction/permission-system-manage-accounts.spec.ts
import { test } from '../../../support/test.ts';
import { SmokeNetworkAbstractions } from '../../../../tags.js';
import { loginToAppPlaywright } from '../../../../flows/wallet.flow.js';
import {
  navigateToBrowserView,
  waitForTestDappToLoad,
} from '../../../../flows/browser.flow.js';
import { withFixtures } from '../../../../framework/fixtures/FixtureHelper.js';
import FixtureBuilder from '../../../../framework/fixtures/FixtureBuilder.js';
import { DappVariants } from '../../../../framework/Constants.js';
import Browser from '../../../../page-objects/Browser/BrowserView.js';
import ConnectedAccountsModal from '../../../../page-objects/Browser/ConnectedAccountsModal.js';
import AccountListBottomSheet from '../../../../page-objects/wallet/AccountListBottomSheet.js';

/**
 * Account-connect half of the old "manages permissions for multiple accounts
 * and networks" case. Own file so the iOS device pool can run it beside the
 * chain-edit spec instead of serializing a ~300s body on one worker.
 * Timeout stays 360s.
 */
test.describe(
  SmokeNetworkAbstractions('Chain Permission Management'),
  { timeout: 360_000 },
  () => {
    test('connects multiple accounts to the dapp', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withFixtures(
        {
          dapps: [{ dappVariant: DappVariants.TEST_DAPP }],
          fixture: new FixtureBuilder()
            .withPermissionControllerConnectedToTestDapp()
            .build(),
          restartDevice: true,
          currentDeviceDetails,
        },
        async () => {
          await loginToAppPlaywright({ scenarioType: 'e2e' });
          await navigateToBrowserView();

          await Browser.navigateToTestDApp();
          await waitForTestDappToLoad();
          await ConnectedAccountsModal.openFromBrowser();
          await ConnectedAccountsModal.expectConnectedAccountDisplayed(
            'Account 1',
          );

          await ConnectedAccountsModal.tapAccountListBottomSheet();
          await AccountListBottomSheet.addAccountAndExpectVisibleV2(
            'Account 2',
          );

          await AccountListBottomSheet.tapAccountByNameV2('Account 2');
          await AccountListBottomSheet.tapConnectAccountsButton();

          await ConnectedAccountsModal.expectConnectedAccountsDisplayed([
            'Account 1',
            'Account 2',
          ]);

          // Update on Edit accounts returns to the connected accounts summary
          // (MultichainAccountPermissionsScreens.Connected). These Account 3
          // steps are the only ones that would leave that summary, so the
          // assertion below still runs on the open summary.
          // TODO(MUL-2542): re-enable Account 3 once multichain-account-service create timeouts are fixed
          // await ConnectedAccountsModal.tapAccountListBottomSheet();
          // await AccountListBottomSheet.addAccountAndExpectVisibleV2(
          //   'Account 3',
          // );
          //
          // await AccountListBottomSheet.tapAccountByNameV2('Account 3');
          // await AccountListBottomSheet.tapConnectAccountsButton();

          await ConnectedAccountsModal.expectConnectedAccountsDisplayed([
            'Account 1',
            'Account 2' /* , 'Account 3' */,
          ]);
        },
      );
    });
  },
);
