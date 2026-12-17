import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ENV_FILE, ROOT } from "@agent-allowance/core/node";

interface Service {
  name: string;
  dir: string;
  args: string[];
  url: string;
}

// Loading tsx as a hook runs each server in one process. Its CLI would add a second one.
const tsx = pathToFileURL(join(ROOT, "node_modules/tsx/dist/loader.mjs")).href;
const next = join(ROOT, "apps/web/node_modules/next/dist/bin/next");
/** Serve the built dashboard. Needs far less memory than the dev server. */
const light = process.argv.includes("--light");
const SERVICES: Service[] = [
  { name: "paid-api", dir: "services/paid-api", args: ["--import", tsx, "src/server.ts"], url: "http://localhost:4021" },
  { name: "api", dir: "services/api", args: ["--import", tsx, "src/server.ts"], url: "http://localhost:4022/health" },
  { name: "web", dir: "apps/web", args: [next, light ? "start" : "dev", "-H", "localhost", "-p", "3210"], url: "http://localhost:3210" },
];
const START_TIMEOUT_MS = 120_000;

const answers = (url: string) => fetch(url, { signal: AbortSignal.timeout(30_000) }).then((r) => r.ok, () => false);

/** tsx and Next run the server in a child of their own, and Windows does not stop that one with its parent. */
function killTree(child: ChildProcess): void {
  if (process.platform !== "win32") return void child.kill();
  try {
    execFileSync("taskkill", ["/T", "/F", "/PID", String(child.pid)], { stdio: "ignore" });
  } catch { /* already gone */ }
}

/** Start the three servers and wait until each answers. They stop when this process stops. */
export async function startServices(): Promise<{ stop: () => void }> {
  if (!existsSync(ENV_FILE)) throw new Error('No .env yet. Run "pnpm demo:setup" first.');
  if (light && !existsSync(join(ROOT, "apps/web/.next/BUILD_ID"))) {
    throw new Error('No dashboard build yet. Run "pnpm --filter @agent-allowance/web build" first.');
  }
  for (const { name, url } of SERVICES) {
    if (await fetch(url).then(() => true, () => false)) {
      throw new Error(`Something already runs at ${new URL(url).origin}. Stop it before starting ${name}.`);
    }
  }

  const children: ChildProcess[] = [];
  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    for (const child of children) killTree(child);
  };
  process.on("exit", stop);
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => process.exit(0));

  for (const { name, dir, args } of SERVICES) {
    const child = spawn(process.execPath, args, {
      cwd: join(ROOT, dir), stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, NODE_NO_WARNINGS: "1" },
    });
    const print = (data: Buffer) => {
      for (const line of data.toString().split(/\r?\n/)) if (line.trim()) console.log(`[${name}] ${line}`);
    };
    child.stdout.on("data", print);
    child.stderr.on("data", print);
    child.on("exit", (code) => {
      if (stopping) return;
      console.error(`[${name}] stopped with code ${code}`);
      process.exit(1);
    });
    children.push(child);
  }

  const deadline = Date.now() + START_TIMEOUT_MS;
  for (const { name, url } of SERVICES) {
    while (!(await answers(url))) {
      if (Date.now() > deadline) throw new Error(`${name} did not start`);
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  return { stop };
}
