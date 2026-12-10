import { describe, expect, it } from "vitest";
import { ADDON_EVENTS, ADDON_TYPES, FORM_ABANDON_EVENT, FORM_SUBMIT_EVENT, NOT_FOUND_EVENT, PROBLEM_TYPE, RAGE_CLICK_EVENT, validateEvent, validProblem } from "./index";

const long = "x".repeat(121);

describe("validProblem", () => {
  it("takes a not found page with or without where the visitor came from", () => {
    expect(validProblem(NOT_FOUND_EVENT, undefined)).toBe(true);
    expect(validProblem(NOT_FOUND_EVENT, {})).toBe(true);
    expect(validProblem(NOT_FOUND_EVENT, { from: "/blog" })).toBe(true);
    expect(validProblem(NOT_FOUND_EVENT, { from: "" })).toBe(false);
    expect(validProblem(NOT_FOUND_EVENT, { from: long })).toBe(false);
    expect(validProblem(NOT_FOUND_EVENT, { from: "/a", path: "/b" })).toBe(false);
  });

  it("takes a rage click with a target and 3 to 100 clicks", () => {
    expect(validProblem(RAGE_CLICK_EVENT, { target: 'button "Buy"', clicks: 4 })).toBe(true);
    expect(validProblem(RAGE_CLICK_EVENT, { target: 'button "Buy"', clicks: 2 })).toBe(false);
    expect(validProblem(RAGE_CLICK_EVENT, { target: 'button "Buy"', clicks: 101 })).toBe(false);
    expect(validProblem(RAGE_CLICK_EVENT, { target: 'button "Buy"', clicks: 3.5 })).toBe(false);
    expect(validProblem(RAGE_CLICK_EVENT, { clicks: 4 })).toBe(false);
    expect(validProblem(RAGE_CLICK_EVENT, undefined)).toBe(false);
  });

  it("takes forms by name, never anything typed", () => {
    expect(validProblem(FORM_ABANDON_EVENT, { form: "#signup", field: "email" })).toBe(true);
    expect(validProblem(FORM_ABANDON_EVENT, { form: "#signup" })).toBe(true);
    expect(validProblem(FORM_ABANDON_EVENT, { form: "#signup", value: "me@x.com" })).toBe(false);
    expect(validProblem(FORM_SUBMIT_EVENT, { form: "#signup" })).toBe(true);
    expect(validProblem(FORM_SUBMIT_EVENT, { form: "#signup", returned: true })).toBe(true);
    expect(validProblem(FORM_SUBMIT_EVENT, { form: "#signup", returned: false })).toBe(false);
    expect(validProblem(FORM_SUBMIT_EVENT, {})).toBe(false);
  });
});

describe("problem events as add-on events", () => {
  it("are stored under their own type, left out of traffic and usage", () => {
    for (const name of [NOT_FOUND_EVENT, RAGE_CLICK_EVENT, FORM_ABANDON_EVENT, FORM_SUBMIT_EVENT]) expect(ADDON_EVENTS[name]?.type).toBe(PROBLEM_TYPE);
    expect(ADDON_TYPES).toContain(PROBLEM_TYPE);
  });

  it("refuses a malformed one, but leaves a site's own form_submit event alone", () => {
    const base = { event_id: "123e4567-e89b-42d3-a456-426614174000", type: "event", url: "https://example.com/" };
    expect(validateEvent({ ...base, name: RAGE_CLICK_EVENT, props: { target: "x", clicks: 1 } }).ok).toBe(false);
    expect(validateEvent({ ...base, name: RAGE_CLICK_EVENT, props: { target: "x", clicks: 3 } }).ok).toBe(true);
    expect(validateEvent({ ...base, name: "form_submit", props: { plan: "pro" } }).ok).toBe(true);
  });
});
