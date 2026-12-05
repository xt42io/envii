import { randomBytes } from "crypto";
import { describe, expect, it } from "vitest";
import {
  decryptBackup,
  deriveKey,
  encryptBackup,
  extractSaltFromBackup,
  generateSalt,
  generateVaultId,
  getSizes,
  verifyRecoveryPhrase,
} from "./crypto.js";

const PHRASE =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const OTHER_PHRASE =
  "legal winner thank year wave sausage worth useful legal winner thank yellow";

// Byte lengths of the backup blob: salt + IV + ciphertext + auth tag
const SALT_LENGTH = 32;
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

const BACKUP_JSON = JSON.stringify({
  version: 1,
  projects: [
    {
      name: "my-api",
      envs: [
        {
          filename: ".env",
          content: "API_KEY=secret\nDATABASE_URL=postgres://localhost/db\n",
        },
        { filename: "apps/web/.env.local", content: "GREETING=héllo 👋\n" },
      ],
    },
  ],
});

// A fixed random key avoids running PBKDF2 (600k iterations) in every test
function testKey(): Buffer {
  return randomBytes(32);
}

// Flip one bit of the decoded blob at the given byte offset
function flipByte(blob: string, offset: number): string {
  const bytes = Buffer.from(blob, "base64");
  bytes[offset] ^= 0x01;
  return bytes.toString("base64");
}

describe("verifyRecoveryPhrase", () => {
  it("accepts the valid phrase used to create the vault", () => {
    expect(verifyRecoveryPhrase(PHRASE, generateVaultId(PHRASE))).toBe(true);
  });

  it("rejects a different valid recovery phrase", () => {
    expect(verifyRecoveryPhrase(OTHER_PHRASE, generateVaultId(PHRASE))).toBe(
      false,
    );
  });

  it("rejects arbitrary twelve-word input", () => {
    const arbitraryPhrase = Array(12).fill("random").join(" ");

    expect(verifyRecoveryPhrase(arbitraryPhrase, generateVaultId(PHRASE))).toBe(
      false,
    );
  });
});

describe("encryptBackup and decryptBackup", () => {
  it("round-trips the backup content", async () => {
    const key = testKey();
    const blob = await encryptBackup(BACKUP_JSON, key, generateSalt());

    expect(await decryptBackup(blob, key)).toBe(BACKUP_JSON);
  });

  it("produces salt + IV + ciphertext + auth tag", async () => {
    const salt = generateSalt();
    const blob = await encryptBackup(BACKUP_JSON, testKey(), salt);
    const bytes = Buffer.from(blob, "base64");
    const { compressed } = await getSizes(BACKUP_JSON);

    expect(bytes.subarray(0, SALT_LENGTH).toString("base64")).toBe(salt);
    expect(bytes.length).toBe(
      SALT_LENGTH + IV_LENGTH + compressed + AUTH_TAG_LENGTH,
    );
  });

  it("uses a fresh IV for every backup", async () => {
    const key = testKey();
    const salt = generateSalt();
    const first = await encryptBackup(BACKUP_JSON, key, salt);
    const second = await encryptBackup(BACKUP_JSON, key, salt);

    expect(first).not.toBe(second);
    expect(await decryptBackup(second, key)).toBe(BACKUP_JSON);
  });

  it("fails with the wrong key", async () => {
    const blob = await encryptBackup(BACKUP_JSON, testKey(), generateSalt());

    await expect(decryptBackup(blob, testKey())).rejects.toThrow(
      "unable to authenticate data",
    );
  });

  it.each([
    ["IV", SALT_LENGTH],
    ["ciphertext", SALT_LENGTH + IV_LENGTH + 4],
    ["auth tag", -1],
  ])("fails when a byte of the %s is changed", async (_part, offset) => {
    const key = testKey();
    const blob = await encryptBackup(BACKUP_JSON, key, generateSalt());
    const length = Buffer.from(blob, "base64").length;
    const tampered = flipByte(blob, offset < 0 ? length + offset : offset);

    // GCM authentication failure, not some unrelated error.
    await expect(decryptBackup(tampered, key)).rejects.toThrow(
      "unable to authenticate data",
    );
  });

  it("rejects a blob too short to hold an IV and auth tag", async () => {
    const truncated = Buffer.alloc(SALT_LENGTH + IV_LENGTH).toString("base64");

    await expect(decryptBackup(truncated, testKey())).rejects.toThrow(
      "too short",
    );
  });
});

describe("extractSaltFromBackup", () => {
  it("returns the salt the backup was encrypted with", async () => {
    const salt = generateSalt();
    const blob = await encryptBackup(BACKUP_JSON, testKey(), salt);

    expect(extractSaltFromBackup(blob)).toBe(salt);
  });
});

describe("deriveKey", () => {
  // Mirrors restore: the salt comes from the blob, not the local config.
  // Each derivation runs PBKDF2 with 600k iterations, so allow extra time.
  it(
    "re-derives the backup key from the phrase and the blob's salt",
    async () => {
      const salt = generateSalt();
      const key = await deriveKey(PHRASE, salt);
      const blob = await encryptBackup(BACKUP_JSON, key, salt);

      const restoredKey = await deriveKey(PHRASE, extractSaltFromBackup(blob));
      expect(restoredKey.length).toBe(32);
      expect(restoredKey.equals(key)).toBe(true);
      expect(await decryptBackup(blob, restoredKey)).toBe(BACKUP_JSON);

      const otherKey = await deriveKey(OTHER_PHRASE, salt);
      await expect(decryptBackup(blob, otherKey)).rejects.toThrow();
    },
    30_000,
  );
});
