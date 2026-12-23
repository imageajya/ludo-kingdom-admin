// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
const mocks = vi.hoisted(() => ({ photo: vi.fn(), lookup: vi.fn(), role: vi.fn(), send: vi.fn(), submit: vi.fn(), upload: vi.fn() }));
vi.mock("@/lib/kyc.server", () => ({ fetchTelegramPhoto: mocks.photo, sendPhotoToTelegram: mocks.send }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mocks.lookup }) }) }),
  auth: { admin: { getUserById: async () => ({ data: { user: { phone: "919999999999" } } }) } },
  rpc: mocks.submit,
  storage: { from: () => ({ upload: mocks.upload }) },
} }));
import { readTelegramMatchProof } from "@/lib/match-proof.server";
import { submitResult } from "@/lib/bets.server";
const path = "creator/match/tg_photo-id.jpg#uploaded=2026-12-23T06:40:00.000Z";
const client = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mocks.lookup }) }) }), rpc: mocks.role } as unknown as SupabaseClient<Database>;
beforeEach(() => {
  vi.resetAllMocks();
  mocks.lookup.mockResolvedValue({ data: { creator_id: "creator", opponent_id: "opponent", creator_proof: path, opponent_proof: null }, error: null });
  mocks.photo.mockResolvedValue(new Response("synthetic image", { headers: { "Content-Type": "image/jpeg" } }));
  mocks.role.mockResolvedValue({ data: false, error: null });
});
describe("Private Telegram match proofs", () => {
  it("sends a new win screenshot only to Telegram and saves its upload time, not image bytes", async () => {
    const time = "2026-12-23T06:40:00.000Z";
    vi.useFakeTimers();
    vi.setSystemTime(new Date(time));
    try {
      mocks.lookup.mockResolvedValue({ data: { creator_id: "creator", opponent_id: "opponent", creator_claim: null, opponent_claim: null, status: "matched", winner_id: null }, error: null });
      mocks.send.mockResolvedValue("photo-id");
      mocks.submit.mockResolvedValue({ error: null });
      const image = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "win.png", { type: "image/png" });
      await expect(submitResult("creator", "match", "won", image)).resolves.toEqual({ ok: true });
      expect(mocks.send).toHaveBeenCalledTimes(1);
      expect(mocks.submit).toHaveBeenCalledExactlyOnceWith("submit_result_with_proof", {
        _user: "creator", _challenge: "match", _claim: "won", _proof: `creator/match/tg_photo-id.jpg#uploaded=${time}`,
      });
      expect(mocks.upload).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });
  it("lets a participant fetch only a saved proof without sending timestamps to Telegram", async () => {
    await expect(readTelegramMatchProof(client, "creator", "match", path)).resolves.toMatch(/^data:image\/jpeg;base64,/);
    expect(mocks.photo).toHaveBeenCalledExactlyOnceWith("photo-id");
  });
  it("refuses another player before contacting Telegram", async () => {
    await expect(readTelegramMatchProof(client, "stranger", "match", path)).rejects.toThrow("access denied");
    expect(mocks.photo).not.toHaveBeenCalled();
  });
  it("refuses a substituted file even for an admin", async () => {
    mocks.role.mockResolvedValue({ data: true, error: null });
    await expect(readTelegramMatchProof(client, "admin", "match", "tg:other-player-photo")).rejects.toThrow("access denied");
    expect(mocks.photo).not.toHaveBeenCalled();
  });
  it("permits a verified admin to view the saved proof", async () => {
    mocks.role.mockResolvedValue({ data: true, error: null });
    await expect(readTelegramMatchProof(client, "admin", "match", path)).resolves.toMatch(/^data:image\/jpeg/);
  });
  it("fails closed when the role lookup fails", async () => {
    mocks.role.mockResolvedValue({ data: true, error: { message: "failure" } });
    await expect(readTelegramMatchProof(client, "admin", "match", path)).rejects.toThrow("access denied");
    expect(mocks.photo).not.toHaveBeenCalled();
  });
});