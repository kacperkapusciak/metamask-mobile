// Ported from tests/smoke-appium/snaps/test-snap-multichain-provider-sepolia.spec.ts
import { test } from '../../support/test.ts';
import { SmokeSnaps } from '../../../tags.js';
import {
  runMultichainProviderTest,
  sepoliaChain,
} from '../../../smoke-appium/snaps/helpers/multichain-provider.helpers.js';

test.describe(
  SmokeSnaps('Multichain Provider Sepolia Snap Tests'),
  { timeout: 300_000 },
  () => {
    test('can use the Multichain provider on Sepolia', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await runMultichainProviderTest(sepoliaChain, currentDeviceDetails);
    });
  },
);
