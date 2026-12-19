import { createHash } from "crypto";
import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import path from "path";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { prisma } from "@/lib/db";
import { getSetting, SETTING_KEYS } from "@/lib/settings";

const BLOCKED = ["application/x-msdownload", "application/x-sh", "text/html"];

export async function storageRoot() {
  const configured = await getSetting(SETTING_KEYS.localRoot, process.env.LOCAL_STORAGE_ROOT || "./storage/private");
  const root = path.resolve(configured);
  await mkdir(root, { recursive: true });
  return root;
}

export async function saveUpload(file: File, uploadedById: string, visibility: "PRIVATE" | "CMS" = "PRIVATE") {
  const allowed = (await getSetting(SETTING_KEYS.allowedMime, "application/pdf,image/jpeg,image/png,image/webp")).split(",");
  const maxMb = Number(await getSetting(SETTING_KEYS.maxUploadMb, "10"));
  if (!allowed.includes(file.type) || BLOCKED.includes(file.type)) {
    throw Object.assign(new Error("This file type is not allowed"), { status: 400 });
  }
  if (file.size > maxMb * 1024 * 1024) {
    throw Object.assign(new Error("File is larger than the allowed size"), { status: 400 });
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  const checksum = createHash("sha256").update(buffer).digest("hex");
  const existing = await prisma.mediaAsset.findFirst({ where: { checksum, visibility } });
  if (existing) return existing;

  const root = await storageRoot();
  const filename = `${checksum}-${Date.now()}`;
  const localPath = path.join(root, filename);
  await writeFile(localPath, buffer);
  return prisma.mediaAsset.create({
    data: {
      originalName: file.name,
      mimeType: file.type,
      sizeBytes: buffer.length,
      checksum,
      visibility,
      storageState: "LOCAL",
      localPath,
      uploadedById,
    },
  });
}

async function r2Client() {
  const accountId = await getSetting(SETTING_KEYS.r2AccountId);
  const accessKey = await getSetting(SETTING_KEYS.r2AccessKey);
  const secretKey = await getSetting(SETTING_KEYS.r2SecretKey);
  const bucket = await getSetting(SETTING_KEYS.r2Bucket);
  if (!accountId || !accessKey || !secretKey || !bucket) return null;
  return {
    bucket,
    client: new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
    }),
  };
}

export async function approveAndStore(assetId: string, approvedById: string) {
  const asset = await prisma.mediaAsset.findUnique({ where: { id: assetId } });
  if (!asset) throw Object.assign(new Error("File not found"), { status: 404 });
  let buffer = asset.localPath ? await readFile(asset.localPath) : null;
  if (!buffer && asset.r2Key) return asset;

  if (buffer && asset.mimeType.startsWith("image/")) {
    const maxWidth = Number(await getSetting(SETTING_KEYS.imageMaxWidth, "2000"));
    const quality = Number(await getSetting(SETTING_KEYS.imageQuality, "82"));
    buffer = await sharp(buffer).rotate().resize({ width: maxWidth, withoutEnlargement: true }).jpeg({ quality }).toBuffer();
  } else if (buffer && asset.mimeType === "application/pdf") {
    try {
      const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
      buffer = Buffer.from(await pdf.save({ useObjectStreams: true }));
    } catch {
      // Keep the original PDF when it cannot be rewritten safely.
    }
  }

  const r2 = await r2Client();
  if (!r2 || !buffer) {
    return prisma.mediaAsset.update({
      where: { id: asset.id },
      data: { approvedById, approvedAt: new Date(), storageState: "R2_PENDING" },
    });
  }

  const key = `approved/${asset.checksum}`;
  try {
    await r2.client.send(new PutObjectCommand({ Bucket: r2.bucket, Key: key, Body: buffer, ContentType: asset.mimeType }));
    if (asset.localPath) await unlink(asset.localPath).catch(() => undefined);
    return prisma.mediaAsset.update({
      where: { id: asset.id },
      data: {
        approvedById,
        approvedAt: new Date(),
        storageState: "R2",
        r2Key: key,
        localPath: null,
        sizeBytes: buffer.length,
      },
    });
  } catch {
    if (asset.localPath && buffer) await writeFile(asset.localPath, buffer);
    return prisma.mediaAsset.update({
      where: { id: asset.id },
      data: { approvedById, approvedAt: new Date(), storageState: "R2_PENDING" },
    });
  }
}

export async function retryPendingR2() {
  const r2Ready = Boolean(await r2Client());
  if (!r2Ready) return { retried: 0, moved: 0 };
  const pending = await prisma.mediaAsset.findMany({ where: { storageState: "R2_PENDING" }, take: 50 });
  let moved = 0;
  for (const asset of pending) {
    const updated = await approveAndStore(asset.id, asset.approvedById || asset.uploadedById || "system");
    if (updated.storageState === "R2") moved += 1;
  }
  return { retried: pending.length, moved };
}

export async function readAssetBytes(assetId: string) {
  const asset = await prisma.mediaAsset.findUnique({ where: { id: assetId } });
  if (!asset) throw Object.assign(new Error("File not found"), { status: 404 });
  if (asset.localPath) {
    return { asset, bytes: await readFile(asset.localPath) };
  }
  const r2 = await r2Client();
  if (!r2 || !asset.r2Key) throw Object.assign(new Error("File is not available"), { status: 404 });
  const object = await r2.client.send(new GetObjectCommand({ Bucket: r2.bucket, Key: asset.r2Key }));
  const bytes = Buffer.from(await object.Body!.transformToByteArray());
  return { asset, bytes };
}
