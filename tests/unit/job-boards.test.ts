import { describe, expect, it } from "vitest";

import { boardUrl, JOB_BOARDS } from "@/lib/jobs/boards";

const board = (id: string) => JOB_BOARDS.find((b) => b.id === id)!;

describe("job boards", () => {
  it("builds encoded search links with the place when the site supports it", () => {
    expect(boardUrl(board("linkedin"), "Java Angular", "Casablanca")).toBe("https://www.linkedin.com/jobs/search/?keywords=Java%20Angular&location=Casablanca");
    expect(boardUrl(board("indeed-ma"), "Spring Boot", "")).toBe("https://ma.indeed.com/jobs?q=Spring%20Boot");
    expect(boardUrl(board("hellowork"), "java", "Paris")).toBe("https://www.hellowork.com/fr-fr/emploi/recherche.html?k=java&l=Paris");
  });

  it("maps Casablanca and Rabat to the numeric ids some Moroccan sites need", () => {
    expect(boardUrl(board("rekrute"), "java", "Casablanca")).toContain("&regionId%5B%5D=4");
    expect(boardUrl(board("rekrute"), "java", "rabat, Maroc")).toContain("&regionId%5B%5D=12");
    expect(boardUrl(board("rekrute"), "java", "Fès")).not.toContain("regionId");
    expect(boardUrl(board("marocannonces"), "java", "Casablanca")).toContain("&ville=563");
  });

  it("opens the home page when there are no keywords or no URL search", () => {
    expect(boardUrl(board("dxc"), "java", "Casablanca")).toBe(board("dxc").homeUrl);
    expect(boardUrl(board("linkedin"), "  ", "Casablanca")).toBe(board("linkedin").homeUrl);
    for (const b of JOB_BOARDS) expect(b.homeUrl.startsWith("https://")).toBe(true);
  });
});
