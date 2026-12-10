import { describe, expect, it } from "vitest";
import { composeUrl, postText } from "./post";

describe("postText", () => {
  it("joins the headline and period and says where it was made", () => {
    expect(postText("Visitors from 34 countries", "Last 30 days")).toBe("Visitors from 34 countries, last 30 days.\n\nTracked with LogBeam · logbeam.io");
    expect(postText("Most visited: /pricing", "Dec 1 – Dec 5")).toBe("Most visited: /pricing, Dec 1 – Dec 5.\n\nTracked with LogBeam · logbeam.io");
  });
});

describe("composeUrl", () => {
  it("opens each network's composer with the text filled in", () => {
    expect(composeUrl("x", "a & b")).toBe("https://x.com/intent/post?text=a%20%26%20b");
    expect(composeUrl("linkedin", "hi\nthere")).toBe("https://www.linkedin.com/feed/?shareActive=true&text=hi%0Athere");
  });
});
