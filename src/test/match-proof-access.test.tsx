import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ download: vi.fn(), sign: vi.fn(), objectUrl: vi.fn(), revoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { storage: { from: () => ({ download: mocks.download, createSignedUrl: mocks.sign }) } } }));
import { MatchProof } from "@/components/MatchProof";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.download.mockResolvedValue({ data: new Blob(["synthetic image"]), error: null });
  mocks.objectUrl.mockReturnValue("blob:local-proof");
  vi.stubGlobal("URL", { createObjectURL: mocks.objectUrl, revokeObjectURL: mocks.revoke });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("authenticated evidence access", () => {
  it("downloads using current access rules and never creates a shareable signed link", async () => {
    const tree = render(<QueryClientProvider client={new QueryClient()}><MatchProof path="player/match/proof.png" label="Creator screenshot" /></QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: "View Creator screenshot" }));
    await waitFor(() => expect(screen.getByRole("img", { name: "Creator screenshot" })).toHaveAttribute("src", "blob:local-proof"));
    expect(mocks.download).toHaveBeenCalledWith("player/match/proof.png");
    expect(mocks.sign).not.toHaveBeenCalled();
    tree.unmount();
    expect(mocks.revoke).toHaveBeenCalledWith("blob:local-proof");
  });
  it("rechecks access on the next click after a role is revoked", async () => {
    render(<QueryClientProvider client={new QueryClient()}><MatchProof path="player/match/proof.png" label="Creator screenshot" /></QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: "View Creator screenshot" }));
    await screen.findByRole("img", { name: "Creator screenshot" });
    mocks.download.mockResolvedValue({ data: null, error: { message: "Forbidden" } });
    fireEvent.click(screen.getByRole("button", { name: "View Creator screenshot" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Could not open screenshot"));
    expect(mocks.download).toHaveBeenCalledTimes(2);
    expect(mocks.sign).not.toHaveBeenCalled();
  });
});