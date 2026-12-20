import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const functionsDir = path.join(repoRoot, 'functions');
const resultsDir = path.join(repoRoot, 'results');
fs.mkdirSync(resultsDir, { recursive: true });

const jestOutFile = path.join(resultsDir, 'jest-raw.json');
const startedAt = Date.now();
let exitCode = 0;

try {
  execSync('npm run build', { cwd: functionsDir, stdio: 'inherit' });
  execSync(`npx jest --json --outputFile="${jestOutFile}"`, {
    cwd: functionsDir,
    stdio: 'inherit',
  });
} catch {
  exitCode = 1;
}

const durationMs = Date.now() - startedAt;
let passed = 0;
let failed = 0;
let total = 0;

if (fs.existsSync(jestOutFile)) {
  const raw = JSON.parse(fs.readFileSync(jestOutFile, 'utf8'));
  passed = Number(raw.numPassedTests || 0);
  failed = Number(raw.numFailedTests || 0);
  total = Number(raw.numTotalTests || 0);
}

const summary = {
  suiteId: 'unit',
  title: 'Unit Tests — API',
  emoji: '🔬',
  passed,
  failed,
  total,
  durationMs,
  timestamp: new Date().toISOString(),
};
fs.writeFileSync(path.join(resultsDir, 'unit.json'), JSON.stringify(summary, null, 2), 'utf8');

console.log(`\n🔬 Unit Tests — API: ${passed}/${total} passed (${failed} failed) in ${durationMs}ms`);

if (process.env.GITHUB_STEP_SUMMARY) {
  const md = [
    '### 🔬 Unit Tests — API',
    `- **Status:** ${failed === 0 && total > 0 && exitCode === 0 ? '✅ Passed' : '❌ Failed'}`,
    `- **Cases:** ${passed} / ${total} passed`,
    `- **Duration:** ${(durationMs / 1000).toFixed(2)}s`,
    '',
  ].join('\n');
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md, 'utf8');
}

if (exitCode !== 0 || failed > 0 || total === 0) {
  process.exit(1);
}
