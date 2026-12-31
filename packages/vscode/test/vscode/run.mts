// SPDX-License-Identifier: MIT
// Tests the packaged extension in a real VS Code: node test/vscode/run.mts [version ...]
// A version is a number, `stable` for the latest, or `oldest` for the oldest one package.json supports.
// Without a version: `oldest`, then `stable`. Build first.
//
// It runs the contents of a .vsix, not this folder, so a file that packaging leaves out fails here.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTests } from '@vscode/test-electron';
import * as esbuild from 'esbuild';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SETTINGS = {
  'workbench.startupEditor': 'none',
  'telemetry.telemetryLevel': 'off',
  'update.mode': 'none',
  'extensions.autoUpdate': false,
  'extensions.autoCheckUpdates': false,
  'files.hotExit': 'off',
  'chat.disableAIFeatures': true,
};

function oldestSupported(): string {
  const { engines } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { engines: { vscode: string } };
  return engines.vscode.replace('^', '');
}

/** Packages the extension and unpacks it. Returns the folder that VS Code would install. */
function installFolder(temp: string): string {
  const vsix = join(temp, 'extension.vsix');
  const options = { cwd: ROOT, stdio: 'inherit' } as const;
  execFileSync('pnpm', ['package', '--out', vsix], options);
  execFileSync('unzip', ['-q', vsix, '-d', join(temp, 'vsix')], options);
  return join(temp, 'vsix/extension');
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer().once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => resolve(port));
    });
  });
}

/** Rejects if a test fails. */
async function launch(version: string, extension: string, scripts: string): Promise<void> {
  // The name is short because macOS limits the length of socket paths.
  const profile = realpathSync(mkdtempSync(join(tmpdir(), 'pvt-')));
  const port = await freePort();
  try {
    mkdirSync(join(profile, 'u/User'), { recursive: true });
    writeFileSync(join(profile, 'u/User/settings.json'), JSON.stringify(SETTINGS));
    await runTests({
      version,
      cachePath: join(CACHE, 'vscode-test'),
      extensionDevelopmentPath: extension,
      extensionTestsPath: join(scripts, 'index.js'),
      extensionTestsEnv: { PLANTUML_TEST_DEBUG_PORT: String(port), PLANTUML_TEST_FILES: profile },
      launchArgs: [
        `--user-data-dir=${join(profile, 'u')}`,
        `--extensions-dir=${join(profile, 'e')}`,
        '--disable-extensions',
        '--disable-workspace-trust',
        `--remote-debugging-port=${port}`,
        // CI has no GPU. Chromium's software WebGL, which the explorer needs there, is off without this flag.
        ...(process.platform === 'linux' ? ['--enable-unsafe-swiftshader'] : []),
      ],
    });
  } finally {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

const CACHE = join(ROOT, 'node_modules/.cache');
mkdirSync(CACHE, { recursive: true });
const temp = mkdtempSync(join(tmpdir(), 'plantuml-vsix-'));
// Inside this package, so that the scripts can find mocha.
const scripts = mkdtempSync(join(CACHE, 'vscode-tests-'));
try {
  const extension = installFolder(temp);
  await esbuild.build({
    absWorkingDir: ROOT,
    entryPoints: { index: 'test/vscode/index.ts', suite: 'test/vscode/suite.ts' },
    outdir: scripts,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    external: ['vscode', 'mocha'],
    sourcemap: 'inline',
    logLevel: 'warning',
  });
  const versions = process.argv.slice(2);
  for (const name of versions.length > 0 ? versions : ['oldest', 'stable']) {
    const version = name === 'oldest' ? oldestSupported() : name;
    console.log(`\n=== VS Code ${version} ===`);
    await launch(version, extension, scripts);
  }
} finally {
  for (const folder of [temp, scripts]) rmSync(folder, { recursive: true, force: true });
}
