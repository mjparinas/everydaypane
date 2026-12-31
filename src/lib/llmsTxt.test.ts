import { describe, expect, it } from "vitest";

import { POSTS } from "../content/posts";
import { BRAND } from "./brand";
import { COMPETITORS } from "./compare";
import { llmsTxt } from "./llmsTxt";
import { FEATURE_WIDGET_GROUPS } from "./marketingFeatures";
import { MARKETING_PLANS } from "./marketingPlans";
import { SITE_URL } from "./site";

describe("llms.txt", () => {
  const text = llmsTxt();

  it("follows the llms.txt shape: H1, summary, then H2 sections", () => {
    const lines = text.split("\n");
    expect(lines[0]).toBe(`# ${BRAND.name}`);
    expect(lines[2]?.startsWith("> ")).toBe(true);
    expect(text).toContain(`Base URL: ${SITE_URL}/`);
    expect(text.indexOf("\n## ")).toBeGreaterThan(text.indexOf("\n> "));
    expect(text).toMatch(/^## Product$/m);
    expect(text).toMatch(/^## Optional$/m);
  });

  it("links every public marketing page, compare page and blog post", () => {
    for (const path of ["/", "/features/", "/pricing/", "/compare/", "/blog/", "/privacy/", "/terms/", "/contact/"]) {
      expect(text).toContain(`](${SITE_URL}${path})`);
    }
    for (const c of COMPETITORS) {
      expect(text).toContain(`](${SITE_URL}/compare/${c.slug}/)`);
    }
    for (const p of POSTS) {
      expect(text).toContain(`](${SITE_URL}/blog/${p.slug}/)`);
    }
  });

  it("names every widget and the current plan prices", () => {
    for (const g of FEATURE_WIDGET_GROUPS) {
      for (const w of g.items) expect(text).toContain(w.name);
    }
    const paid = MARKETING_PLANS.find((p) => p.id === "paid");
    expect(text).toContain(`$${paid?.priceMonthly}/month`);
    expect(text).toContain(`$${paid?.priceYearly}/year`);
    expect(text).toMatch(/14 days of Household/i);
    expect(text).toMatch(/No ads/);
  });

  it("does not point agents at private household, display or API paths", () => {
    expect(text).not.toMatch(/\]\(https?:\/\/[^)]*\/(household|admin|family|signin|api|d|display)\//);
  });
});
