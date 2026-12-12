import { describe, expect, it } from "vitest";
import { isAllowedOrigin } from "./origin-match";

describe("isAllowedOrigin", () => {
  const allowed = ["https://logbeam.io"];

  it("counts an exact match", () => {
    expect(isAllowedOrigin("https://logbeam.io", allowed)).toBe(true);
  });

  it("counts the http page of an allowed https site, and the other way round", () => {
    expect(isAllowedOrigin("http://logbeam.io", allowed)).toBe(true);
    expect(isAllowedOrigin("https://shop.test.example", ["http://shop.test.example"])).toBe(true);
  });

  it("counts www and no-www as one site, on either scheme", () => {
    for (const o of ["https://www.logbeam.io", "http://www.logbeam.io"]) expect(isAllowedOrigin(o, allowed), o).toBe(true);
    expect(isAllowedOrigin("https://logbeam.io", ["https://www.logbeam.io"])).toBe(true);
    expect(isAllowedOrigin("http://logbeam.io", ["https://www.logbeam.io"])).toBe(true);
  });

  it("treats a default port as no port", () => {
    expect(isAllowedOrigin("http://logbeam.io:80", allowed)).toBe(true);
    expect(isAllowedOrigin("https://logbeam.io:443", allowed)).toBe(true);
  });

  it("keeps a non-default port distinct, but lets its scheme differ", () => {
    expect(isAllowedOrigin("https://logbeam.io:8443", allowed)).toBe(false);
    expect(isAllowedOrigin("http://logbeam.io:8443", ["https://logbeam.io:8443"])).toBe(true);
  });

  it("refuses other hosts and subdomains", () => {
    for (const o of ["https://shop.logbeam.io", "https://logbeam.io.evil.com", "https://evillogbeam.io", "http://www2.logbeam.io", "https://logbeam.com"]) {
      expect(isAllowedOrigin(o, allowed), o).toBe(false);
    }
  });

  it("does not read www.com as the site com", () => {
    expect(isAllowedOrigin("https://www.com", ["https://com"])).toBe(false);
  });

  it("refuses a missing, opaque or non-web origin", () => {
    for (const o of [null, undefined, "", "null", "file:///x", "chrome-extension://abc", "not a url"]) {
      expect(isAllowedOrigin(o, allowed), String(o)).toBe(false);
    }
    expect(isAllowedOrigin("https://logbeam.io", [])).toBe(false);
  });

  it("ignores a broken entry in Allowed origins", () => {
    expect(isAllowedOrigin("https://logbeam.io", ["not a url", "http://logbeam.io"])).toBe(true);
  });
});
