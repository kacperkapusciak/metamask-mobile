// Ported from tests/smoke-appium/accounts/create-new-wallet.spec.ts
import { test } from '../../support/test.ts';
import { SmokeAccounts } from '../../../tags.js';
import { loginAndOpenAccountList } from '../../../flows/wallet.flow.js';
import { createNewWalletAndBackupSrp } from '../../../flows/accounts.flow.js';
import FixtureBuilder from '../../../framework/fixtures/FixtureBuilder.js';
import { withFixtures } from '../../../framework/fixtures/FixtureHelper.js';
import WalletView from '../../../page-objects/wallet/WalletView.js';

// Account indexes are per-wallet, so the newly created wallet's first account
// is named "Account 1".
const NEW_WALLET_ACCOUNT_NAME = 'Account 1';

test.describe(SmokeAccounts('Create a new wallet'), () => {
  test('backs up the SRP of a newly created wallet', async ({
    driver: _driver,
    currentDeviceDetails,
  }) => {
    await withFixtures(
      {
        fixture: new FixtureBuilder()
          .withImportedHdKeyringAndTwoDefaultAccountsOneImportedHdAccountKeyringController()
          .build(),
        restartDevice: true,
        currentDeviceDetails,
      },
      async () => {
        await loginAndOpenAccountList({ scenarioType: 'e2e' });
        await createNewWalletAndBackupSrp();

        await WalletView.checkActiveAccount(NEW_WALLET_ACCOUNT_NAME, 15_000);
      },
    );
  });
});
