import { existsSync, readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transformSync } from 'esbuild';

const supportDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(supportDir, '../../..');
const require = createRequire(import.meta.url);

const here = (file: string) => pathToFileURL(path.join(supportDir, file)).href;

/**
 * Modules of the Appium harness that need the Playwright runner, and what
 * stands in for each while e2e runs. Everything else in `tests/` is shared.
 */
const REPLACED: [RegExp, string][] = [
  [/^@playwright\/test$/, here('playwright-test.ts')],
  [/\/fixtures\/playwright(\/index(\.[jt]s)?)?$/, here('test.ts')],
];

const EXTENSIONS = [
  '',
  '.ts',
  '.tsx',
  '.js',
  '.json',
  '/index.ts',
  '/index.js',
];

function resolveRelative(specifier: string, parentURL: string) {
  const target = path.resolve(
    path.dirname(fileURLToPath(parentURL.split('?')[0])),
    specifier,
  );
  const candidates = [
    ...EXTENSIONS.map((extension) => `${target}${extension}`),
    target.replace(/\.js$/, '.ts'),
  ];
  return candidates.find((file) => path.extname(file) && existsSync(file));
}

/** The shared harness and app sources: this repo's files, except the e2e ones. */
function sharedSource(url: string): string | undefined {
  if (!url.startsWith('file:') || url.includes('/node_modules/')) {
    return undefined;
  }
  const file = fileURLToPath(url.split('?')[0]);
  const relative = path.relative(root, file);
  return relative.startsWith('..') ||
    relative.startsWith(path.join('tests', 'e2e')) ||
    !relative.includes(path.sep) ||
    !/\.(ts|tsx|js|json)$/.test(file)
    ? undefined
    : file;
}

/**
 * The shared sources were written for Playwright's loader, which compiles them
 * to CommonJS. They rely on it (named imports from CommonJS packages and JSON,
 * `require`, import cycles, standard decorators), so they get the same here.
 */
registerHooks({
  resolve(specifier, context, nextResolve) {
    const { parentURL } = context;
    if (!parentURL || parentURL.includes('/node_modules/')) {
      return nextResolve(specifier, context);
    }
    const match = REPLACED.find(([pattern]) => pattern.test(specifier));
    if (match) return { url: match[1], shortCircuit: true };
    if (/^\.\.?\//.test(specifier) && sharedSource(parentURL)) {
      const file = resolveRelative(specifier, parentURL);
      if (file) return { url: pathToFileURL(file).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    const file = sharedSource(url);
    if (!file) return nextLoad(url, context);
    if (context.conditions.includes('import')) {
      const names = Object.keys(require(file) as object).filter(
        (name) => name !== 'default' && /^[A-Za-z_$][\w$]*$/.test(name),
      );
      return {
        format: 'module',
        shortCircuit: true,
        source: [
          "import { createRequire } from 'node:module';",
          `const shared = createRequire(${JSON.stringify(url.split('?')[0])})(${JSON.stringify(file)});`,
          'export default shared?.__esModule ? shared.default : shared;',
          ...names.map(
            (name, i) =>
              `const v${i} = shared.${name}; export { v${i} as ${name} };`,
          ),
        ].join('\n'),
      };
    }
    const source = readFileSync(file, 'utf8');
    if (file.endsWith('.json')) {
      return { format: 'json', source, shortCircuit: true };
    }
    const { code } = transformSync(source, {
      loader: file.endsWith('.js') ? 'jsx' : file.endsWith('x') ? 'tsx' : 'ts',
      format: 'cjs',
      platform: 'node',
      target: 'node22',
      sourcefile: file,
      sourcemap: 'inline',
    });
    return { format: 'commonjs', source: code, shortCircuit: true };
  },
});
