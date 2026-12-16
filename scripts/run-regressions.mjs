import { spawn } from "node:child_process";

const suites = [
  { file: "content-regression.mjs", flags: [] },
  { file: "auth-regression.mjs", flags: [] },
  { file: "media-regression.mjs", flags: [] },
  { file: "invoice-regression.mjs", flags: [] },
  { file: "api-consistency-regression.mjs", flags: [] },
  { file: "seed-regression.mjs", flags: ["--experimental-strip-types"] },
];

for (const suite of suites) {
  console.log(`\n=== ${suite.file} ===`);
  const code = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [...suite.flags, `scripts/${suite.file}`], { stdio: "inherit", shell: false });
    child.once("error", reject);
    child.once("close", (status) => resolve(status ?? 1));
  });
  if (code !== 0) {
    console.error(`${suite.file} failed with exit code ${code}; later suites were not started.`);
    process.exitCode = Number(code) || 1;
    break;
  }
}
