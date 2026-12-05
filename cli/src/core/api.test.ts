import { afterEach, describe, expect, it, vi } from "vitest";
import { createApiClient } from "./api.js";
import type { EnviiConfig } from "./config.js";

const config = {
  vaultId: "a".repeat(64),
  deviceId: "device-1",
  apiUrl: "https://api.example.test",
  salt: "salt",
} as EnviiConfig;

const BACKUP = {
  id: "bkp_0123456789abcdef",
  blob: "AAAA",
  createdAt: "2026-01-01T00:00:00.000Z",
  deviceId: "device-1",
};

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getBackup", () => {
  it("requests /backup/<id> with the vault as bearer token", async () => {
    const fetchMock = mockFetch(200, BACKUP);

    const result = await createApiClient(config).getBackup(BACKUP.id);

    expect(result).toEqual(BACKUP);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      { headers: Record<string, string> },
    ];
    expect(url).toBe("https://api.example.test/backup/bkp_0123456789abcdef");
    expect(init.headers.Authorization).toBe(`Bearer ${config.vaultId}`);
  });

  it("escapes the ID so it can't change the path", async () => {
    const fetchMock = mockFetch(404, { error: "Backup not found" });

    await createApiClient(config).getBackup("../latest?x=1");

    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toBe(
      "https://api.example.test/backup/..%2Flatest%3Fx%3D1",
    );
  });

  it("returns null when the backup isn't found", async () => {
    mockFetch(404, { error: "Backup not found" });

    expect(await createApiClient(config).getBackup(BACKUP.id)).toBeNull();
  });

  it("throws the API's error message for other failures", async () => {
    mockFetch(400, { error: "Invalid backup ID" });

    await expect(createApiClient(config).getBackup("nope")).rejects.toThrow(
      "Invalid backup ID",
    );
  });
});
