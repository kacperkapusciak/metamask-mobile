import { expect, test as e2eTest } from 'e2e';

const info = {
  title: '',
  titlePath: [] as string[],
  file: '',
  retry: 0,
  status: undefined,
  annotations: [] as unknown[],
  project: { name: 'ios', use: {} },
  attach: async () => undefined,
};

/** The `@playwright/test` members `tests/framework` imports, on e2e's runner. */
export const test = Object.assign(
  // The facade only registers steps through this export, never tests.
  () => {
    throw new Error('Declare tests with tests/e2e/support/test.ts');
  },
  {
    step: <T>(title: string, body: () => T | Promise<T>): Promise<T> =>
      e2eTest.step(title, async () => body()),
    info: () => info,
    extend: () => test,
  },
);

export { expect };
export default test;
