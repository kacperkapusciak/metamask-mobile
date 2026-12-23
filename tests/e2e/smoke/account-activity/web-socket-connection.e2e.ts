// Ported from tests/smoke-appium/account-activity/web-socket-connection.spec.ts
import { test } from '../../support/test.ts';
import { SmokeWalletPlatform } from '../../../tags.js';
import { loginToAppPlaywright } from '../../../flows/wallet.flow.js';
import { withFixtures } from '../../../framework/fixtures/FixtureHelper.js';
import FixtureBuilder from '../../../framework/fixtures/FixtureBuilder.js';
import {
  waitForAccountActivitySubscription,
  waitForAccountActivityDisconnection,
} from '../../../websocket/account-activity-mocks.js';
import Gestures from '../../../framework/Gestures.js';
import {
  assertSubscriptionCountAtLeast,
  assertSubscriptionCountIncreased,
  ACCOUNT_ACTIVITY_WS_TEST_TIMEOUT_MS,
  LOGIN_SUBSCRIPTION_TIMEOUT_MS,
} from '../../../helpers/account-activity/subscription.helpers.js';
import { sendAppToHome } from '../../../helpers/account-activity/app-background.helpers.js';
import { lockApp } from '../../../smoke-appium/seedless/helpers/seedless-helpers.js';

test.describe(
  SmokeWalletPlatform('Account Activity WebSocket Connection'),
  { timeout: ACCOUNT_ACTIVITY_WS_TEST_TIMEOUT_MS },
  () => {
    test('subscribes to account activity when user logs in', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withFixtures(
        {
          fixture: new FixtureBuilder().build(),
          restartDevice: true,
          currentDeviceDetails,
        },
        async () => {
          const subscriptionPromise = waitForAccountActivitySubscription(
            LOGIN_SUBSCRIPTION_TIMEOUT_MS,
          );
          await loginToAppPlaywright({ scenarioType: 'e2e' });
          await subscriptionPromise;
          assertSubscriptionCountAtLeast(1, 'after login');
        },
      );
    });

    test('resubscribes after app resumes from background', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withFixtures(
        {
          fixture: new FixtureBuilder().build(),
          restartDevice: true,
          currentDeviceDetails,
        },
        async () => {
          const firstSubPromise = waitForAccountActivitySubscription(
            LOGIN_SUBSCRIPTION_TIMEOUT_MS,
          );
          await loginToAppPlaywright({ scenarioType: 'e2e' });
          await firstSubPromise;
          const countAfterLogin = assertSubscriptionCountAtLeast(
            1,
            'after login',
          );

          await sendAppToHome();
          await waitForAccountActivityDisconnection();

          const resubPromise = waitForAccountActivitySubscription(
            LOGIN_SUBSCRIPTION_TIMEOUT_MS,
          );
          await Gestures.activateApp(currentDeviceDetails);
          await resubPromise;
          assertSubscriptionCountIncreased(
            countAfterLogin,
            'app resumed from background',
          );
        },
      );
    });

    test('resubscribes after lock and unlock', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withFixtures(
        {
          fixture: new FixtureBuilder().build(),
          restartDevice: true,
          currentDeviceDetails,
        },
        async () => {
          const firstSubPromise = waitForAccountActivitySubscription(
            LOGIN_SUBSCRIPTION_TIMEOUT_MS,
          );
          await loginToAppPlaywright({ scenarioType: 'e2e' });
          await firstSubPromise;
          const countAfterLogin = assertSubscriptionCountAtLeast(
            1,
            'after login',
          );

          await lockApp();
          await waitForAccountActivityDisconnection();

          const resubPromise = waitForAccountActivitySubscription(
            LOGIN_SUBSCRIPTION_TIMEOUT_MS,
          );
          await loginToAppPlaywright({ scenarioType: 'e2e' });
          await resubPromise;
          assertSubscriptionCountIncreased(countAfterLogin, 'lock and unlock');
        },
      );
    });
  },
);
