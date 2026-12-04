/**
 * Builds the E2B sandbox templates for generated sites: Node 22, the Xdosdev template with
 * dependencies installed and its local D1 database migrated, so a new project's sandbox starts
 * in seconds.
 *
 *   npm run e2b:build-template              # both templates
 *   npm run e2b:build-template -- shop      # or just one: shop | services
 *
 * Run after changing templates/shop or templates/services. Uses your E2B account's build
 * minutes. Never run from CI without the owner's approval.
 */
import path from "node:path";
import { Template } from "e2b";

const APP_DIR = "/home/user/app";

const TEMPLATES = {
  shop: { dir: "shop", name: process.env.E2B_TEMPLATE_SHOP || "xdosdev-shop", envVar: "E2B_TEMPLATE_SHOP" },
  services: { dir: "services", name: process.env.E2B_TEMPLATE_SERVICES || "xdosdev-services", envVar: "E2B_TEMPLATE_SERVICES" },
} as const;
type Which = keyof typeof TEMPLATES;

async function build(which: Which) {
  const t = TEMPLATES[which];
  const templateDir = path.resolve(import.meta.dirname, "../../templates", t.dir);
  const template = Template({
    fileContextPath: templateDir,
    fileIgnorePatterns: ["node_modules", "dist", ".wrangler", "worker/worker-configuration.d.ts", ".env*", ".dev.vars*"],
  })
    .fromNodeImage("22")
    .setWorkdir(APP_DIR)
    .copy(".", APP_DIR)
    .runCmd(`sudo chown -R user:user ${APP_DIR}`, { user: "root" })
    .runCmd(["npm ci --no-audit --no-fund", "npm run db:migrate:local", "npm run build"]);

  console.log(`Building E2B template "${t.name}" from ${templateDir} …`);
  const info = await Template.build(template, t.name, { cpuCount: 2, memoryMB: 2048 });
  console.log(`Done. Template "${info.name}" (id ${info.templateId}). Set ${t.envVar}=${t.name} in the builder's env.`);
}

async function main() {
  if (!process.env.E2B_API_KEY) {
    console.error("E2B_API_KEY is not set. Put it in builder/.env or your shell, never in the repo.");
    process.exit(1);
  }
  const arg = process.argv[2];
  if (arg && !(arg in TEMPLATES)) {
    console.error(`Unknown template "${arg}". Use one of: ${Object.keys(TEMPLATES).join(", ")}.`);
    process.exit(1);
  }
  const which = arg ? [arg as Which] : (Object.keys(TEMPLATES) as Which[]);
  for (const w of which) await build(w);
}

main().catch((e) => {
  console.error("Template build failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
