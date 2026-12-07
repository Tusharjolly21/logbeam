import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Encrypts secrets that LogBeam must read back later, such as a payment provider's webhook
 * signing secret (unlike our own keys, it cannot be stored as a hash). AES-256-GCM with a random
 * 96-bit nonce per secret; the output is "v1.<nonce>.<ciphertext+tag>" in base64url, so the
 * format can change later without guessing.
 */
export interface SecretBox {
  seal(plaintext: string): string;
  /** Null when the value was not sealed with this key or was changed. */
  open(sealed: string): string | null;
}

const VERSION = "v1";
const NONCE_BYTES = 12;
const TAG_BYTES = 16;

/** Reads a 32-byte key given as base64 or base64url, or null when it is missing or the wrong size. */
export function parseSecretKey(value: string | undefined): Buffer | null {
  if (!value) return null;
  const key = Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  return key.length === 32 ? key : null;
}

export function createSecretBox(key: Buffer): SecretBox {
  if (key.length !== 32) throw new Error("secret box key must be 32 bytes");
  return {
    seal(plaintext) {
      const nonce = randomBytes(NONCE_BYTES);
      const cipher = createCipheriv("aes-256-gcm", key, nonce);
      const body = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final(), cipher.getAuthTag()]);
      return `${VERSION}.${nonce.toString("base64url")}.${body.toString("base64url")}`;
    },
    open(sealed) {
      const [version, nonceText, bodyText] = sealed.split(".");
      if (version !== VERSION || !nonceText || !bodyText) return null;
      const nonce = Buffer.from(nonceText, "base64url");
      const body = Buffer.from(bodyText, "base64url");
      if (nonce.length !== NONCE_BYTES || body.length < TAG_BYTES) return null;
      try {
        const decipher = createDecipheriv("aes-256-gcm", key, nonce);
        decipher.setAuthTag(body.subarray(body.length - TAG_BYTES));
        return Buffer.concat([decipher.update(body.subarray(0, body.length - TAG_BYTES)), decipher.final()]).toString("utf8");
      } catch {
        return null;
      }
    },
  };
}
