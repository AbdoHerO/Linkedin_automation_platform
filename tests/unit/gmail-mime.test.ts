import { describe, expect, it } from "vitest";

import { buildMimeMessage, encodeHeader, isValidEmail, parseAddressList, textToHtml, toGmailRaw } from "@/lib/google/mime";

describe("Gmail MIME messages", () => {
  it("keeps ASCII headers as is and encodes the rest as UTF-8 words, without line breaks", () => {
    expect(encodeHeader("Application: Data analyst")).toBe("Application: Data analyst");
    expect(encodeHeader("Candidature : Chef de projet — Médina")).toBe(`=?UTF-8?B?${Buffer.from("Candidature : Chef de projet — Médina").toString("base64")}?=`);
    expect(encodeHeader("Hello\r\nBcc: evil@x.co")).toBe("Hello Bcc: evil@x.co");
  });

  it("parses and validates address lists", () => {
    expect(parseAddressList("A@x.com, b@y.org; a@x.com\nc@z.ma")).toEqual(["a@x.com", "b@y.org", "c@z.ma"]);
    expect(isValidEmail("rh@medina.example.com")).toBe(true);
    for (const bad of ["no-at", "a@b", "a b@c.com", "a@b.co\r\nBcc: x@y.co", "<a@b.co>"]) expect(isValidEmail(bad)).toBe(false);
  });

  it("builds text + HTML alternatives, and a mixed message with attachments", () => {
    const simple = buildMimeMessage({ from: { email: "me@gmail.com", name: "Sara Démo" }, to: ["rh@x.co"], subject: "Hi", text: "Line 1\nLine 2", date: new Date("2026-11-23T10:00:00Z") });
    expect(simple).toContain("From: =?UTF-8?B?");
    expect(simple).toContain("<me@gmail.com>");
    expect(simple).toContain("Date: Mon, 23 Nov 2026 10:00:00 GMT");
    expect(simple).toMatch(/Content-Type: multipart\/alternative; boundary="----=_alt_[0-9a-f]+"/);
    expect(simple).toContain(Buffer.from("Line 1\r\nLine 2").toString("base64"));
    expect(simple).not.toContain("multipart/mixed");

    const withFile = buildMimeMessage({ from: { email: "me@gmail.com" }, to: ["a@x.co"], cc: ["b@y.co"], subject: "CV", text: "See attached", attachments: [{ filename: "CV — Sara.pdf", mimeType: "application/pdf", data: Buffer.from("PDF") }] });
    expect(withFile).toContain("Cc: b@y.co");
    expect(withFile).toMatch(/Content-Type: multipart\/mixed/);
    expect(withFile).toContain("Content-Transfer-Encoding: base64\r\n\r\nUERG"); // "PDF"
    expect(withFile).toMatch(/filename="=\?UTF-8\?B\?/); // non-ASCII file name encoded
    expect(Buffer.from(toGmailRaw(withFile), "base64url").toString("utf8")).toBe(withFile);
  });

  it("renders the HTML twin safely, right to left for Arabic", () => {
    expect(textToHtml("<b>Hi</b>\n\nBye")).toBe('<div dir="ltr"><div>&lt;b&gt;Hi&lt;/b&gt;</div><div><br></div><div>Bye</div></div>');
    expect(textToHtml("مرحبا")).toContain('dir="rtl"');
  });
});
