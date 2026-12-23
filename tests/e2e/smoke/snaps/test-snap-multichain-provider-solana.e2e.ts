// Ported from tests/smoke-appium/snaps/test-snap-multichain-provider-solana.spec.ts
import { test } from '../../support/test.ts';
import { SmokeSnaps } from '../../../tags.js';
import {
  runMultichainProviderTest,
  solanaChain,
} from '../../../smoke-appium/snaps/helpers/multichain-provider.helpers.js';

test.describe(
  SmokeSnaps('Multichain Provider Solana Snap Tests'),
  { timeout: 300_000 },
  () => {
    test('can use the Multichain provider on Solana', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await runMultichainProviderTest(solanaChain, currentDeviceDetails);
    });
  },
);
