import './tests/e2e/support/redirects.ts';
import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';
import { APP_BUNDLE_ID, DEVICES } from './tests/e2e/support/devices.ts';

export default {
  tests: 'tests/e2e/**/*.e2e.ts',
  targets: [
    {
      name: 'ios',
      engine: mobile({ platform: 'ios', device: DEVICES }),
      app: { bundleId: APP_BUNDLE_ID },
    },
  ],
  workers: DEVICES.length,
  timeout: 6 * 60_000,
  actionTimeout: 30_000,
} satisfies E2EConfig;
