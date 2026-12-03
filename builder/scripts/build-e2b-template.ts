/**
 * Builds the E2B sandbox template for the shop site: Node 22, the Xdosdev shop template
 * with dependencies installed and the local D1 database migrated, so a new project's
 * sandbox starts in seconds.
 *
 * Run once (and after changing templates/shop):  E2B_API_KEY=... npm run e2b:build-template
 * Uses your E2B account's build minutes. Never run from CI without the owner's approval.
 */
import path from "node:path";
import { Template } from "e2b";

const APP_DIR = "/home/user/app";
const name = process.env.E2B_TEMPLATE_SHOP || "xdosdev-shop";

async function main() {
  if (!process.env.E2B_API_KEY) {
    console.error("E2B_API_KEY is not set. Put it in builder/.env or your shell, never in the repo.");
    process.exit(1);
  }
  const templateDir = path.resolve(import.meta.dirname, "../../templates/shop");

  const template = Template({
    fileContextPath: templateDir,
    fileIgnorePatterns: ["node_modules", "dist", ".wrangler", "worker/worker-configuration.d.ts", ".env*", ".dev.vars*"],
  })
    .fromNodeImage("22")
    .setWorkdir(APP_DIR)
    .copy(".", APP_DIR)
    .runCmd(`sudo chown -R user:user ${APP_DIR}`, { user: "root" })
    .runCmd(["npm ci --no-audit --no-fund", "npm run db:migrate:local", "npm run build"]);

  console.log(`Building E2B template "${name}" from ${templateDir} …`);
  const info = await Template.build(template, name, { cpuCount: 2, memoryMB: 2048 });
  console.log(`Done. Template "${info.name}" (id ${info.templateId}). Set E2B_TEMPLATE_SHOP=${name} in the builder's env.`);
}

main().catch((e) => {
  console.error("Template build failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
