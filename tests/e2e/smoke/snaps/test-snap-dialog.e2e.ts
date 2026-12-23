// Ported from tests/smoke-appium/snaps/test-snap-dialog.spec.ts
import { test } from '../../support/test.ts';
import { SmokeSnaps } from '../../../tags.js';
import Assertions from '../../../framework/Assertions.js';
import TestSnaps from '../../../page-objects/Browser/TestSnaps.js';
import { loginAndOpenTestSnaps } from '../../../flows/snaps.flow.js';
import { withSnapsFixtures } from '../../../smoke-appium/snaps/helpers/snap-smoke.helpers.js';

test.describe(
  SmokeSnaps('Dialog Snap Tests'),
  { serial: true, timeout: 240_000 },
  () => {
    // Android install allows 60s per sheet. Login plus three sheets exceeds 150s.

    test('connects to the Dialog Snap', async ({
      driver: _driver,
      currentDeviceDetails,
    }) => {
      await withSnapsFixtures(
        currentDeviceDetails,
        { restartDevice: true },
        async () => {
          await loginAndOpenTestSnaps();
          await TestSnaps.installSnap('connectDialogSnapButton');
        },
      );
    });

    test.describe('alert', () => {
      test('shows an alert dialog', async ({
        driver: _driver,
        currentDeviceDetails,
      }) => {
        await withSnapsFixtures(
          currentDeviceDetails,
          { restartDevice: false },
          async () => {
            await TestSnaps.tapButton('sendAlertButton');
            await Assertions.expectTextDisplayed(
              'This is an alert dialog. It has a single button: "OK".',
            );
            await TestSnaps.tapOkButton();
            await TestSnaps.checkResultSpan('dialogResultSpan', 'null');
          },
        );
      });
    });

    test.describe('confirmation', () => {
      test('shows a confirmation dialog', async ({
        driver: _driver,
        currentDeviceDetails,
      }) => {
        await withSnapsFixtures(
          currentDeviceDetails,
          { restartDevice: false },
          async () => {
            await TestSnaps.tapButton('sendConfirmationButton');
            await Assertions.expectTextDisplayed('Confirmation Dialog');
            await TestSnaps.tapApproveButton();
            await TestSnaps.checkResultSpan('dialogResultSpan', 'true');
          },
        );
      });

      test('shows a confirmation dialog and cancels', async ({
        driver: _driver,
        currentDeviceDetails,
      }) => {
        await withSnapsFixtures(
          currentDeviceDetails,
          { restartDevice: false },
          async () => {
            await TestSnaps.tapButton('sendConfirmationButton');
            await Assertions.expectTextDisplayed('Confirmation Dialog');
            await TestSnaps.tapCancelButton();
            await TestSnaps.checkResultSpan('dialogResultSpan', 'false');
          },
        );
      });
    });

    test.describe('custom', () => {
      test('shows a custom dialog', async ({
        driver: _driver,
        currentDeviceDetails,
      }) => {
        await withSnapsFixtures(
          currentDeviceDetails,
          { restartDevice: false },
          async () => {
            await TestSnaps.openCustomDialog();
            await TestSnaps.fillCustomDialogInput('Hello, World!');
            await TestSnaps.tapConfirmButton();
            await TestSnaps.checkResultSpan(
              'dialogResultSpan',
              '"Hello, World!"',
            );
          },
        );
      });
    });
  },
);
