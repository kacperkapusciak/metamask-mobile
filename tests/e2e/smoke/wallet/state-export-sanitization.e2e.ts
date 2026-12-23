// Ported from tests/smoke-appium/wallet/state-export-sanitization.spec.ts
import { test } from '../../support/test.ts';
import { SmokeWalletPlatform } from '../../../tags.js';
import { loginToAppPlaywright } from '../../../flows/wallet.flow.js';
import FixtureBuilder from '../../../framework/fixtures/FixtureBuilder.js';
import { withFixtures } from '../../../framework/fixtures/FixtureHelper.js';
import { TestSuiteParams } from '../../../framework/types.js';
import {
  assertInAppStateExportOmitsSensitiveFields,
  mockUserStorage,
  waitForProfileSession,
  waitForSeededState,
} from '../../../smoke-appium/wallet/state-export-sanitization.helpers.js';

test.describe(
  SmokeWalletPlatform('State export sanitization'),
  { timeout: 240000 },
  () => {
    test('omits sensitive material from the in-app state export', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withFixtures(
        {
          fixture: new FixtureBuilder()
            .withBackupAndSyncSettings()
            .withStateLogOmittedFields()
            .build(),
          restartDevice: true,
          currentDeviceDetails,
          useCommandQueueServer: true,
          testSpecificMock: mockUserStorage,
        },
        async ({ commandQueueServer }: TestSuiteParams) => {
          if (!commandQueueServer) {
            throw new Error('Command queue server not available');
          }

          await loginToAppPlaywright({ scenarioType: 'e2e' });
          await waitForProfileSession(commandQueueServer);
          await waitForSeededState(commandQueueServer);
          await assertInAppStateExportOmitsSensitiveFields(commandQueueServer);
        },
      );
    });
  },
);
