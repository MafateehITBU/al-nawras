import { getCloudinaryClient, isCloudinaryConfigured } from "@/lib/cloudinary/client";
import type { CloudinaryAsset } from "@/types";
import type { UploadApiResponse } from "cloudinary";

export interface MediaRef {
  url: string;
  publicId: string;
}

const PLACEHOLDER: MediaRef = {
  url: "/logo.png",
  publicId: "import-placeholder",
};

function extractCloudinaryPublicId(url: string): string | null {
  try {
    const pathname = new URL(url).pathname;
    const marker = "/upload/";
    const idx = pathname.indexOf(marker);
    if (idx === -1) return null;
    let rest = pathname.slice(idx + marker.length);
    rest = rest.replace(/^v\d+\//, "");
    rest = rest.replace(/\.[a-z0-9]+$/i, "");
    return rest || null;
  } catch {
    return null;
  }
}

async function uploadDataUrl(
  dataUrl: string,
  folder: string,
  resourceType: "image" | "raw" = "image",
): Promise<MediaRef | null> {
  if (!isCloudinaryConfigured()) return null;

  const match = /^data:([^;]+);base64,([\s\S]+)$/.exec(dataUrl.trim());
  if (!match) return null;

  const buffer = Buffer.from(match[2]!, "base64");
  const cloudinary = getCloudinaryClient();

  try {
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder, resource_type: resourceType },
        (error, uploadResult) => {
          if (error || !uploadResult) {
            reject(error ?? new Error("Upload failed"));
            return;
          }
          resolve(uploadResult);
        },
      );
      stream.end(buffer);
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
    };
  } catch {
    return null;
  }
}

/**
 * Resolve media for import. Never throws — missing/broken media becomes
 * placeholder (creates) or keeps existing values (updates).
 */
export async function resolveImportMedia(input: {
  url?: string | null;
  publicId?: string | null;
  base64?: string | null;
  folder: string;
  existing?: MediaRef | null;
  resourceType?: "image" | "raw";
}): Promise<MediaRef> {
  const resourceType = input.resourceType ?? "image";
  const publicId = input.publicId?.trim() || "";
  const url = input.url?.trim() || "";
  const base64 = input.base64?.trim() || "";

  if (base64.startsWith("data:")) {
    const uploaded = await uploadDataUrl(base64, input.folder, resourceType);
    if (uploaded) return uploaded;
  }

  if (publicId && url) {
    return { url, publicId };
  }

  if (publicId && isCloudinaryConfigured()) {
    try {
      const cloudinary = getCloudinaryClient();
      const generated = cloudinary.url(publicId, {
        secure: true,
        resource_type: resourceType,
      });
      return { url: generated, publicId };
    } catch {
      // fall through
    }
  }

  if (url) {
    const extracted = extractCloudinaryPublicId(url);
    return {
      url,
      publicId: publicId || extracted || input.existing?.publicId || PLACEHOLDER.publicId,
    };
  }

  if (input.existing?.url && input.existing.publicId) {
    return input.existing;
  }

  return PLACEHOLDER;
}

export function mediaFromAsset(asset: CloudinaryAsset): MediaRef {
  return { url: asset.url, publicId: asset.publicId };
}
