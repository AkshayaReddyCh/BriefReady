import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

describe("App Phase 1 Dev Connectivity Screen", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders title and displays live backend health status", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ status: "healthy", application: "BriefReady" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<App />);

    expect(
      screen.getByText("BriefReady — Phase 1 Dev Check"),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(
        screen.getByText("Connected (BriefReady: healthy)"),
      ).toBeInTheDocument();
    });
  });
});
