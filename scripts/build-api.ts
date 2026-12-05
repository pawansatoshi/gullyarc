/**
 * Bundles the serverless API. Vercel treats every file in api/ as a function unless it starts with an underscore,
 * so the real bundle is api/_server.js and api/[...slug].js is a one-line catch-all that re-exports it.
 * pg stays external (installed from package.json by the platform).
 */
import { mkdirSync, writeFileSync } from "node:fs";
mkdirSync("api", { recursive: true });
const r = await Bun.build({ entrypoints: ["server/vercel.ts"], outdir: "api", naming: "_server.js", target: "node", format: "esm", external: ["pg"], minify: false });
if (!r.success) {
  console.error(r.logs.join("\n"));
  process.exit(1);
}
writeFileSync("api/[...slug].js", '// Catch-all API route. The implementation is bundled in ./_server.js (see scripts/build-api.ts).\nexport { default } from "./_server.js";\n');
console.log("built api/_server.js", r.outputs.map((o) => `${(o.size / 1024).toFixed(0)} KB`).join(", "));
