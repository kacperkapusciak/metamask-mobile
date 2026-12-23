// Ported from tests/smoke-appium/snaps/test-snap-multichain-provider-ethereum.spec.ts
import { test } from '../../support/test.ts';
import { SmokeSnaps } from '../../../tags.js';
import {
  ethereumChain,
  runMultichainProviderTest,
} from '../../../smoke-appium/snaps/helpers/multichain-provider.helpers.js';

test.describe(
  SmokeSnaps('Multichain Provider Ethereum Snap Tests'),
  { timeout: 300_000 },
  () => {
    test('can use the Multichain provider on Ethereum', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await runMultichainProviderTest(ethereumChain, currentDeviceDetails);
    });
  },
);
