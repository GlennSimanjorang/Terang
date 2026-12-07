import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const preload = fileURLToPath(new URL("./tsx-windows-preload.cjs", import.meta.url));
const env = { ...process.env };
env.NODE_OPTIONS = [env.NODE_OPTIONS, `--require=${JSON.stringify(preload)}`].filter(Boolean).join(" ");
const child = spawn(process.execPath, ["-r", preload, require.resolve("tsx/cli"), "prisma/seed.ts"], {
  cwd: root, env, stdio: "inherit", shell: false,
});
child.once("error", (error) => {
  console.error(`[seed] Could not start the TypeScript runner (${error.code ?? error.name}).`);
  process.exitCode = 1;
});
child.once("close", (code) => { process.exitCode = code ?? 1; });
