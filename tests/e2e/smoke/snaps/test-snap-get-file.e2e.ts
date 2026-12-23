// Ported from tests/smoke-appium/snaps/test-snap-get-file.spec.ts
import { test } from '../../support/test.ts';
import { SmokeSnaps } from '../../../tags.js';
import TestSnaps from '../../../page-objects/Browser/TestSnaps.js';
import { loginAndOpenTestSnaps } from '../../../flows/snaps.flow.js';
import { withSnapsFixtures } from '../../../smoke-appium/snaps/helpers/snap-smoke.helpers.js';

test.describe(
  SmokeSnaps('Get File Snap Tests'),
  { serial: true, timeout: 240_000 },
  () => {
    // Android install allows 60s per sheet. Login plus three sheets exceeds 150s.

    test('can connect to the get File Snap', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withSnapsFixtures(
        currentDeviceDetails,
        { restartDevice: true },
        async () => {
          await loginAndOpenTestSnaps();
          await TestSnaps.installSnap('connectGetFileButton');
        },
      );
    });

    test('returns responses for different formats', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withSnapsFixtures(
        currentDeviceDetails,
        { restartDevice: false },
        async () => {
          await TestSnaps.tapButton('sendGetFileTextButton');
          await TestSnaps.checkResultJson('fileResultSpan', { foo: 'bar' });

          await TestSnaps.tapButton('sendGetFileBase64Button');
          await TestSnaps.checkResultSpan(
            'fileResultSpan',
            '"ewogICJmb28iOiAiYmFyIgp9Cg=="',
          );

          await TestSnaps.tapButton('sendGetFileHexButton');
          await TestSnaps.checkResultSpan(
            'fileResultSpan',
            '"0x7b0a202022666f6f223a2022626172220a7d0a"',
          );
        },
      );
    });
  },
);
