import { sha256 } from "@/lib/crypto";
import { prisma } from "@/lib/db";

export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const keyHash = sha256(key);
  // Keep the row locked until we read this request's count. MySQL evaluates
  // the hits assignment first, so both checks see the previous expiry.
  const { hits } = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      INSERT INTO RateLimit (keyHash, hits, expiresAt)
      VALUES (${keyHash}, 1, TIMESTAMPADD(SECOND, ${windowSeconds}, UTC_TIMESTAMP(3)))
      ON DUPLICATE KEY UPDATE
        hits = IF(expiresAt <= UTC_TIMESTAMP(3), 1, hits + 1),
        expiresAt = IF(expiresAt <= UTC_TIMESTAMP(3),
          TIMESTAMPADD(SECOND, ${windowSeconds}, UTC_TIMESTAMP(3)), expiresAt)
    `;
    return tx.rateLimit.findUniqueOrThrow({ where: { keyHash }, select: { hits: true } });
  });
  return { allowed: hits <= limit, remaining: Math.max(0, limit - hits) };
}
