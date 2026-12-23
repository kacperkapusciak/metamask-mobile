import { buildPerpsSmokeFixture as buildFixture } from '../../helpers/perps/perps-smoke-helpers.ts';

/**
 * The shared fixture for a user who has traded before. After a first order the
 * app opens the "Turn on notifications" sheet on a timer that new order data
 * can cancel, so a test cannot tell whether the sheet is still to come.
 */
export const buildPerpsSmokeFixture = (): ReturnType<typeof buildFixture> => {
  const fixture = buildFixture();
  fixture.state.engine.backgroundState.PerpsController.hasPlacedFirstOrder = {
    testnet: true,
    mainnet: true,
  };
  return fixture;
};
