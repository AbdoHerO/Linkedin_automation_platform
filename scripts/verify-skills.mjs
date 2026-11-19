#!/usr/bin/env node
/**
 * Verifies the LinkedIn skill installation and the integrity of the copied MIT data files.
 *   npm run skills:verify
 * - Claude Code plugins installed (documented marketplace method)
 * - Submodules present at the pinned commits
 * - src/lib/skills-data copies identical to the upstream files (no silent edits)
 */
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";

const checks = [];
const sha = (p) => createHash("sha256").update(fs.readFileSync(p)).digest("hex");

try {
  const list = execSync("claude plugin list", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  checks.push(["Plugin linkedin-skills@linkedin-skills installed", list.includes("linkedin-skills@linkedin-skills")]);
  checks.push(["Plugin linkedin-agent@linkedin-agent-skill installed", list.includes("linkedin-agent@linkedin-agent-skill")]);
} catch {
  checks.push(["Claude Code CLI available (claude plugin list)", false]);
}

const pins = {
  "vendor/skill-repos/linkedin-skills": "32083c0733e8850d3517bfe691b1e9870d37ba51",
  "vendor/skill-repos/linkedin-agent-skill": "add2c23882fe79180737d242ff80a5da205eda6a",
};
for (const [dir, commit] of Object.entries(pins)) {
  let head = "";
  try {
    head = execSync(`git -C "${dir}" rev-parse HEAD`, { encoding: "utf8" }).trim();
  } catch {
    head = "";
  }
  checks.push([`${dir} at pinned commit ${commit.slice(0, 7)}`, head === commit]);
}

const copies = [
  ["src/lib/skills-data/linkedin-agent-skill/hooks.json", "vendor/skill-repos/linkedin-agent-skill/skills/li-post/hooks.json"],
  ["src/lib/skills-data/linkedin-agent-skill/rubric.json", "vendor/skill-repos/linkedin-agent-skill/skills/li-profile/rubric.json"],
  ["src/lib/skills-data/linkedin-agent-skill/slop.json", "vendor/skill-repos/linkedin-agent-skill/skills/li-human/slop.json"],
  ["src/lib/skills-data/linkedin-agent-skill/voice-template.md", "vendor/skill-repos/linkedin-agent-skill/templates/voice.md"],
];
for (const [copy, original] of copies) {
  const same = fs.existsSync(copy) && fs.existsSync(original) && sha(copy) === sha(original);
  checks.push([`${copy} identical to upstream`, same]);
}

let failed = 0;
for (const [label, ok] of checks) {
  console.log(`${ok ? "OK  " : "FAIL"} ${label}`);
  if (!ok) failed += 1;
}
process.exit(failed ? 1 : 0);
