const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const mobileRoot = path.resolve(__dirname, '..');
const outDir = path.join(mobileRoot, '.test-dist');
const tscScript = path.join(mobileRoot, 'node_modules', 'typescript', 'bin', 'tsc');

try {
  fs.rmSync(outDir, { recursive: true, force: true });
  execFileSync(
    process.execPath,
    [
      tscScript,
      '--strict',
      '--skipLibCheck',
      '--module',
      'commonjs',
      '--moduleResolution',
      'node',
      '--target',
      'es2022',
      '--esModuleInterop',
      '--outDir',
      outDir,
      path.join(mobileRoot, 'tests', 'calculations.test.ts'),
    ],
    { cwd: mobileRoot, stdio: 'inherit' },
  );
  execFileSync(
    process.execPath,
    ['--test', path.join(outDir, 'tests', 'calculations.test.js')],
    { cwd: mobileRoot, stdio: 'inherit' },
  );
} finally {
  fs.rmSync(outDir, { recursive: true, force: true });
}
