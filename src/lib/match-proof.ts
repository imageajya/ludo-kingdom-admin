import { z } from "zod";

export const MAX_PROOF_BYTES = 5 * 1024 * 1024;
export const resultSchema = z.object({
  betId: z.string().uuid(),
  claim: z.enum(["won", "lost", "cancel"]),
});
export function resultForm(input: unknown) {
  if (!(input instanceof FormData)) throw new Error("Invalid result form");
  const data = resultSchema.parse({ betId: input.get("betId"), claim: input.get("claim") });
  const value = input.get("screenshot");
  const screenshot = value instanceof File && value.size > 0 ? value : null;
  if (data.claim === "won" && !screenshot)
    throw new Error("Upload your win screenshot before reporting I won");
  if (
    screenshot &&
    (screenshot.size > MAX_PROOF_BYTES ||
      !["image/png", "image/jpeg", "image/webp"].includes(screenshot.type))
  )
    throw new Error("Use a PNG, JPG or WebP screenshot up to 5 MB");
  return { ...data, screenshot };
}
export function proofExtension(bytes: Uint8Array, mime: string) {
  if (mime === "image/png" && [137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n))
    return "png";
  if (mime === "image/jpeg" && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    return "jpg";
  const ascii = (start: number, word: string) =>
    [...word].every((c, i) => bytes[start + i] === c.charCodeAt(0));
  if (mime === "image/webp" && ascii(0, "RIFF") && ascii(8, "WEBP")) return "webp";
  throw new Error("This file is not a valid PNG, JPG or WebP screenshot");
}
