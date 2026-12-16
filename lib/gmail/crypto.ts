import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import type { GmailAccountSlot } from "./types";

const AES_ALGORITHM = "aes-256-gcm";
const IV_BYTE_LENGTH = 12;
const AUTH_TAG_BYTE_LENGTH = 16;
const SUBKEY_BYTE_LENGTH = 32;
const PAYLOAD_VERSION = "v1";
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

const HKDF_SALT = Buffer.from("hireflow-gmail-security-salt-v1", "utf8");
const HKDF_INFO_ENCRYPTION = Buffer.from(
  "hireflow-aes-256-gcm-token-encryption",
  "utf8",
);
const HKDF_INFO_OAUTH_STATE = Buffer.from(
  "hireflow-hmac-sha256-oauth-state",
  "utf8",
);

const STRICT_HEX_64_RE = /^[0-9a-fA-F]{64}$/;
const STRICT_BASE64_RE =
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

export interface OAuthStateCookiePayload {
  userId: string;
  slot: GmailAccountSlot;
  nonce: string;
  codeVerifier: string;
  redirectUri: string;
  issuedAt: number;
}

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error("Gmail cryptography helpers can only run on the server.");
  }
}

export function hasValidEncryptionKey(): boolean {
  assertServerContext();
  try {
    getMasterKey();
    return true;
  } catch {
    return false;
  }
}

function getMasterKey(): Buffer {
  assertServerContext();
  const raw = process.env.GMAIL_TOKEN_ENCRYPTION_KEY?.trim();

  if (!raw) {
    throw new Error(
      "Missing GMAIL_TOKEN_ENCRYPTION_KEY server environment variable.",
    );
  }

  if (STRICT_HEX_64_RE.test(raw)) {
    return Buffer.from(raw, "hex");
  }

  if (STRICT_BASE64_RE.test(raw) && raw.length === 44) {
    const base64Buffer = Buffer.from(raw, "base64");
    if (base64Buffer.length === SUBKEY_BYTE_LENGTH) {
      return base64Buffer;
    }
  }

  throw new Error(
    "Invalid GMAIL_TOKEN_ENCRYPTION_KEY format. Expected a 64-character hex string or a 44-character base64-encoded 32-byte key.",
  );
}

function getEncryptionSubkey(): Buffer {
  const masterKey = getMasterKey();
  return Buffer.from(
    hkdfSync(
      "sha256",
      masterKey,
      HKDF_SALT,
      HKDF_INFO_ENCRYPTION,
      SUBKEY_BYTE_LENGTH,
    ),
  );
}

function getOAuthStateSigningSubkey(): Buffer {
  const masterKey = getMasterKey();
  return Buffer.from(
    hkdfSync(
      "sha256",
      masterKey,
      HKDF_SALT,
      HKDF_INFO_OAUTH_STATE,
      SUBKEY_BYTE_LENGTH,
    ),
  );
}

export function encryptSecret(plaintext: string): string {
  assertServerContext();
  if (!plaintext) {
    throw new Error("Cannot encrypt an empty secret.");
  }

  const key = getEncryptionSubkey();
  const iv = randomBytes(IV_BYTE_LENGTH);
  const cipher = createCipheriv(AES_ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    PAYLOAD_VERSION,
    iv.toString("hex"),
    authTag.toString("hex"),
    encrypted.toString("hex"),
  ].join(".");
}

