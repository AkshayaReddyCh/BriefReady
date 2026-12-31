import { render, screen } from "@testing-library/react";
import App from "./App";
import { segments } from "./features/evidence/Evidence";
import { fixture } from "./features/analysis/fixture";
import { analyse } from "./services/analysis";
import { vi } from "vitest";
it("starts on the landing page", () => {
  render(<App />);
  expect(screen.getByRole("heading", { name: "BriefReady" })).toBeVisible();
  expect(screen.queryByRole("textbox")).toBeNull();
});
it("matches repeated Unicode text by code point and handles overlaps", () => {
  const finding = fixture.requirements[0];
  const source = "🙂తెలుగు తెలుగు";
  const evidence = [{ start_offset: 8, end_offset: 14, quote: "తెలుగు" }];
  const parts = segments(source, [
    { ...finding, evidence },
    {
      ...finding,
      id: "b",
      evidence: [{ start_offset: 7, end_offset: 14, quote: " తెలుగు" }],
    },
  ]);
  expect(parts.map((s) => s.text).join("")).toBe(source);
  expect(parts.map((s) => s.matches.length)).toEqual([0, 1, 2]);
});
it("discards missing and unverified evidence", () => {
  const f = fixture.requirements[0];
  expect(segments("other", [f])[0].matches).toHaveLength(0);
  expect(
    segments(f.evidence[0].quote, [{ ...f, status: "Missing" }])[0].matches,
  ).toHaveLength(0);
});
it("checks health without transmitting a draft", async () => {
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      new Response('{"status":"healthy","application":"BriefReady"}'),
    );
  await expect(analyse("private")).rejects.toThrow("online");
  expect(fetch).toHaveBeenCalledWith(
    expect.stringMatching(/\/health$/),
    expect.objectContaining({ headers: expect.anything() }),
  );
  expect(JSON.stringify(fetch.mock.calls)).not.toContain("private");
  fetch.mockRestore();
});
