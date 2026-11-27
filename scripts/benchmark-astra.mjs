import { apiError, runBenchmark } from '../benchmark/astra.mjs';

const key = process.env.OPENAI_API_KEY;
if (!key) {
  console.error('OPENAI_API_KEY doit être définie dans l’environnement local.');
  process.exitCode = 1;
} else {
  try {
    const report = await runBenchmark(key);
    console.log(JSON.stringify(report, null, 2));
    if (report.results.some((result) => result.error)) process.exitCode = 1;
  } catch (error) {
    console.error(apiError(error));
    process.exitCode = 1;
  }
}
