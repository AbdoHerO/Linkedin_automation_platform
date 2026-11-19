#!/usr/bin/env node
/**
 * Fills EMPTY local secrets in .env.local with strong random values:
 *   AUTH_SECRET, APP_ENCRYPTION_KEY, CRON_SECRET
 * Existing values are never overwritten. Secret values are never printed.
 *
 * For production, generate separate values in your hosting provider's settings
 * (you can run `node scripts/generate-secrets.mjs --print-new` locally to print
 * fresh values once, then paste them into Vercel — do not reuse local values).
 */
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const file = path.resolve(process.argv.includes("--file") ? process.argv[process.argv.indexOf("--file") + 1] : ".env.local");

const generators = {
  AUTH_SECRET: () => randomBytes(32).toString("base64"),
  APP_ENCRYPTION_KEY: () => randomBytes(32).toString("base64"),
  CRON_SECRET: () => randomBytes(32).toString("base64url"),
  SETUP_TOKEN: () => randomBytes(24).toString("base64url"),
};

if (process.argv.includes("--print-new")) {
  for (const [name, gen] of Object.entries(generators)) console.log(`${name}=${gen()}`);
  process.exit(0);
}

if (!fs.existsSync(file)) {
  const example = path.resolve(".env.example");
  if (!fs.existsSync(example)) {
    console.error("No .env.local and no .env.example found.");
    process.exit(1);
  }
  fs.copyFileSync(example, file);
  console.log(`Created ${path.basename(file)} from .env.example`);
}

let text = fs.readFileSync(file, "utf8");
const filled = [];
for (const name of ["AUTH_SECRET", "APP_ENCRYPTION_KEY", "CRON_SECRET"]) {
  const re = new RegExp(`^${name}=(.*)$`, "m");
  const match = text.match(re);
  if (!match) {
    text += `\n${name}=${generators[name]()}\n`;
    filled.push(name);
  } else if (!match[1].trim()) {
    text = text.replace(re, `${name}=${generators[name]()}`);
    filled.push(name);
  }
}
fs.writeFileSync(file, text);
console.log(filled.length ? `Generated: ${filled.join(", ")} (values written to ${path.basename(file)}, not printed)` : "Nothing to do — secrets already set.");
