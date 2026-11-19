/**
 * Development seed data. Refuses to run with NODE_ENV=production (unless --force).
 *   npm run db:seed
 * - Requires the owner account to exist (create it at /setup first) — never creates credentials.
 * - Ensures default policies and adds DISABLED workflow templates.
 * - Adds clearly labelled sample ideas and one sample draft (no invented facts about the owner).
 */
import { config } from "dotenv";

config({ path: [".env.local", ".env"], quiet: true });

async function main() {
  if (process.env.NODE_ENV === "production" && !process.argv.includes("--force")) {
    console.error("Refusing to seed a production database (pass --force if you really mean it).");
    process.exit(1);
  }
  const { db } = await import("../src/lib/db");
  const { ensureDefaultPolicies } = await import("../src/services/policies");
  const { createFromTemplate } = await import("../src/services/workflows/crud");
  const { WORKFLOW_TEMPLATES } = await import("../src/services/workflows/templates");
  const { createPost } = await import("../src/services/posts");

  const owner = await db.user.findFirst({ orderBy: { createdAt: "asc" } });
  if (!owner) {
    console.log("No owner account yet. Start the app (npm run dev), create the owner at /setup, then run `npm run db:seed` again.");
    await db.$disconnect();
    return;
  }
  await ensureDefaultPolicies(owner.id);

  const existingTemplates = new Set((await db.automationWorkflow.findMany({ where: { userId: owner.id }, select: { templateKey: true } })).map((w) => w.templateKey));
  for (const t of WORKFLOW_TEMPLATES) {
    if (!existingTemplates.has(t.key)) await createFromTemplate(owner.id, t.key, "UTC");
  }

  if ((await db.contentIdea.count({ where: { userId: owner.id } })) === 0) {
    await db.contentIdea.createMany({
      data: [
        { userId: owner.id, title: "[Sample] The process change that saved the most time this quarter", angle: "Replace with a real change you made and its measured effect.", category: "PROOF", hookFormulaId: 17, source: "MANUAL" },
        { userId: owner.id, title: "[Sample] A common piece of advice you disagree with", angle: "State the advice, then what you saw that contradicts it.", category: "PROFESSIONAL_OPINION", hookFormulaId: 1, source: "MANUAL" },
        { userId: owner.id, title: "[Sample] One thing a newcomer to your field can do today", angle: "A single, concrete action with the result it produces.", category: "EDUCATIONAL", hookFormulaId: 21, source: "MANUAL" },
      ],
    });
  }
  if ((await db.post.count({ where: { userId: owner.id } })) === 0) {
    await createPost(owner.id, {
      title: "[Sample] Draft to edit",
      origin: "MANUAL",
      content: "This is a sample draft created by the development seed.\n\nReplace it with your own words, then try the Humanizer and the Audit.\n\nWhat would you change first?",
      source: "MANUAL_EDIT",
      changeNote: "Development seed",
    });
  }
  console.log("Seed complete.");
  await db.$disconnect();
}

main().catch((error) => {
  console.error("Seed failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
