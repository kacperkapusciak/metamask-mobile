// Ported from tests/smoke-appium/multichain/wallet-revokeSession.spec.ts
import { test } from '../../support/test.ts';
import { SmokeMultiChainAPI } from '../../../tags.js';
import { withFixtures } from '../../../framework/fixtures/FixtureHelper.js';
import { createSessionFixture } from '../../../smoke-appium/multichain/multichain-fixtures.js';
import {
  DappServer,
  DappVariants,
  TestDapps,
} from '../../../framework/index.js';
import {
  startLocalDappServerOnWorker,
  stopLocalDappServerOnWorker,
} from '../../../smoke-appium/mm-connect/utils.js';
import MultichainTestDApp, {
  MULTICHAIN_DAPP_PORT,
} from '../../../page-objects/Browser/MultichainTestDApp.js';
import MultichainUtilities from '../../../helpers/multichain/MultichainUtilities.js';

const multichainDappServer = new DappServer({
  dappCounter: 0,
  rootDirectory: TestDapps[DappVariants.MULTICHAIN_TEST_DAPP].dappPath,
  dappVariant: DappVariants.MULTICHAIN_TEST_DAPP,
});

test.describe(
  SmokeMultiChainAPI('wallet_revokeSession'),
  { timeout: 300_000 },
  () => {
    test.beforeAll(async () => {
      await startLocalDappServerOnWorker(
        multichainDappServer,
        MULTICHAIN_DAPP_PORT,
      );
    });

    test.afterAll(async () => {
      await stopLocalDappServerOnWorker(
        multichainDappServer,
        MULTICHAIN_DAPP_PORT,
      );
    });

    test('should return empty object from wallet_getSession call after revoking session', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withFixtures(
        {
          fixture: createSessionFixture(),
          restartDevice: true,
          currentDeviceDetails,
        },
        async () => {
          await MultichainTestDApp.setupAndNavigateToTestDapp();

          const networksToTest =
            MultichainUtilities.NETWORK_COMBINATIONS.SINGLE_ETHEREUM;

          await MultichainTestDApp.createSessionWithNetworks(networksToTest);
          await MultichainTestDApp.tapGetSessionButton();

          const sessionBeforeRevoke = await MultichainTestDApp.getSessionData();
          const assertionsBeforeRevoke =
            MultichainUtilities.generateSessionAssertions(
              sessionBeforeRevoke,
              networksToTest,
            );

          if (
            !assertionsBeforeRevoke.success ||
            assertionsBeforeRevoke.chainCount === 0
          )
            throw new Error(
              'Session should have non-empty scopes before revoke',
            );

          await MultichainTestDApp.tapRevokeSessionButton();
          await MultichainTestDApp.tapGetSessionButton();

          const sessionAfterRevoke = await MultichainTestDApp.getSessionData();
          const assertionsAfterRevoke =
            MultichainUtilities.generateSessionAssertions(
              sessionAfterRevoke,
              [],
            );

          if (!assertionsAfterRevoke.structureValid)
            throw new Error('Invalid session structure after revoke');

          if (
            assertionsAfterRevoke.success &&
            assertionsAfterRevoke.chainCount > 0
          ) {
            MultichainUtilities.logSessionDetails(
              sessionAfterRevoke,
              'Unexpected Session After Revoke',
            );
            throw new Error(
              `Expected empty session scopes after revoke, but found ${assertionsAfterRevoke.chainCount} chains`,
            );
          }

          if (
            sessionAfterRevoke.sessionScopes &&
            Object.keys(sessionAfterRevoke.sessionScopes).length > 0
          )
            throw new Error(
              'Expected empty session scopes object after revoke',
            );
        },
      );
    });
  },
);
