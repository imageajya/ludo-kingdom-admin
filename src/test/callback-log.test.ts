// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn(), role: vi.fn(), read: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { getUser: mocks.user }, rpc: mocks.role }) }));
vi.mock("@/lib/mxpay-config.server", () => ({ readCallbackLog: mocks.read }));
import { adminCallbackLog } from "@/lib/callback-log.server";
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("SUPABASE_URL", "https://test.invalid");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "synthetic-public-key");
  mocks.user.mockResolvedValue({ data: { user: { id: "caller" } }, error: null });
  mocks.role.mockResolvedValue({ data: false, error: null });
  mocks.read.mockResolvedValue("private log");
});
describe("callback log access", () => {
  it("does not read logs without a session", async () => {
    expect((await adminCallbackLog(new Request("https://test.invalid"))).status).toBe(401);
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it("does not trust an invalid token", async () => {
    mocks.user.mockResolvedValue({ data: { user: null }, error: {} });
    expect((await adminCallbackLog(new Request("https://test.invalid", { headers: { Authorization: "Bearer fake" } }))).status).toBe(401);
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it("rejects a signed-in non-admin", async () => {
    expect((await adminCallbackLog(new Request("https://test.invalid", { headers: { Authorization: "Bearer fake" } }))).status).toBe(403);
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it("checks the verified caller's role before returning an uncached log", async () => {
    mocks.role.mockResolvedValue({ data: true, error: null });
    const response = await adminCallbackLog(new Request("https://test.invalid", { headers: { Authorization: "Bearer fake" } }));
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("private log");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(mocks.role).toHaveBeenCalledWith("has_role", { _user_id: "caller", _role: "admin" });
  });
});