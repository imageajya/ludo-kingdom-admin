import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ download: vi.fn(), sign: vi.fn(), objectUrl: vi.fn(), revoke: vi.fn(), telegram: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/match-proof.functions", () => ({ getTelegramMatchProofFn: mocks.telegram }));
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
  it("fetches a Telegram screenshot only after clicking the named button and shows its own upload time", async () => {
    const betId = "00000000-0000-4000-8000-000000000001";
    const path = `player/${betId}/tg_photo-id.jpg#uploaded=2026-12-23T06:40:00.000Z`;
    mocks.telegram.mockResolvedValue("data:image/png;base64,cGhvdG8=");
    render(<QueryClientProvider client={new QueryClient()}><MatchProof betId={betId} path={path} label="Amit win screenshot" /></QueryClientProvider>);
    expect(screen.queryByRole("img")).toBeNull();
    expect(mocks.telegram).not.toHaveBeenCalled();
    expect(screen.getByText(/Uploaded:/)).toHaveTextContent("23 Dec 2026");
    expect(screen.getByText(/Uploaded:/)).toHaveTextContent("12:10:00 pm IST");
    fireEvent.click(screen.getByRole("button", { name: "View Amit win screenshot" }));
    expect(await screen.findByRole("img", { name: "Amit win screenshot" })).toHaveAttribute("src", "data:image/png;base64,cGhvdG8=");
    expect(mocks.telegram).toHaveBeenCalledWith({ data: { betId, path } });
    expect(mocks.download).not.toHaveBeenCalled();
  });
  it("does not invent an upload time for older Telegram photos", () => {
    render(<QueryClientProvider client={new QueryClient()}><MatchProof betId="00000000-0000-4000-8000-000000000001" path="tg:old-photo" label="Amit win screenshot" /></QueryClientProvider>);
    expect(screen.getByText("Upload time not recorded")).toBeVisible();
    expect(screen.queryByRole("img")).toBeNull();
  });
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