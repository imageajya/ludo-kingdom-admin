import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ signInWithPassword: vi.fn(), getUser: vi.fn(), rpc: vi.fn(), signOut: vi.fn(), profile: vi.fn(), resetPasswordForEmail: vi.fn(), updateUser: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: mocks, rpc: mocks.rpc,
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mocks.profile }) }) }),
} }));
import { loginAdmin, updateAdminPassword } from "@/lib/admin-auth";
describe("Admin password sign-in", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.signInWithPassword.mockResolvedValue({ data: { session: {} }, error: null });
    mocks.getUser.mockResolvedValue({ data: { user: { id: "verified-user" } }, error: null });
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    mocks.profile.mockResolvedValue({ data: { is_blocked: false }, error: null });
    mocks.updateUser.mockResolvedValue({ error: null });
  });
  it("requires the verified account's admin role", async () => {
    await loginAdmin(" owner@example.test ", "synthetic-password");
    expect(mocks.rpc).toHaveBeenCalledWith("has_role", { _user_id: "verified-user", _role: "admin" });
  });
  it("rejects and signs out a player account", async () => {
    mocks.rpc.mockResolvedValue({ data: false, error: null });
    await expect(loginAdmin("player@example.test", "synthetic-password")).rejects.toThrow("admin access");
    expect(mocks.signOut).toHaveBeenCalledOnce();
  });
  it("rejects blocked admins", async () => {
    mocks.profile.mockResolvedValue({ data: { is_blocked: true }, error: null });
    await expect(loginAdmin("owner@example.test", "synthetic-password")).rejects.toThrow("admin access");
  });
  it("does not set a password without a verified admin session", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(updateAdminPassword("synthetic-password")).rejects.toThrow("login");
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });
  it("requires a twelve-character new password", async () => {
    await expect(updateAdminPassword("short")).rejects.toThrow("12");
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });
});