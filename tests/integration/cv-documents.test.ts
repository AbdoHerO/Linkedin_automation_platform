import { describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { getCareerProfile } from "@/services/career";
import { buildJobCvPdf, buildMasterCvPdf, getCvPhoto, removeCvPhoto, setCvPhoto } from "@/services/cv-documents";

import { createUser } from "../helpers/db";

const CV = `# Jane DOE
FULL-STACK ENGINEER
jane@example.com | linkedin.com/in/jane-doe

## Professional Experience
### ACME | Software Engineer | Casablanca, Morocco | Mar. 2024 – Present
- **Billing:** rebuilt invoicing.

## Education
### 2022 | Master's Degree (FST Settat)
Software engineering`;

// A real 1x1 PNG (the renderer reads its size before placing it).
const PNG = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));

describe("PDF CVs", () => {
  it("builds the master CV as a PDF, with the photo when there is one", async () => {
    const user = await createUser();
    await expect(buildMasterCvPdf(user.id)).rejects.toMatchObject({ code: "NOT_FOUND" });

    await db.careerProfile.create({ data: { userId: user.id, cvText: CV } });
    const plain = await buildMasterCvPdf(user.id);
    expect(plain.fileName).toBe("Jane DOE - CV - EN.pdf");
    expect(Buffer.from(plain.pdf.subarray(0, 5)).toString("latin1")).toBe("%PDF-");

    await setCvPhoto(user.id, PNG);
    expect(await getCvPhoto(user.id)).toMatchObject({ mime: "image/png" });
    const withPhoto = await buildMasterCvPdf(user.id);
    expect(withPhoto.pdf.byteLength).toBeGreaterThan(plain.pdf.byteLength);
    expect((await buildMasterCvPdf(user.id, { photo: false })).pdf.byteLength).toBeLessThan(withPhoto.pdf.byteLength);

    // The photo bytes never travel with the profile used by pages.
    const profile = await getCareerProfile(user.id);
    expect(profile).not.toHaveProperty("cvPhoto");
    expect(profile?.cvPhotoMime).toBe("image/png");

    await removeCvPhoto(user.id);
    expect(await getCvPhoto(user.id)).toBeNull();
  });

  it("accepts only real JPEG or PNG photos up to 2 MB", async () => {
    const user = await createUser();
    await expect(setCvPhoto(user.id, new TextEncoder().encode("<svg onload=alert(1)></svg>"))).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(setCvPhoto(user.id, new Uint8Array(0))).rejects.toMatchObject({ code: "VALIDATION" });
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set([0xff, 0xd8, 0xff]);
    await expect(setCvPhoto(user.id, big)).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await getCvPhoto(user.id)).toBeNull();
  });

  it("builds a job's tailored CV only for its owner, once it is written", async () => {
    const owner = await createUser();
    const other = await createUser();
    const job = await db.jobOpportunity.create({ data: { userId: owner.id, title: "Java Developer", company: "Orange Business", description: "Java and Angular" } });

    await expect(buildJobCvPdf(owner.id, job.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await db.jobOpportunity.update({ where: { id: job.id }, data: { tailoredCv: CV.replace("## Professional Experience", "## Expérience professionnelle").replace("## Education", "## Formation") } });

    const res = await buildJobCvPdf(owner.id, job.id);
    expect(res.fileName).toBe("Jane DOE - CV - Orange Business - FR.pdf");
    expect(Buffer.from(res.pdf.subarray(0, 5)).toString("latin1")).toBe("%PDF-");
    await expect(buildJobCvPdf(other.id, job.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