export function decryptSecret(payload: string): string {
  assertServerContext();
  const parts = payload.split(".");

  if (parts.length !== 4 || parts[0] !== PAYLOAD_VERSION) {
    throw new Error("Invalid encrypted token payload format.");
  }

  const [, ivHex, authTagHex, ciphertextHex] = parts;
  if (
    !/^[0-9a-fA-F]+$/.test(ivHex) ||
    !/^[0-9a-fA-F]+$/.test(authTagHex) ||
    !/^[0-9a-fA-F]+$/.test(ciphertextHex)
  ) {
    throw new Error("Invalid hex encoding in encrypted token payload.");
  }

  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  const ciphertext = Buffer.from(ciphertextHex, "hex");

  if (
    iv.length !== IV_BYTE_LENGTH ||
    authTag.length !== AUTH_TAG_BYTE_LENGTH ||
    ciphertext.length === 0
  ) {
    throw new Error("Corrupted encrypted token payload.");
  }

  const key = getEncryptionSubkey();
  const decipher = createDecipheriv(AES_ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}

export function generatePkcePair(): {
  codeVerifier: string;
  codeChallenge: string;
} {
  assertServerContext();
  const codeVerifier = randomBytes(48).toString("base64url");
  const codeChallenge = createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");

  return { codeVerifier, codeChallenge };
}

function signStateNonce(
  nonce: string,
  userId: string,
  slot: GmailAccountSlot,
): string {
  const signingKey = getOAuthStateSigningSubkey();
  return createHmac("sha256", signingKey)
    .update(`hireflow-gmail-oauth-v1:${nonce}:${userId}:${slot}`)
    .digest("base64url");
}

export function createSignedOAuthTransaction(input: {
  userId: string;
  slot: GmailAccountSlot;
  redirectUri: string;
}): {
  stateParam: string;
  encryptedCookieValue: string;
  codeChallenge: string;
} {
  assertServerContext();
  const nonce = randomBytes(24).toString("base64url");
  const { codeVerifier, codeChallenge } = generatePkcePair();
  const signature = signStateNonce(nonce, input.userId, input.slot);
  const stateParam = `${nonce}.${signature}`;

  const cookiePayload: OAuthStateCookiePayload = {
    userId: input.userId,
    slot: input.slot,
    nonce,
    codeVerifier,
    redirectUri: input.redirectUri,
    issuedAt: Date.now(),
  };

  return {
    stateParam,
    encryptedCookieValue: encryptSecret(JSON.stringify(cookiePayload)),
    codeChallenge,
  };
}

export function verifySignedOAuthTransaction(input: {
  stateParam: string | null;
  encryptedCookieValue: string | undefined;
  authenticatedUserId: string;
}): OAuthStateCookiePayload {
  assertServerContext();

  if (!input.stateParam || !input.encryptedCookieValue) {
    throw new Error(
      "Missing OAuth state or verification cookie. Please restart the connection from Settings.",
    );
  }

  const stateParts = input.stateParam.split(".");
  if (stateParts.length !== 2) {
    throw new Error("Malformed OAuth state parameter.");
  }

  const [stateNonce, stateSignature] = stateParts;

  let cookiePayload: OAuthStateCookiePayload;
  try {
    cookiePayload = JSON.parse(
      decryptSecret(input.encryptedCookieValue),
    ) as OAuthStateCookiePayload;
  } catch {
    throw new Error("Invalid or tampered OAuth verification cookie.");
  }

  if (cookiePayload.userId !== input.authenticatedUserId) {
    throw new Error("OAuth session does not match the signed-in user.");
  }

  if (
    typeof cookiePayload.issuedAt !== "number" ||
    Date.now() - cookiePayload.issuedAt > OAUTH_STATE_TTL_MS
  ) {
    throw new Error("OAuth authorization session expired. Please try again.");
  }

  const nonceBufA = Buffer.from(stateNonce, "utf8");
  const nonceBufB = Buffer.from(cookiePayload.nonce, "utf8");
  if (
    nonceBufA.length !== nonceBufB.length ||
    !timingSafeEqual(nonceBufA, nonceBufB)
  ) {
    throw new Error("OAuth state mismatch detected.");
  }

  const expectedSig = signStateNonce(
    cookiePayload.nonce,
    cookiePayload.userId,
    cookiePayload.slot,
  );
  const sigBufA = Buffer.from(stateSignature, "utf8");
  const sigBufB = Buffer.from(expectedSig, "utf8");

  if (sigBufA.length !== sigBufB.length || !timingSafeEqual(sigBufA, sigBufB)) {
    throw new Error("OAuth state signature verification failed.");
  }

  return cookiePayload;
}
