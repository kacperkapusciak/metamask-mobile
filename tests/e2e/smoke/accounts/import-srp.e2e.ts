// Ported from tests/smoke-appium/accounts/import-srp.spec.ts
import { test } from '../../support/test.ts';
import { SmokeAccounts } from '../../../tags.js';
import { loginAndOpenAccountList } from '../../../flows/wallet.flow.js';
import FixtureBuilder from '../../../framework/fixtures/FixtureBuilder.js';
import { withFixtures } from '../../../framework/fixtures/FixtureHelper.js';
import WalletView from '../../../page-objects/wallet/WalletView.js';
import { importSrpAndReturnToWalletHome } from '../../../flows/accounts.flow.js';
import { IDENTITY_TEAM_SEED_PHRASE } from '../../../smoke/identity/utils/constants.js';

// We now have account indexes "per wallets", thus the new account for that new SRP (wallet), will
// be: "Account 1".
const IMPORTED_ACCOUNT_NAME = 'Account 1';

test.describe(SmokeAccounts('Multichain import SRP account'), () => {
  test('should import account with SRP', async ({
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
        await importSrpAndReturnToWalletHome(IDENTITY_TEAM_SEED_PHRASE);
        await WalletView.checkActiveAccount(IMPORTED_ACCOUNT_NAME, 15_000);
      },
    );
  });
});
