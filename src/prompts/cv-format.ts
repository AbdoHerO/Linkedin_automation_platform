/**
 * The CV Markdown format the app turns into a PDF (src/lib/cv/cv-pdf.ts). Shared by the prompts that write or
 * transcribe a CV, so every CV in the app renders in the same simple, standard layout.
 */
export const CV_MARKDOWN_FORMAT = `CV MARKDOWN FORMAT (follow it exactly: the app turns it into a PDF)
# First-name LAST-NAME
HEADLINE IN CAPITALS (the role, then the main stack)
phone | email | website | linkedin.com/in/handle   <- only the contact details the CV contains, separated by " | "

## Profile                          (French: "## Profil")
Two or three sentences.

## Professional Experience          (French: "## Expérience professionnelle")
### COMPANY | Job title | City, Country | Start – End
- **Project or theme:** one sentence: what was built or done, and the result.
- **Technologies:** comma-separated list.

## Education                        (French: "## Formation")
### YEAR | Degree (School)
Programme or specialisation **(honours, if any)**

## Technical Skills                 (French: "## Compétences techniques")
- **Category:** comma-separated items

## Language Skills                  (French: "## Compétences linguistiques")
- **Language:** level

Optional sections, only when the CV has them, in this order after the languages: "## Certifications" (entries like education), "## Personal Skills" / "## Compétences personnelles" (short bullets), "## Hobbies & Interests" / "## Loisirs & Intérêts" (short bullets). Independent or freelance work goes in the experience section as its own entry.
Rules: plain Markdown only (no tables, images, links or HTML); "**" only for bullet labels and a few key terms; one "###" heading per role or degree with its parts separated by " | "; dates written like "Mar. 2024 – Present" (French: "Mars 2024 – Présent").`;
