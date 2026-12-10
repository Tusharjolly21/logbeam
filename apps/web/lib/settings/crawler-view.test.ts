import { describe, expect, it } from "vitest";
import { crawlerStatus } from "./crawler-view";

describe("crawlerStatus", () => {
  it("says when the last report came in", () => {
    expect(crawlerStatus({ kind: "receiving", lastDay: "Dec 9" })).toEqual({ tone: "good", label: "Last report Dec 9" });
  });

  it("says a key exists but nothing has been reported yet", () => {
    expect(crawlerStatus({ kind: "waiting", keyDay: "Dec 9" })).toEqual({ tone: "waiting", label: "Key made, no report yet" });
  });

  it("shows nothing while crawler reports are off", () => {
    expect(crawlerStatus({ kind: "off" })).toBeNull();
  });
});
