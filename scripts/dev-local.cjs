const path = require("node:path");
const { spawn } = require("node:child_process");

const projectRoot = path.resolve(__dirname, "..");

let nextBin;
try {
  nextBin = require.resolve("next/dist/bin/next", { paths: [projectRoot] });
} catch {
  console.error("Unable to resolve Next.js CLI from the project.");
  process.exit(1);
}

const childEnv = { ...process.env };
delete childEnv.DATABASE_URL;

const child = spawn(process.execPath, [nextBin, "dev"], {
  cwd: projectRoot,
  env: childEnv,
  stdio: "inherit",
});

child.on("error", () => {
  process.exit(1);
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
