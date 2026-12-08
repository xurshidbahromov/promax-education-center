export type VideoProvider =
  | "youtube"
  | "vimeo"
  | "gdrive"
  | "loom"
  | "rutube"
  | "kinescope"
  | "direct"
  | "embed"
  | "invalid";

export interface ParsedVideoSource {
  provider: VideoProvider;
  videoId?: string;
  embedUrl: string;
  originalUrl: string;
  thumbnailUrl?: string;
  label: string;
  supportsAutoProgress: boolean;
}

const DIRECT_VIDEO_EXT = /\.(mp4|webm|ogg|ogv|mov|m4v)(\?.*)?$/i;
const BARE_YT_ID = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Clean raw input (handles accidental iframe HTML paste, missing protocol, whitespace).
 */
export function extractRawVideoUrl(input: string): string {
  const trimmed = (input || "").trim();
  if (!trimmed) return "";

  // If teacher pasted an entire <iframe src="..."> embed code, extract src!
  const iframeSrcMatch = trimmed.match(/<iframe[^>]+src=["']([^"']+)["']/i);
  if (iframeSrcMatch?.[1]) {
    return iframeSrcMatch[1].trim();
  }

  // Bare 11-char YouTube ID
  if (BARE_YT_ID.test(trimmed)) {
    return `https://www.youtube.com/watch?v=${trimmed}`;
  }

  // Missing protocol (e.g. "youtu.be/abc" or "www.youtube.com/watch?v=abc")
  if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith("/")) {
    return `https://${trimmed}`;
  }

  return trimmed;
}

/**
 * Universal video URL parser supporting:
 * - YouTube: watch?v=, youtu.be/, /shorts/, /live/, /embed/, /v/, m.youtube.com, studio.youtube.com/video/<id>, youtube-nocookie.com
 * - Vimeo: vimeo.com/<id>, vimeo.com/channels/.../<id>, player.vimeo.com/video/<id>
 * - Google Drive: drive.google.com/file/d/<id>/view -> /preview
 * - Loom: loom.com/share/<id> -> /embed/<id>
 * - Rutube: rutube.ru/video/<id> -> /play/embed/<id>
 * - Kinescope: kinescope.io/<id> -> /embed/<id>
 * - Direct video files (.mp4, .webm, .mov, Supabase Storage video URLs)
 */
