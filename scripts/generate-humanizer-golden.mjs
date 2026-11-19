#!/usr/bin/env node
/**
 * Generates golden fixtures for the Humanizer TypeScript port by running the ORIGINAL
 * Python scripts from vendor/skill-repos/linkedin-agent-skill (unmodified) on sample inputs.
 *
 *   node scripts/generate-humanizer-golden.mjs
 *
 * Requires Python 3 on PATH. Scripts run in isolated mode (-I) with UTF-8 I/O (-X utf8).
 * Outputs: tests/fixtures/humanizer/<name>.txt + <name>.expected.json
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(".");
const skillDir = path.join(root, "vendor/skill-repos/linkedin-agent-skill/skills/li-human");
const outDir = path.join(root, "tests/fixtures/humanizer");
fs.mkdirSync(outDir, { recursive: true });

const ZWSP = "\u200B";
const BOM = "\uFEFF";
const NBSP = "\u00A0";
const NNBSP = "\u202F";
const SHY = "\u00AD";
const TAG = "\u{E0041}";

const samples = {
  "slop-heavy": [
    "In today's fast-paced world, it's not just about posting, it's about showing up.",
    "",
    "Let's face it — we all want to leverage cutting-edge tools to unlock robust growth. Moreover, a seamless journey is crucial.",
    "",
    "Here's what I learned: delve into the data, foster a holistic ecosystem, and embark on a transformative process.",
    "",
    "The result?",
    "",
    "Growth, clarity, and momentum.",
    "",
    "🚀 This is a testament to our innovative team. Let that sink in.",
    "",
    "#growth #ai #leadership #marketing #startups",
    "",
    "Thoughts?",
  ].join("\n"),
  "clean-human": [
    "I lost a $12,000 client in March because my proposal took nine days to send.",
    "",
    "Nine days. They'd already signed with a competitor by day six.",
    "",
    "So I rebuilt the process with Sarah from our ops team. We cut it to 40 minutes. Not because we're faster writers, but because we stopped rewriting the pricing table for every deal and kept one we trust.",
    "",
    "Last quarter we sent 31 proposals. 14 closed. That's the best rate we've had since 2023, and honestly I didn't expect it.",
    "",
    "What's the one document in your sales process you'd delete tomorrow if you could?",
  ].join("\n"),
  "unicode-artifacts": [
    `Our Q3 results were strong${ZWSP} — revenue grew 18%${NBSP}year over year…`,
    `${BOM}We shipped “three” features and ‘one’ fix – see 5–10 on the roadmap.`,
    `Work${SHY}flow · bullets • arrows → done. Hidden${TAG}text and narrow${NNBSP}spaces.`,
    "Prime 5′ marks and a dash — at the end —",
    "Another line with a comma, — then punctuation.",
  ].join("\n"),
  structures: [
    "It's not just a tool, it's a mindset.",
    "Not only did we ship fast but also we shipped well.",
    "This isn't about speed. It's about trust.",
    "The best part?",
    "We learned speed, focus, and trust.",
    "As an AI language model I cannot say.",
    "In summary, the plan worked.",
    "Who else?",
  ].join("\n"),
  "bullets-uniform": [
    "We changed four things this year and the results were very clear.",
    "The team worked hard every single day on these new projects.",
    "Our clients noticed the difference in every weekly meeting we held.",
    "We will keep this approach going for the rest of next year.",
    "",
    "- Faster onboarding for new clients",
    "- Clearer pricing for every package",
    "- Better reporting for all accounts",
    "- Weekly reviews with each account",
  ].join("\n"),
  "urls-and-case": [
    "LEVERAGE this: https://example.com/leverage-robust-seamless?x=delve and www.example.org/crucial-landscape",
    "Delve into the docs. Email me at robust.person@example.com for the paradigm notes.",
    "Utilize the Comprehensive guide in order to streamline onboarding. Additionally, it's Vital.",
    "We had the opportunity to spearhead a myriad of initiatives, also, it worked — basically, in the end.",
  ].join("\n"),
};

function run(script, file) {
  return execFileSync("python", ["-I", "-X", "utf8", path.join(skillDir, script), file, "--json"], {
    encoding: "utf8",
  });
}

function runDetect(file) {
  try {
    return run("detect.py", file);
  } catch (error) {
    // detect.py exits 1 when the verdict is not PASS; stdout still holds the JSON.
    if (error.stdout) return error.stdout.toString();
    throw error;
  }
}

const pythonVersion = execFileSync("python", ["--version"], { encoding: "utf8" }).trim();
for (const [name, text] of Object.entries(samples)) {
  const inputPath = path.join(outDir, `${name}.txt`);
  fs.writeFileSync(inputPath, text, "utf8");
  const humanized = JSON.parse(run("humanize.py", inputPath));
  const detectedRaw = JSON.parse(runDetect(inputPath));
  const cleanPath = path.join(outDir, `${name}.clean.tmp.txt`);
  fs.writeFileSync(cleanPath, humanized.text, "utf8");
  const detectedClean = JSON.parse(runDetect(cleanPath));
  fs.rmSync(cleanPath);
  const expected = { generatedBy: pythonVersion, humanize: humanized, detectRaw: detectedRaw, detectClean: detectedClean };
  fs.writeFileSync(path.join(outDir, `${name}.expected.json`), JSON.stringify(expected, null, 2) + "\n", "utf8");
  console.log(`${name}: raw ${detectedRaw.human_score} ${detectedRaw.verdict} -> clean ${detectedClean.human_score} ${detectedClean.verdict}`);
}
