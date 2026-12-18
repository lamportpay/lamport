/**
 * Encryption for saved sender details (server only). AES-256-GCM with a 32-byte key from
 * SENDER_PROFILE_ENCRYPTION_KEY (Base64). The user's id is bound in as associated data, so
 * a ciphertext copied onto another user's row does not decrypt.
 *
 * Format: "v1:" + Base64(iv[12] | tag[16] | ciphertext). The key never leaves the server;
 * the database only ever holds ciphertext.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const VERSION = "v1:";

export class SenderProfileKeyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SenderProfileKeyError";
  }
}

export function senderProfileKey(env: Record<string, string | undefined> = process.env): Buffer {
  const raw = env["SENDER_PROFILE_ENCRYPTION_KEY"]?.trim();
  if (!raw) throw new SenderProfileKeyError("SENDER_PROFILE_ENCRYPTION_KEY is not set.");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) {
    throw new SenderProfileKeyError(
      "SENDER_PROFILE_ENCRYPTION_KEY must be 32 bytes, Base64 encoded.",
    );
  }
  return key;
}

export function encryptSenderProfile(plain: unknown, userId: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(userId, "utf8"));
  const ct = Buffer.concat([cipher.update(JSON.stringify(plain), "utf8"), cipher.final()]);
  return VERSION + Buffer.concat([iv, cipher.getAuthTag(), ct]).toString("base64");
}

/** Throws when the ciphertext was changed, belongs to another user or used another key. */
export function decryptSenderProfile(ciphertext: string, userId: string, key: Buffer): unknown {
  if (!ciphertext.startsWith(VERSION)) throw new Error("Unknown sender profile format.");
  const raw = Buffer.from(ciphertext.slice(VERSION.length), "base64");
  if (raw.length < 29) throw new Error("Sender profile ciphertext is too short.");
  const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  decipher.setAAD(Buffer.from(userId, "utf8"));
  decipher.setAuthTag(raw.subarray(12, 28));
  const plain = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString(
    "utf8",
  );
  return JSON.parse(plain);
}
