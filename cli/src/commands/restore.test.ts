import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getLatestBackup: vi.fn(),
  getBackup: vi.fn(),
}));

vi.mock("../core/config.js", () => ({
  loadConfig: async () => ({ vaultId: "v", salt: "s", apiUrl: "http://x" }),
}));
vi.mock("../core/api.js", () => ({ createApiClient: () => api }));
vi.mock("../utils/prompts.js", () => ({
  inputRecoveryPhrase: async () => "phrase",
}));
vi.mock("../core/crypto.js", () => ({
  verifyRecoveryPhrase: () => true,
  extractSaltFromBackup: () => "salt",
  deriveKey: async () => "key",
  decryptBackup: async () => JSON.stringify({ projects: [] }),
}));
vi.mock("../core/scanner.js", () => ({
  scanDirectory: async () => ({ projects: [] }),
  buildFingerprintMap: () => new Map(),
  buildNameMap: () => new Map(),
}));
vi.mock("../utils/logger.js", () => {
  const spinner = { succeed: vi.fn(), fail: vi.fn() };
  return {
    logger: {
      header: vi.fn(),
      info: vi.fn(),
      error: vi.fn(),
      warn: vi.fn(),
      log: vi.fn(),
      dim: vi.fn(),
      success: vi.fn(),
      newline: vi.fn(),
      spinner: vi.fn(() => spinner),
    },
  };
});

import { restoreCommand } from "./restore.js";
import { logger } from "../utils/logger.js";

const BACKUP = {
  id: "bkp_0123456789abcdef",
  blob: "AAAA",
  createdAt: "2026-01-01T00:00:00.000Z",
  deviceId: "device-1",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(process, "exit").mockImplementation(((code?: number) => {
    throw new Error(`exit ${code}`);
  }) as never);
});

describe("restoreCommand --backup", () => {
  it("fetches the latest backup when no ID is given", async () => {
    api.getLatestBackup.mockResolvedValue(BACKUP);

    await restoreCommand({});

    expect(api.getLatestBackup).toHaveBeenCalledTimes(1);
    expect(api.getBackup).not.toHaveBeenCalled();
  });

  it("fetches the chosen backup instead of the latest", async () => {
    api.getBackup.mockResolvedValue(BACKUP);

    await restoreCommand({ backup: BACKUP.id });

    expect(api.getBackup).toHaveBeenCalledWith(BACKUP.id);
    expect(api.getLatestBackup).not.toHaveBeenCalled();
  });

  it("reports an unknown ID and points to `envii list`", async () => {
    api.getBackup.mockResolvedValue(null);

    await expect(restoreCommand({ backup: "bkp_ffffffffffffffff" })).rejects
      .toThrow("exit 1");

    const spinner = vi.mocked(logger.spinner).mock.results[1].value;
    expect(spinner.fail).toHaveBeenCalledWith(
      "Backup bkp_ffffffffffffffff not found",
    );
    expect(logger.info).toHaveBeenCalledWith(
      "Run `envii list` to see the IDs of your backups.",
    );
    expect(api.getLatestBackup).not.toHaveBeenCalled();
  });
});
