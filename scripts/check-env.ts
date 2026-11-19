/**
 * Prints the configuration status of every environment variable WITHOUT printing secret values.
 *   npm run env:check
 */
import { config } from "dotenv";

config({ path: [".env.local", ".env"], quiet: true });

async function main() {
  const { getEnvStatus } = await import("../src/lib/env");
  const status = getEnvStatus();
  let blocking = 0;
  let group = "";
  for (const s of status) {
    if (s.group !== group) {
      group = s.group;
      console.log(`\n${group}`);
    }
    const mark = s.state === "configured" || s.state === "default" ? "OK " : s.required || s.state === "invalid" ? "ERR" : " - ";
    if (mark === "ERR") blocking += 1;
    const detail =
      s.state === "configured"
        ? s.secret
          ? "configured"
          : `= ${s.displayValue}`
        : s.state === "default"
          ? `default (${s.displayValue})`
          : s.state === "invalid"
            ? `INVALID: ${s.problem}`
            : s.required
              ? "MISSING (required)"
              : "not set (optional)";
    console.log(`  [${mark}] ${s.name.padEnd(30)} ${detail}`);
  }
  console.log(blocking ? `\n${blocking} required variable(s) missing or invalid. See docs/ENVIRONMENT_SETUP.md` : "\nAll required variables are configured.");
  process.exit(blocking ? 1 : 0);
}

void main();
