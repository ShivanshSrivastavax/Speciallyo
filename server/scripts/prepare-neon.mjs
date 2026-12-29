import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

// Neon bundles the JavaScript entry into one file. Inline the Prisma compiler
// so it can load on Linux without a separate generated client directory.
const require = createRequire(import.meta.url);
const prismaRequire = createRequire(require.resolve("@prisma/client"));
const clientPath = prismaRequire.resolve(".prisma/client/index.js");
const wasmPath = join(dirname(clientPath), "query_compiler_bg.wasm");
const client = await readFile(clientPath, "utf8");
const readWasm = "require('fs').readFileSync(queryCompilerWasmFilePath)";
if (!client.includes(readWasm)) {
  throw new Error("Prisma compiler loader changed. Check the Neon packaging step.");
}
const wasm = await readFile(wasmPath);
await writeFile(clientPath, client.replace(readWasm, `Buffer.from("${wasm.toString("base64")}", "base64")`));

const output = fileURLToPath(new URL("../../build/neon-api/", import.meta.url));
const { version: sharpVersion } = JSON.parse(await readFile(
  new URL("../node_modules/sharp/package.json", import.meta.url), "utf8",
));
await mkdir(output, { recursive: true });
await writeFile(join(output, "package.json"), JSON.stringify({
  private: true,
  dependencies: { sharp: sharpVersion },
}));
execFileSync(process.execPath, [
  process.env.npm_execpath, "install", "--prefix", output, "--cpu=arm64",
  "--os=linux", "--libc=glibc", "--ignore-scripts", "--no-audit", "--no-fund",
], { stdio: "inherit" });

await build({
  entryPoints: [fileURLToPath(new URL("../src/neon.ts", import.meta.url))],
  outfile: join(output, "index.mjs"),
  platform: "node",
  target: "node24",
  format: "esm",
  bundle: true,
  minify: true,
  external: ["sharp"],
  banner: { js: `
    import { createRequire as bundleRequire } from "node:module";
    import { fileURLToPath as bundlePath } from "node:url";
    import { dirname as bundleDir } from "node:path";
    const require = bundleRequire(import.meta.url);
    const __dirname = bundleDir(bundlePath(import.meta.url));
  ` },
});
