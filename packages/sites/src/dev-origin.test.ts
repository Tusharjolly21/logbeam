import { describe, expect, it } from "vitest";
import { isDevOrigin } from "./dev-origin";

describe("isDevOrigin", () => {
  it("knows localhost and loopback addresses, on any port", () => {
    for (const o of ["http://localhost:3247", "https://localhost", "http://app.localhost:3000", "http://127.0.0.1:5173", "http://127.1.2.3", "http://0.0.0.0:8080", "http://[::1]:3000", "http://[::ffff:127.0.0.1]:80"]) {
      expect(isDevOrigin(o), o).toBe(true);
    }
  });
  it("knows private network addresses and local-only names", () => {
    for (const o of ["http://192.168.1.20:3000", "http://10.0.0.5", "http://172.16.0.1", "http://172.31.255.255", "http://169.254.10.1", "http://100.101.102.103:3000", "http://[fd12:3456::1]:3000", "http://[fe80::1]", "http://macbook.local:3000", "https://myapp.test", "http://nas.lan", "http://router.home.arpa", "http://api.internal"]) {
      expect(isDevOrigin(o), o).toBe(true);
    }
  });
  it("leaves real sites alone, including ones that only look local", () => {
    for (const o of ["https://nexus-ui.com", "https://www.example.com", "https://localhost.example.com", "https://local.example.com", "http://172.32.0.1", "http://172.15.0.1", "http://8.8.8.8", "http://100.128.0.1", "https://testing.dev", "http://[2001:db8::1]"]) {
      expect(isDevOrigin(o), o).toBe(false);
    }
  });
  it("is false for anything that is not an http(s) origin", () => {
    for (const o of [null, undefined, "", "null", "file:///Users/me/index.html", "chrome-extension://abc", "not a url"]) {
      expect(isDevOrigin(o), String(o)).toBe(false);
    }
  });
});
