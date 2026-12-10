import { describe, expect, it } from "vitest";
import { formLabel, targetLabel } from "./labels";

describe("targetLabel", () => {
  it("reads an element by its text, id or class, with its kind", () => {
    expect(targetLabel('button "Start free trial"')).toEqual({ name: "Start free trial", kind: "Button" });
    expect(targetLabel('a "Pricing"')).toEqual({ name: "Pricing", kind: "Link" });
    expect(targetLabel("img.hero-shot")).toEqual({ name: "hero shot", kind: "Image" });
    expect(targetLabel("div#plan_card")).toEqual({ name: "plan card", kind: "Area" });
    expect(targetLabel("span")).toEqual({ name: "Area", kind: "Area" });
  });

  it("keeps text it cannot read as it is", () => {
    expect(targetLabel("??")).toEqual({ name: "??", kind: "Area" });
  });
});

describe("formLabel", () => {
  it("drops the # of an id", () => {
    expect(formLabel("#sign-up")).toBe("sign up");
    expect(formLabel("contact")).toBe("contact");
    expect(formLabel("form 2")).toBe("form 2");
  });
});
