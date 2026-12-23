// Ported from tests/smoke-appium/snaps/test-snap-rpc.spec.ts
import { test } from '../../support/test.ts';
import { SmokeSnaps } from '../../../tags.js';
import FixtureBuilder from '../../../framework/fixtures/FixtureBuilder.js';
import TestSnaps from '../../../page-objects/Browser/TestSnaps.js';
import { loginAndOpenTestSnaps } from '../../../flows/snaps.flow.js';
import { withSnapsFixtures } from '../../../smoke-appium/snaps/helpers/snap-smoke.helpers.js';

test.describe(SmokeSnaps('Snap RPC Tests'), () => {
  test('can use the cross-snap RPC endowment and produce a public key', async ({
    driver: _driver,
    currentDeviceDetails,
  }) => {
    await withSnapsFixtures(
      currentDeviceDetails,
      {
        fixture: new FixtureBuilder().withMultiSRPKeyringController().build(),
      },
      async () => {
        await loginAndOpenTestSnaps();
        await TestSnaps.installSnap('connectBip32Button');
        await TestSnaps.installSnap('connectJsonRpcButton');
        await TestSnaps.tapButton('sendRpcButton');
        await TestSnaps.checkResultSpan(
          'rpcResultSpan',
          '"0x033e98d696ae15caef75fa8dd204a7c5c08d1272b2218ba3c20feeb4c691eec366"',
        );
      },
    );
  });
});
