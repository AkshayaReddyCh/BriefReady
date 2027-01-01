import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { restoreGuest } from "./auth";

beforeEach(() => {
  document.cookie = "briefready_guest_csrf=test; path=/";
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = "briefready_guest_csrf=; max-age=0; path=/";
});
it("starts a new guest without an unauthenticated probe", async () => {
  document.cookie = "briefready_guest_csrf=; max-age=0; path=/";
  const request = vi
    .fn()
    .mockResolvedValue(Response.json({ status: "active" }));
  vi.stubGlobal("fetch", request);
  await restoreGuest();
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][1].method).toBe("POST");
});

it("keeps an active guest credential across workspace visits", async () => {
  const request = vi
    .fn()
    .mockResolvedValue(Response.json({ status: "active" }));
  vi.stubGlobal("fetch", request);
  expect(await restoreGuest()).toEqual({ status: "active" });
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(
    expect.stringMatching(/\/auth\/guest$/),
    expect.objectContaining({ credentials: "include" }),
  );
});

it("creates a guest only when the credential is missing or expired", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ status: "active" }));
  vi.stubGlobal("fetch", request);
  await restoreGuest();
  expect(request.mock.calls[1][1]).toMatchObject({
    method: "POST",
    credentials: "include",
  });
});

it("does not replace guest cookies on a service outage", async () => {
  const request = vi
    .fn()
    .mockResolvedValue(new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", request);
  await expect(restoreGuest()).rejects.toThrow("Guest session unavailable");
  expect(request).toHaveBeenCalledTimes(1);
});
