// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const replaceMock = vi.fn();
const handleSsoMock = vi.fn(() => <div data-testid="handle-sso-callback" />);
const reloadMock = vi.fn();
const finalizeSignInMock = vi.fn();
const ticketMock = vi.fn();
const ticketFinalizeMock = vi.fn();
const setActiveMock = vi.fn();
const signUpCreateMock = vi.fn();
const signUpFinalizeMock = vi.fn();

const mockSignIn = {
  ticket: ticketMock,
  finalize: ticketFinalizeMock,
};

const mockSignUp = {
  createdSessionId: null as string | null,
  status: null as string | null,
  create: signUpCreateMock,
  finalize: signUpFinalizeMock,
};

const mockClerk = {
  loaded: true,
  session: null as unknown,
  setActive: setActiveMock,
  client: {
    signIn: {
      reload: reloadMock,
    },
  },
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock }),
}));

vi.mock("@clerk/nextjs", () => ({
  HandleSSOCallback: () => handleSsoMock(),
  useClerk: () => mockClerk,
  useSignIn: () => ({ signIn: mockSignIn }),
  useSignUp: () => ({ signUp: mockSignUp }),
}));

describe("SsoCallbackPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSignUp.createdSessionId = null;
    mockSignUp.status = null;
    mockClerk.loaded = true;
    mockClerk.session = null;
    window.history.replaceState({}, "", "/signin/sso-callback/");
  });

  it("completes browser-handoff sign-in via signIn.ticket when ?ticket= is present", async () => {
    window.history.replaceState({}, "", "/signin/sso-callback/?ticket=tok_abc123");
    ticketMock.mockResolvedValue({ error: null });
    ticketFinalizeMock.mockResolvedValue({ error: null });

    const { default: SsoCallbackPage } = await import("./page");
    render(<SsoCallbackPage />);

    await waitFor(() => {
      expect(ticketMock).toHaveBeenCalledTimes(1);
      expect(ticketMock).toHaveBeenCalledWith({ ticket: "tok_abc123" });
      expect(ticketFinalizeMock).toHaveBeenCalledTimes(1);
    });
    expect(handleSsoMock).not.toHaveBeenCalled();
    expect(reloadMock).not.toHaveBeenCalled();
  });

  it("redeems rotating_token_nonce via signIn.reload instead of mounting HandleSSOCallback", async () => {
    window.history.replaceState({}, "", "/signin/sso-callback/?rotating_token_nonce=nonce-123");
    finalizeSignInMock.mockResolvedValue({ error: null });
    reloadMock.mockResolvedValue({
      __internal_future: {
        firstFactorVerification: { status: "verified" },
        createdSessionId: "sess_1",
        finalize: finalizeSignInMock,
      },
    });

    const { default: SsoCallbackPage } = await import("./page");
    render(<SsoCallbackPage />);

    await waitFor(() => {
      expect(reloadMock).toHaveBeenCalledTimes(1);
      expect(reloadMock).toHaveBeenCalledWith({ rotatingTokenNonce: "nonce-123" });
      expect(finalizeSignInMock).toHaveBeenCalledTimes(1);
    });
    expect(handleSsoMock).not.toHaveBeenCalled();
  });

  it("transfers a new Google user to signUp when firstFactorVerification is transferable", async () => {
    window.history.replaceState({}, "", "/signin/sso-callback/?rotating_token_nonce=nonce-new");
    signUpCreateMock.mockImplementation(async () => {
      mockSignUp.createdSessionId = "sess_new";
      return { error: null };
    });
    signUpFinalizeMock.mockResolvedValue({ error: null });
    reloadMock.mockResolvedValue({
      __internal_future: {
        firstFactorVerification: { status: "transferable" },
        createdSessionId: null,
        finalize: finalizeSignInMock,
      },
    });

    const { default: SsoCallbackPage } = await import("./page");
    render(<SsoCallbackPage />);

    await waitFor(() => {
      expect(signUpCreateMock).toHaveBeenCalledWith({ transfer: true });
      expect(signUpFinalizeMock).toHaveBeenCalledTimes(1);
    });
  });

  it("shows an error alert instead of silently looping when OAuth returns an error", async () => {
    window.history.replaceState({}, "", "/signin/sso-callback/?error_description=Access+denied");

    const { default: SsoCallbackPage } = await import("./page");
    render(<SsoCallbackPage />);

    expect(screen.getByRole("alert").textContent).toContain("Access denied");
    expect(handleSsoMock).not.toHaveBeenCalled();
  });

  it("falls back to HandleSSOCallback for normal web OAuth without rotating_token_nonce", async () => {
    window.history.replaceState({}, "", "/signin/sso-callback/");

    const { default: SsoCallbackPage } = await import("./page");
    render(<SsoCallbackPage />);

    expect(screen.getByTestId("handle-sso-callback")).toBeTruthy();
    expect(reloadMock).not.toHaveBeenCalled();
  });
});
