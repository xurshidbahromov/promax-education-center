import { createClient } from "@/utils/supabase/client";

/**
 * Compresses an image file in the browser using an offscreen Canvas
 * (max 800px dimension, WebP/JPEG quality ~0.8) so uploads are ~40-90KB instead of 3-5MB.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 800,
  quality = 0.8
): Promise<{ blob: Blob; dataUrl: string; ext: string }> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = bitmapUrl;
    });

    let { width, height } = img;
    if (width > maxDimension || height > maxDimension) {
      if (width >= height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable");
    ctx.drawImage(img, 0, 0, width, height);

    const mime = "image/webp";
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), mime, quality)
    );

    if (blob && blob.size > 0) {
      const dataUrl = canvas.toDataURL(mime, quality);
      return { blob, dataUrl, ext: "webp" };
    }

    const jpegUrl = canvas.toDataURL("image/jpeg", quality);
    const jpegBlob = await (await fetch(jpegUrl)).blob();
    return { blob: jpegBlob, dataUrl: jpegUrl, ext: "jpg" };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

/**
 * Compresses an image and uploads it to Supabase Storage, returning a fast CDN URL.
 * Falls back cleanly to the compressed (~50KB) DataURL if storage buckets disallow upload.
 */
export async function uploadOptimizedImage(
  file: File,
  folder = "shop"
): Promise<string> {
  const { blob, dataUrl, ext } = await compressImageFile(file, 800, 0.8);
  const supabase = createClient();
  const fileName = `${folder}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const contentType = ext === "webp" ? "image/webp" : "image/jpeg";

  const buckets = ["course-images", "test-images", "avatars"] as const;

  for (const bucket of buckets) {
    try {
      let path = `${folder}/${fileName}`;
      if (bucket === "avatars") {
        const { data: userData } = await supabase.auth.getUser();
        if (!userData?.user?.id) continue;
        path = `${userData.user.id}/${fileName}`;
      }

      const { error } = await supabase.storage
        .from(bucket)
        .upload(path, blob, { upsert: true, contentType, cacheControl: "31536000" });

      if (!error) {
        const { data } = supabase.storage.from(bucket).getPublicUrl(path);
        if (data?.publicUrl) {
          return data.publicUrl;
        }
      }
    } catch {
      // Try next bucket
    }
  }

  return dataUrl;
}
