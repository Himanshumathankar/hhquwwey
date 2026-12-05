import crypto from "node:crypto";
import bcrypt from "bcryptjs";

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || "dev-local-session-secret-change-in-production-healthhack-2027";
}

export function generateRandomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function hashToken(token: string): string {
  return crypto.createHmac("sha256", getSessionSecret()).update(token).digest("hex");
}

export function generateRecoveryKey(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // unambiguous chars
  const segment = (len: number) => {
    const bytes = crypto.randomBytes(len);
    let out = "";
    for (let i = 0; i < len; i++) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
  };
  return `HH27-REC-${segment(4)}-${segment(4)}-${segment(4)}`;
}

export function generateTemporaryPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const special = "!@#$%&*";
  const pick = (pool: string) => pool[crypto.randomBytes(1)[0] % pool.length];
  // Guaranteed to satisfy >8 chars, upper, lower, digit, and special character
  return (
    "HH" +
    pick(upper) +
    pick(lower) +
    pick(lower) +
    pick(digits) +
    pick(digits) +
    pick(special) +
    pick(upper) +
    pick(lower) +
    pick(digits) +
    pick(special)
  );
}

export function hashRecoveryKey(key: string): string {
  const normalized = key.trim().toUpperCase();
  return crypto.createHmac("sha256", getSessionSecret()).update(normalized).digest("hex");
}

export function verifyRecoveryKey(provided: string, storedHash: string): boolean {
  const candidate = hashRecoveryKey(provided);
  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
