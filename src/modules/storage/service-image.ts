import sharp from "sharp";
import { getSetting, SETTING_KEYS } from "@/lib/settings";
import { approveAndStore, saveUpload } from "./service";

export async function saveServiceImage(file: File, userId: string) {
  const maxMb = Number(await getSetting(SETTING_KEYS.maxUploadMb, "10"));
  if (!file.size || file.size > maxMb * 1024 * 1024) {
    throw Object.assign(new Error("Choose an image up to " + maxMb + " MB."), { status: 400 });
  }
  // Decode and re-encode before approval, so a filename or MIME label alone cannot make a file public.
  const source = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40000000 });
  const meta = await source.metadata().catch(() => null);
  const invalid = Object.assign(new Error("Choose a valid JPG, PNG or WebP image."), { status: 400 });
  if (!meta || !["jpeg", "png", "webp"].includes(meta.format) || file.type !== "image/" + meta.format) throw invalid;
  const bytes = await source.rotate().resize({width:1600, withoutEnlargement:true})
    .flatten({background:"#fff5de"}).jpeg({quality:90}).toBuffer().catch(() => null);
  if (!bytes) throw invalid;
  const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
  const asset = await saveUpload(new File([new Uint8Array(bytes)], name, {type:"image/jpeg"}), userId, "CMS");
  if (!asset.approvedAt) await approveAndStore(asset.id, userId);
  return asset.id;
}
