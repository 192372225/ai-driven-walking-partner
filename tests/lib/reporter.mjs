import fs from 'node:fs';
import path from 'node:path';

export function createSuiteRunner(suiteId, title, emoji) {
  const results = [];
  const startedAt = Date.now();

  async function runCase(name, fn) {
    const t0 = Date.now();
    try {
      await fn();
      results.push({ name, passed: true, durationMs: Date.now() - t0 });
    } catch (err) {
      results.push({
        name,
        passed: false,
        durationMs: Date.now() - t0,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  function finalize(repoRoot) {
    const passed = results.filter((r) => r.passed).length;
    const failed = results.length - passed;
    const durationMs = Date.now() - startedAt;

    const resultsDir = path.join(repoRoot, 'results');
    fs.mkdirSync(resultsDir, { recursive: true });
    const summary = {
      suiteId,
      title,
      emoji,
      passed,
      failed,
      total: results.length,
      durationMs,
      timestamp: new Date().toISOString(),
      failures: results.filter((r) => !r.passed).slice(0, 20),
    };
    fs.writeFileSync(path.join(resultsDir, `${suiteId}.json`), JSON.stringify(summary, null, 2), 'utf8');

    console.log(`\n${emoji} ${title}: ${passed}/${results.length} passed (${failed} failed) in ${durationMs}ms`);
    if (failed > 0) {
      for (const f of summary.failures) {
        console.error(`  ❌ ${f.name}: ${f.error}`);
      }
      process.exitCode = 1;
    }

    if (process.env.GITHUB_STEP_SUMMARY) {
      const md = [
        `### ${emoji} ${title}`,
        `- **Status:** ${failed === 0 ? '✅ Passed' : '❌ Failed'}`,
        `- **Cases:** ${passed} / ${results.length} passed`,
        `- **Duration:** ${(durationMs / 1000).toFixed(2)}s`,
        '',
      ].join('\n');
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md, 'utf8');
    }
    return summary;
  }

  return { runCase, finalize };
}
