// Ported from tests/smoke-appium/seedless/apple-login-new-user.spec.ts
import { test } from '../../support/test.ts';
import { SmokeSeedlessOnboarding } from '../../../tags.js';
import FixtureBuilder from '../../../framework/fixtures/FixtureBuilder.js';
import { withFixtures } from '../../../framework/fixtures/FixtureHelper.js';
import {
  completeAppleNewUserOnboarding,
  setupAppleNewUserOAuthMock,
} from '../../../smoke-appium/seedless/helpers/seedless-helpers.js';

/**
 * Device smoke: Apple OAuth mock → password → wallet home.
 * Screen-level UI belongs in component-view tests.
 */
test.describe(SmokeSeedlessOnboarding('Apple Login - New User'), () => {
  test('creates a new wallet with Apple login', async ({
    driver: _driver,
    currentDeviceDetails,
  }) => {
    await withFixtures(
      {
        fixture: new FixtureBuilder({ onboarding: true }).build(),
        restartDevice: true,
        currentDeviceDetails,
        testSpecificMock: setupAppleNewUserOAuthMock,
      },
      async () => {
        await completeAppleNewUserOnboarding();
      },
    );
  });
});
