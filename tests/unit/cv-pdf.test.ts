import { describe, expect, it } from "vitest";

import { parseCvMarkdown, parseInline, isStructuredCv } from "@/lib/cv/cv-markdown";
import { cvPdfFileName, pdfSafe, renderCvPdf } from "@/lib/cv/cv-pdf";
import { detectImageMime } from "@/lib/cv/photo";

const CV = `# Jane DOE
FULL-STACK ENGINEER – JAVA · ANGULAR
+212 600 000 000 | jane@example.com | jane.dev | linkedin.com/in/jane-doe

## Profile
Engineer with **7+ years** of experience.

## Professional Experience
### ACME | Software Engineer | Casablanca, Morocco | Mar. 2024 – Present
- **Billing:** rebuilt invoicing, **60%** faster.
- **Technologies:** Java, Spring Boot, Angular.

### Old Co, Developer (2019 - 2021)
- Built things.

## Education
### 2022 | Master's Degree (FST Settat)
Software engineering **(High Honors)**

## Technical Skills
- **Backend:** Spring Boot, FastAPI

## Language Skills
- **French:** Fluent
- **English:** Good
- **Arabic:** Native

## Personal Skills
- Problem solving

## Hobbies & Interests
- Swimming
`;

describe("CV Markdown parser", () => {
  it("reads the header, contacts and sections of the CV format", () => {
    const cv = parseCvMarkdown(CV);
    expect(cv.name).toBe("Jane DOE");
    expect(cv.headline).toBe("FULL-STACK ENGINEER – JAVA · ANGULAR");
    expect(cv.contacts.map((c) => c.kind)).toEqual(["phone", "email", "web", "linkedin"]);
    expect(cv.contacts[3]).toMatchObject({ text: "jane-doe", url: "https://www.linkedin.com/in/jane-doe" });
    expect(cv.sections.map((s) => s.kind)).toEqual(["summary", "experience", "education", "skills", "languages", "personal", "interests"]);
    expect(cv.language).toBe("en");
  });

  it("splits entry headings and keeps bold labels in bullets", () => {
    const exp = parseCvMarkdown(CV).sections[1];
    const [acme, old] = exp.blocks as Array<Extract<(typeof exp.blocks)[number], { type: "entry" }>>;
    expect(acme.parts).toEqual(["ACME", "Software Engineer", "Casablanca, Morocco", "Mar. 2024 – Present"]);
    expect(acme.bullets[0]).toEqual([
      { text: "Billing:", bold: true },
      { text: " rebuilt invoicing, ", bold: false },
      { text: "60%", bold: true },
      { text: " faster.", bold: false },
    ]);
    // Older "### Title, Company (dates)" headings still work.
    expect(old.parts).toEqual(["Developer", "Old Co", "", "2019 - 2021"]);
  });

  it("detects French CVs, strips links and checks the structure", () => {
    expect(parseCvMarkdown("# A B\n\n## Expérience professionnelle\n- x\n\n## Formation\n- y").language).toBe("fr");
    expect(parseInline("see [my site](https://x.y) and `code`")).toEqual([{ text: "see my site and code", bold: false }]);
    expect(isStructuredCv(CV)).toBe(true);
    expect(isStructuredCv("Just some pasted text without headings")).toBe(false);
  });
});

describe("CV PDF", () => {
  it("renders an A4 PDF with the name as title", () => {
    const pdf = renderCvPdf(CV);
    const head = Buffer.from(pdf.subarray(0, 8)).toString("latin1");
    expect(head.startsWith("%PDF-")).toBe(true);
    expect(pdf.byteLength).toBeGreaterThan(2000);
    expect(Buffer.from(pdf).toString("latin1")).toContain("/Title (Jane DOE)");
  });

  it("names the file after the person, the company and the language", () => {
    expect(cvPdfFileName(CV, "Orange / Business")).toBe("Jane DOE - CV - Orange Business - EN.pdf");
    expect(cvPdfFileName("# A B\n\n## Formation\n- x\n\n## Expérience\n- y")).toBe("A B - CV - FR.pdf");
  });

  it("replaces characters the standard fonts cannot draw", () => {
    expect(pdfSafe("A → B ≥ 3 ✓ é – ’")).toBe("A -> B >= 3 - é – ’");
    expect(pdfSafe("日本")).toBe("");
  });

  it("recognises JPEG and PNG photos by their content only", () => {
    expect(detectImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0]))).toBe("image/jpeg");
    expect(detectImageMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe("image/png");
    expect(detectImageMime(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
  });
});
