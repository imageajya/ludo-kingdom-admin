import { describe, expect, it } from "vitest";
import { proofExtension, resultForm } from "@/lib/match-proof";
const id = "00000000-0000-4000-8000-000000000001";
function form(claim: string) {
  const data = new FormData();
  data.set("betId", id);
  data.set("claim", claim);
  return data;
}
describe("Required win screenshot", () => {
  it("rejects I won without a screenshot", () =>
    expect(() => resultForm(form("won"))).toThrow("Upload your win screenshot"));
  it("allows I lost without a screenshot", () =>
    expect(resultForm(form("lost")).screenshot).toBeNull());
  it("allows a cancellation request without a screenshot", () =>
    expect(resultForm(form("cancel")).claim).toBe("cancel"));
  it("rejects files over 5 MB", () => {
    const data = form("won");
    data.set(
      "screenshot",
      new File([new Uint8Array(5 * 1024 * 1024 + 1)], "proof.png", { type: "image/png" }),
    );
    expect(() => resultForm(data)).toThrow("up to 5 MB");
  });
  it("rejects non-image evidence", () => {
    const data = form("won");
    data.set("screenshot", new File(["x"], "proof.svg", { type: "image/svg+xml" }));
    expect(() => resultForm(data)).toThrow("PNG, JPG or WebP");
  });
  it("checks actual image signatures, not just a renamed file", () => {
    expect(() => proofExtension(new Uint8Array([1, 2, 3]), "image/png")).toThrow("not a valid");
    expect(proofExtension(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), "image/png")).toBe(
      "png",
    );
  });
});
