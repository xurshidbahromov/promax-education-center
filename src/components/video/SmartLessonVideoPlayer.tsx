"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ExternalLink, Play, VideoOff } from "lucide-react";
import { parseVideoUrl } from "@/lib/video-utils";
import { soundFx } from "@/lib/sound-effects";

interface SmartLessonVideoPlayerProps {
  url: string;
  title?: string;
  completionThreshold?: number; // Default 0.85 (85%)
  onProgress?: (percent: number) => void;
  onComplete?: () => void;
}

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
    __promaxYtApiCallbacks?: Array<() => void>;
  }
}

function loadYouTubeApi(callback: () => void) {
  if (typeof window === "undefined") return;
  if (window.YT && window.YT.Player) {
    callback();
    return;
  }

  if (!window.__promaxYtApiCallbacks) {
    window.__promaxYtApiCallbacks = [];
  }
  window.__promaxYtApiCallbacks.push(callback);

  const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
  if (!existingScript) {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === "function") prevReady();
      const queue = window.__promaxYtApiCallbacks || [];
      window.__promaxYtApiCallbacks = [];
      queue.forEach((fn) => fn());
    };
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    tag.async = true;
    document.head.appendChild(tag);
  }
}

export default function SmartLessonVideoPlayer({
  url,
  title = "Dars videosi",
  completionThreshold = 0.85,
  onProgress,
  onComplete,
}: SmartLessonVideoPlayerProps) {
  const source = useMemo(() => parseVideoUrl(url), [url]);

  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);
  const vimeoIframeRef = useRef<HTMLIFrameElement | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const completedFiredRef = useRef<boolean>(false);
  const onProgressRef = useRef(onProgress);
  const onCompleteRef = useRef(onComplete);

  const [ytError, setYtError] = useState<boolean>(false);
  const [directError, setDirectError] = useState<boolean>(false);
  const [origin, setOrigin] = useState<string>("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    onProgressRef.current = onProgress;
    onCompleteRef.current = onComplete;
  }, [onProgress, onComplete]);

  // Reset completion gate when URL changes
  useEffect(() => {
    completedFiredRef.current = false;
    setYtError(false);
    setDirectError(false);
  }, [url]);

  const triggerComplete = () => {
    if (completedFiredRef.current) return;
    completedFiredRef.current = true;
    onProgressRef.current?.(100);
    onCompleteRef.current?.();
  };

  // ── 1. YouTube IFrame Player API (Real progress + ENDED auto-complete) ──
  useEffect(() => {
    if (source.provider !== "youtube" || !source.videoId || !origin) return;

    let cancelled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const startPolling = () => {
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = setInterval(() => {
        const player = ytPlayerRef.current;
        if (!player || typeof player.getCurrentTime !== "function" || typeof player.getDuration !== "function") {
          return;
        }
        try {
          const duration = Number(player.getDuration()) || 0;
          const current = Number(player.getCurrentTime()) || 0;
          if (duration > 0) {
            const ratio = Math.min(1, current / duration);
            onProgressRef.current?.(Math.round(ratio * 100));
            if (ratio >= completionThreshold) {
              triggerComplete();
            }
          }
        } catch {}
      }, 1500);
    };

    const stopPolling = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    loadYouTubeApi(() => {
      if (cancelled || !ytIframeRef.current || !window.YT?.Player) return;

      try {
        ytPlayerRef.current = new window.YT.Player(ytIframeRef.current, {
          events: {
            onStateChange: (event: any) => {
              const YTState = window.YT?.PlayerState;
              if (!YTState) return;
              if (event.data === YTState.PLAYING) {
                startPolling();
              } else if (event.data === YTState.ENDED) {
                stopPolling();
                triggerComplete();
              } else if (event.data === YTState.PAUSED) {
                stopPolling();
              }
            },
            onError: () => {
              if (!cancelled) setYtError(true);
            },
          },
        });
      } catch {
        // Keep native iframe playing even if YT JS API attachment fails
      }
    });

    return () => {
      cancelled = true;
      stopPolling();
      ytPlayerRef.current = null;
    };
  }, [source.provider, source.videoId, origin, completionThreshold]);

  // ── 2. Vimeo postMessage API listener (Real progress + finish auto-complete) ──
  useEffect(() => {
    if (source.provider !== "vimeo") return;

    const handleMessage = (event: MessageEvent) => {
      if (!event.origin.includes("vimeo.com")) return;
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (data?.event === "ready" && vimeoIframeRef.current?.contentWindow) {
          const target = vimeoIframeRef.current.contentWindow;
          target.postMessage(JSON.stringify({ method: "addEventListener", value: "playProgress" }), "*");
          target.postMessage(JSON.stringify({ method: "addEventListener", value: "finish" }), "*");
        } else if (data?.event === "playProgress" && data?.data?.percent != null) {
          const pct = Number(data.data.percent);
          onProgressRef.current?.(Math.min(100, Math.round(pct * 100)));
          if (pct >= completionThreshold) {
            triggerComplete();
          }
        } else if (data?.event === "finish") {
          triggerComplete();
        }
      } catch {}
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [source.provider, completionThreshold]);

  // ── 3. Fallback viewing timer for non-API embeds (Google Drive, Loom, etc.) ──
  useEffect(() => {
    if (
      source.provider === "youtube" ||
      source.provider === "vimeo" ||
      source.provider === "direct" ||
      source.provider === "invalid"
    ) {
      return;
    }

    // For embeds without JS playback events (e.g. Google Drive), auto-complete after 45s active viewing
    const timer = setTimeout(() => {
      if (typeof document !== "undefined" && !document.hidden) {
        triggerComplete();
      }
    }, 45_000);

    return () => clearTimeout(timer);
  }, [source.provider, url]);

  // ── Render: Invalid / Empty URL ──
  if (source.provider === "invalid" || !source.embedUrl) {
    return (
      <div className="aspect-video w-full bg-slate-900 text-slate-300 flex flex-col items-center justify-center p-6 text-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center text-white/80">
          <VideoOff size={22} />
        </div>
        <div className="space-y-1 max-w-sm">
          <p className="text-sm font-semibold text-white">Video havolasi noto&apos;g&apos;ri yoki topilmadi</p>
          <p className="text-xs text-slate-400">
            Ustoz yoki admin video havolasini tekshirishi kerak.
          </p>
        </div>
        {source.originalUrl && (
          <a
            href={source.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-no-sound="true"
            onClick={() => soundFx.playTap()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-slate-900 hover:bg-slate-100 text-xs font-semibold transition-colors"
          >
            <span>Havolani alohida ochish</span>
            <ExternalLink size={13} />
          </a>
        )}
      </div>
    );
  }

  // ── Render: Direct HTML5 Video (.mp4, .webm, etc.) ──
  if (source.provider === "direct") {
    if (directError) {
      return (
        <div className="aspect-video w-full bg-slate-900 text-slate-300 flex flex-col items-center justify-center p-6 text-center gap-3">
          <AlertCircle size={24} className="text-white/80" />
          <p className="text-sm font-semibold text-white">Videoni yuklab bo&apos;lmadi</p>
          <a
            href={source.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-no-sound="true"
            onClick={() => soundFx.playTap()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-slate-900 hover:bg-slate-100 text-xs font-semibold transition-colors"
          >
            <span>Videoni alohida oynada ochish</span>
            <ExternalLink size={13} />
          </a>
        </div>
      );
    }

    return (
      <div className="aspect-video w-full bg-black relative">
        <video
          src={source.embedUrl}
          controls
          playsInline
          preload="metadata"
          controlsList="nodownload"
          onError={() => setDirectError(true)}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            if (el.duration > 0) {
              const ratio = Math.min(1, el.currentTime / el.duration);
              onProgressRef.current?.(Math.round(ratio * 100));
              if (ratio >= completionThreshold) {
                triggerComplete();
              }
            }
          }}
          onEnded={() => triggerComplete()}
          className="w-full h-full object-contain bg-black"
        />
      </div>
    );
  }

  // ── Render: YouTube (YT.Player with seamless fallback to external link on embedding restriction) ──
  if (source.provider === "youtube") {
    if (ytError) {
      return (
        <div className="aspect-video w-full bg-slate-950 relative overflow-hidden flex flex-col items-center justify-center p-6 text-center gap-3">
          {source.thumbnailUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={source.thumbnailUrl}
              alt={title}
              className="absolute inset-0 w-full h-full object-cover opacity-25 blur-[2px]"
            />
          )}
          <div className="relative z-10 flex flex-col items-center gap-3 max-w-sm">
            <div className="w-12 h-12 rounded-2xl bg-white/12 border border-white/20 text-white flex items-center justify-center">
              <Play size={20} className="fill-current ml-0.5" />
            </div>
            <p className="text-sm font-semibold text-white">
              Bu YouTube videosi sayt ichida ko&apos;rsatishga cheklangan
            </p>
            <a
              href={source.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-no-sound="true"
              onClick={() => {
                soundFx.playTap();
                triggerComplete();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white text-slate-900 hover:bg-slate-100 text-xs font-semibold transition-colors"
            >
              <span>YouTube&apos;da ko&apos;rish</span>
              <ExternalLink size={13} />
            </a>
          </div>
        </div>
      );
    }

    const ytSrc = origin
      ? `${source.embedUrl}&origin=${encodeURIComponent(origin)}`
      : source.embedUrl;

    return (
      <div className="aspect-video w-full bg-slate-950 relative">
        <iframe
          key={source.videoId}
          ref={ytIframeRef}
          src={ytSrc}
          title={title}
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    );
  }

  // ── Render: Vimeo / Google Drive / Loom / Rutube / Kinescope / Generic Embed ──
  return (
    <div className="aspect-video w-full bg-slate-950 relative">
      <iframe
        ref={source.provider === "vimeo" ? vimeoIframeRef : undefined}
        src={source.embedUrl}
        title={title}
        className="w-full h-full border-0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
      />
    </div>
  );
}
