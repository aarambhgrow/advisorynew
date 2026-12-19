import { createHmac, timingSafeEqual } from "crypto";

const TTL_SECONDS = 300;

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 16) {
    throw new Error("SESSION_SECRET is not configured");
  }
  return value;
}

export function signDownloadToken(assetId: string, userId: string, ttlSeconds = TTL_SECONDS) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${assetId}.${userId}.${exp}`;
  const signature = createHmac("sha256", secret()).update(payload).digest("hex");
  return {
    token: `${payload}.${signature}`,
    expiresAt: new Date(exp * 1000).toISOString(),
    url: `/api/v1/media/${assetId}?token=${encodeURIComponent(`${payload}.${signature}`)}`,
  };
}

export function verifyDownloadToken(token: string) {
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [assetId, userId, exp, signature] = parts;
  if (!assetId || !userId || !exp || !signature) return null;
  const expected = createHmac("sha256", secret()).update(`${assetId}.${userId}.${exp}`).digest("hex");
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  if (Number(exp) < Math.floor(Date.now() / 1000)) return null;
  return { assetId, userId };
}
