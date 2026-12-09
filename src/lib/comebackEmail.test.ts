import { describe, expect, it } from "vitest";

import { COMEBACK_PROMO_CODE, comebackMail, dueComebackStep } from "./comebackEmail";

describe("comeback emails", () => {
  const base = {
    siteUrl: "https://www.everydaypane.com",
    unsubscribeUrl: "https://www.everydaypane.com/api/email/unsubscribe/?e=a",
    postalAddress: "1 Main St",
  };

  it("uses the Math Makers spine on day 3", () => {
    const m = comebackMail({ step: "comeback-3", ...base });
    expect(m.subject).toBe("We're sorry to see you go");
    expect(m.text).toContain(COMEBACK_PROMO_CODE);
    expect(m.text).toContain("Cheers!");
    expect(m.html).toContain("they only pause on Free");
    expect(m.html).toContain("/household/#upgrade");
    expect(m.html).toContain(COMEBACK_PROMO_CODE);
  });

  it("follows up on day 14 with pricing", () => {
    const m = comebackMail({ step: "comeback-14", ...base });
    expect(m.subject).toBe("Would you give Household another try?");
    expect(m.text).toContain("$59 a year");
    expect(m.text).toContain("$7 a month");
  });

  it("sends day 3 before day 14, inside sending hours", () => {
    expect(dueComebackStep(2, new Set(), 11)).toBeNull();
    expect(dueComebackStep(3, new Set(), 8)).toBeNull();
    expect(dueComebackStep(3, new Set(), 11)).toBe("comeback-3");
    expect(dueComebackStep(10, new Set(["comeback-3"]), 11)).toBeNull();
    expect(dueComebackStep(14, new Set(["comeback-3"]), 11)).toBe("comeback-14");
    expect(dueComebackStep(20, new Set(), 11)).toBe("comeback-3");
    expect(dueComebackStep(20, new Set(["comeback-3"]), 11)).toBe("comeback-14");
  });
});
