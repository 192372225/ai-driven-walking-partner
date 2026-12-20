import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const resultsDir = path.join(repoRoot, 'results');
fs.mkdirSync(resultsDir, { recursive: true });

const orderedIds = ['website', 'android', 'unit', 'validation', 'deployment', 'load'];
const suites = [];

for (const id of orderedIds) {
  const file = path.join(resultsDir, `${id}.json`);
  if (!fs.existsSync(file)) {
    suites.push({
      suiteId: id,
      title: id,
      emoji: '❌',
      passed: 0,
      failed: 1,
      total: 0,
      durationMs: 0,
      missing: true,
    });
  } else {
    suites.push(JSON.parse(fs.readFileSync(file, 'utf8')));
  }
}

const totalPassed = suites.reduce((acc, s) => acc + (s.passed || 0), 0);
const totalFailed = suites.reduce((acc, s) => acc + (s.failed || 0), 0);
const totalCases = suites.reduce((acc, s) => acc + (s.total || 0), 0);
const totalDurationMs = suites.reduce((acc, s) => acc + (s.durationMs || 0), 0);
const allGreen = totalFailed === 0 && totalCases > 0 && suites.every((s) => !s.missing);

const rows = suites.map((s) => {
  const status = !s.missing && s.failed === 0 && s.total > 0 ? '✅ Passed' : '❌ Failed';
  const secs = ((s.durationMs || 0) / 1000).toFixed(2);
  return `| ${s.emoji} ${s.title} | ${status} | ${s.passed} / ${s.total} | ${secs}s |`;
});

const markdown = [
  '# 🛡️ SafeWalk — Master E2E & Verification Report',
  '',
  `**Overall Status:** ${allGreen ? '✅ ALL SUITES PASSED' : '❌ SOME SUITES FAILED'}`,
  `**Total Test Cases:** ${totalPassed} / ${totalCases} passed (${totalFailed} failed)`,
  `**Cumulative Suite Execution Time:** ${(totalDurationMs / 1000).toFixed(2)}s`,
  '',
  '| Suite | Status | Cases | Duration |',
  '| --- | :---: | :---: | :---: |',
  ...rows,
  `| **Total** | ${allGreen ? '✅ Passed' : '❌ Failed'} | **${totalPassed} / ${totalCases}** | **${(totalDurationMs / 1000).toFixed(2)}s** |`,
  '',
  `- **Repository:** \`ai-driven-walking-partner\``,
  `- **Firebase Project:** \`safewalk-safety-app\``,
  `- **Generated At:** ${new Date().toISOString()}`,
  '',
].join('\n');

fs.writeFileSync(path.join(resultsDir, 'master-report.md'), markdown, 'utf8');
fs.writeFileSync(
  path.join(resultsDir, 'master-report.json'),
  JSON.stringify({ allGreen, totalPassed, totalFailed, totalCases, totalDurationMs, suites }, null, 2),
  'utf8'
);

console.log(markdown);

if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown, 'utf8');
}

if (!allGreen) {
  process.exit(1);
}