export function parseVideoUrl(rawInput: string): ParsedVideoSource {
  const originalUrl = extractRawVideoUrl(rawInput);
  if (!originalUrl) {
    return {
      provider: "invalid",
      embedUrl: "",
      originalUrl: "",
      label: "Havola kiritilmagan",
      supportsAutoProgress: false,
    };
  }

  // Direct HTML5 video files
  if (DIRECT_VIDEO_EXT.test(originalUrl)) {
    return {
      provider: "direct",
      embedUrl: originalUrl,
      originalUrl,
      label: "To'g'ridan-to'g'ri video",
      supportsAutoProgress: true,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(originalUrl);
  } catch {
    return {
      provider: "invalid",
      embedUrl: "",
      originalUrl,
      label: "Noto'g'ri havola formati",
      supportsAutoProgress: false,
    };
  }

  const host = parsed.hostname.toLowerCase().replace(/^(www\.|m\.)/, "");
  const path = parsed.pathname;

  // 1. YouTube (all variants including Studio, Shorts, Live, Embed, Mobile, NoCookie)
  if (
    host === "youtu.be" ||
    host === "youtube.com" ||
    host === "youtube-nocookie.com" ||
    host === "studio.youtube.com" ||
    host === "music.youtube.com"
  ) {
    let ytId: string | null = null;

    if (host === "youtu.be") {
      ytId = path.replace(/^\/+/, "").split("/")[0] || null;
    } else if (host === "studio.youtube.com") {
      // studio.youtube.com/video/<id>/edit
      const match = path.match(/^\/video\/([a-zA-Z0-9_-]{11})/);
      ytId = match?.[1] || null;
    } else if (path.startsWith("/watch")) {
      ytId = parsed.searchParams.get("v");
    } else if (
      path.startsWith("/embed/") ||
      path.startsWith("/shorts/") ||
      path.startsWith("/live/") ||
      path.startsWith("/v/")
    ) {
      ytId = path.split("/")[2] || null;
    }

    if (ytId) {
      ytId = ytId.split(/[?&#/]/)[0];
    }

    if (ytId && BARE_YT_ID.test(ytId)) {
      return {
        provider: "youtube",
        videoId: ytId,
        embedUrl: `https://www.youtube.com/embed/${ytId}?rel=0&modestbranding=1&playsinline=1&fs=1&enablejsapi=1`,
        originalUrl: `https://www.youtube.com/watch?v=${ytId}`,
        thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
        label: "YouTube Video",
        supportsAutoProgress: true,
      };
    }

    return {
      provider: "invalid",
      embedUrl: "",
      originalUrl,
      label: "YouTube video ID topilmadi",
      supportsAutoProgress: false,
    };
  }

  // 2. Vimeo
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const vimeoMatch = path.match(/\/(?:video\/|channels\/[^/]+\/|groups\/[^/]+\/videos\/|manage\/videos\/)?(\d+)/);
    const vimeoId = vimeoMatch?.[1];
    if (vimeoId) {
      // Preserve optional private hash parameter if present (vimeo.com/123456/abcdef)
      const hashMatch = path.match(/\/\d+\/([a-zA-Z0-9]+)/);
      const hParam = parsed.searchParams.get("h") || hashMatch?.[1];
      const query = hParam ? `h=${encodeURIComponent(hParam)}&api=1` : "api=1";
      return {
        provider: "vimeo",
        videoId: vimeoId,
        embedUrl: `https://player.vimeo.com/video/${vimeoId}?${query}`,
        originalUrl,
        label: "Vimeo Video",
        supportsAutoProgress: true,
      };
    }
  }

  // 3. Google Drive
  if (host === "drive.google.com") {
    const fileMatch = path.match(/\/file\/d\/([^/]+)/);
    const driveId = fileMatch?.[1] || parsed.searchParams.get("id");
    if (driveId) {
      return {
        provider: "gdrive",
        videoId: driveId,
        embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
        originalUrl,
        label: "Google Drive Video",
        supportsAutoProgress: false,
      };
    }
  }

  // 4. Loom
  if (host === "loom.com") {
    const loomMatch = path.match(/\/(?:share|embed)\/([a-zA-Z0-9]+)/);
    if (loomMatch?.[1]) {
      return {
        provider: "loom",
        videoId: loomMatch[1],
        embedUrl: `https://www.loom.com/embed/${loomMatch[1]}`,
        originalUrl,
        label: "Loom Video",
        supportsAutoProgress: false,
      };
    }
  }

  // 5. Rutube
  if (host === "rutube.ru") {
    const rtMatch = path.match(/\/(?:video|play\/embed)\/([a-zA-Z0-9]+)/);
    if (rtMatch?.[1]) {
      return {
        provider: "rutube",
        videoId: rtMatch[1],
        embedUrl: `https://rutube.ru/play/embed/${rtMatch[1]}`,
        originalUrl,
        label: "Rutube Video",
        supportsAutoProgress: false,
      };
    }
  }

  // 6. Kinescope
  if (host === "kinescope.io") {
    const kMatch = path.match(/\/(?:embed\/)?([a-zA-Z0-9]+)/);
    if (kMatch?.[1]) {
      return {
        provider: "kinescope",
        videoId: kMatch[1],
        embedUrl: `https://kinescope.io/embed/${kMatch[1]}`,
        originalUrl,
        label: "Kinescope Video",
        supportsAutoProgress: false,
      };
    }
  }

  // 7. Generic HTTPS URL (Supabase storage without extension or other embeddable player)
  if (parsed.protocol === "https:" || parsed.protocol === "http:") {
    return {
      provider: "embed",
      embedUrl: originalUrl,
      originalUrl,
      label: "Video Havola",
      supportsAutoProgress: false,
    };
  }

  return {
    provider: "invalid",
    embedUrl: "",
    originalUrl,
    label: "Qo'llab-quvvatlanmaydigan havola",
    supportsAutoProgress: false,
  };
}
