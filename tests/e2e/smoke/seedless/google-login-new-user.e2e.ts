// Ported from tests/smoke-appium/seedless/google-login-new-user.spec.ts
import { test } from '../../support/test.ts';
import { SmokeSeedlessOnboarding } from '../../../tags.js';
import FixtureBuilder from '../../../framework/fixtures/FixtureBuilder.js';
import { withFixtures } from '../../../framework/fixtures/FixtureHelper.js';
import {
  completeGoogleNewUserOnboarding,
  setupGoogleNewUserOAuthMock,
} from '../../../smoke-appium/seedless/helpers/seedless-helpers.js';

/**
 * Device smoke: Google OAuth mock → password → wallet home.
 * Screen-level UI belongs in component-view tests.
 */
test.describe(SmokeSeedlessOnboarding('Google Login - New User'), () => {
  test('creates a new wallet with Google login', async ({
    driver: _driver,
    currentDeviceDetails,
  }) => {
    await withFixtures(
      {
        fixture: new FixtureBuilder({ onboarding: true }).build(),
        restartDevice: true,
        currentDeviceDetails,
        testSpecificMock: setupGoogleNewUserOAuthMock,
      },
      async () => {
        await completeGoogleNewUserOnboarding();
      },
    );
  });
});
