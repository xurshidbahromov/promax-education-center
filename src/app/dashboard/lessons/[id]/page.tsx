"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  getLessonById,
  getLessonsBySubjectId,
  getMaterialsByLessonId,
  type Material,
} from "@/lib/supabase-queries";
import {
  getCompletedLessonIds,
  isLessonCompleted,
  markLessonCompleted,
  saveLastVisitedLesson,
  syncCompletedLessonsFromServer,
  calculateSubjectProgress,
} from "@/lib/lesson-progress";
import { parseVideoUrl } from "@/lib/video-utils";
import SmartLessonVideoPlayer from "@/components/video/SmartLessonVideoPlayer";
import {
  ArrowLeft,
  ArrowRight,
  FileText,
  FileDown,
  ExternalLink,
  Link as LinkIcon,
  CheckCircle2,
  Play,
  ListVideo,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import toast from "react-hot-toast";
import { soundFx } from "@/lib/sound-effects";
import PromaxEmptyState from "@/components/ui/PromaxEmptyState";

export default function LessonDetailPage() {
  const params = useParams();
  const router = useRouter();
  const lessonId = params.id as string;

  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [completed, setCompleted] = useState(false);
  const [watchProgress, setWatchProgress] = useState<number>(0);

  const { data, isLoading: loading } = useQuery({
    queryKey: ["lessonDetail", lessonId],
    queryFn: async () => {
      if (!lessonId) return null;
      const [less, mats] = await Promise.all([
        getLessonById(lessonId),
        getMaterialsByLessonId(lessonId),
      ]);
      const siblings = less?.subject_id
        ? await getLessonsBySubjectId(less.subject_id)
        : [];
      return { lesson: less, materials: mats, siblingLessons: siblings };
    },
    enabled: !!lessonId,
    staleTime: 3 * 60 * 1000,
  });

  const lesson = data?.lesson || null;
  const materials = data?.materials || [];
  const siblingLessons = data?.siblingLessons || [];

  // Separate primary video from secondary materials so video always sits hero-first
  const { primaryVideo, extraMaterials } = useMemo(() => {
    const firstVideo = materials.find((m) => m.type === "video" && m.url?.trim());
    // Fallback if lesson table itself has legacy video_url column
    const legacyUrl = (lesson as any)?.video_url;
    const primary: Material | null =
      firstVideo ||
      (legacyUrl
        ? {
            id: `legacy_${lesson?.id}`,
            lesson_id: lesson?.id || "",
            title: lesson?.title || "Asosiy Video",
            type: "video",
            url: legacyUrl,
            created_at: lesson?.created_at || "",
          }
        : null);

    const extras = materials.filter((m) => m.id !== firstVideo?.id);
    return { primaryVideo: primary, extraMaterials: extras };
  }, [materials, lesson]);

  const primaryVideoParsed = useMemo(
    () => (primaryVideo ? parseVideoUrl(primaryVideo.url) : null),
    [primaryVideo]
  );

  useEffect(() => {
    if (!lessonId) return;
    setWatchProgress(0);
    const sync = () => {
      const ids = getCompletedLessonIds();
      setCompletedIds(ids);
      setCompleted(ids.includes(lessonId));
    };
    sync();
    syncCompletedLessonsFromServer().then((ids) => {
      setCompletedIds(ids);
      setCompleted(ids.includes(lessonId));
    });
    window.addEventListener("promax_lesson_progress_updated", sync);
    return () =>
      window.removeEventListener("promax_lesson_progress_updated", sync);
  }, [lessonId]);

  useEffect(() => {
    if (lesson) {
      saveLastVisitedLesson({
        lessonId: lesson.id,
        title: lesson.title,
        subjectId: lesson.subject_id,
      });
    }
  }, [lesson]);

  const handleAutoComplete = useCallback(async () => {
    if (!lessonId) return;
    const res = await markLessonCompleted(lessonId);
    setCompleted(true);
    setCompletedIds(res.allCompleted);
    if (res.newlyCompleted) {
      soundFx.playSuccess();
      toast.success("Dars avtomatik ravishda tugatildi ✓", { duration: 3000 });
    }
  }, [lessonId]);

  // For lessons that have NO video (only text / PDF / link), auto-complete after reading for 6 seconds
  useEffect(() => {
    if (loading || !lesson || primaryVideo || completed) return;
    if (extraMaterials.length === 0) return;

    const timer = setTimeout(() => {
      if (typeof document !== "undefined" && !document.hidden) {
        handleAutoComplete();
      }
    }, 6000);
    return () => clearTimeout(timer);
  }, [loading, lesson, primaryVideo, completed, extraMaterials.length, handleAutoComplete]);

  const currentIdx = lesson
    ? siblingLessons.findIndex((l) => l.id === lesson.id)
    : -1;
  const prevLesson = currentIdx > 0 ? siblingLessons[currentIdx - 1] : null;
  const nextLesson =
    currentIdx !== -1 && currentIdx < siblingLessons.length - 1
      ? siblingLessons[currentIdx + 1]
      : null;

  const subjectProgress = useMemo(
    () =>
      calculateSubjectProgress(
        siblingLessons.map((l) => l.id),
        completedIds
      ),
    [siblingLessons, completedIds]
  );

  // Prefetch next lesson for zero-latency switching
  useEffect(() => {
    if (nextLesson?.id) {
      router.prefetch(`/dashboard/lessons/${nextLesson.id}`);
    }
  }, [nextLesson?.id, router]);

  if (loading) {
    return (
      <div className="space-y-4 pb-12 max-w-6xl mx-auto pt-1 sm:pt-2 animate-pulse">
        <div className="flex items-center justify-between">
          <div className="h-9 bg-white/70 dark:bg-slate-800/70 rounded-full w-36" />
          <div className="h-7 bg-white/70 dark:bg-slate-800/70 rounded-full w-24" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-5">
          <div className="space-y-4">
            <div className="aspect-video bg-white/80 dark:bg-slate-900/80 rounded-[24px] w-full" />
            <div className="h-24 bg-white/80 dark:bg-slate-900/80 rounded-[24px] w-full" />
          </div>
          <div className="hidden lg:block h-96 bg-white/80 dark:bg-slate-900/80 rounded-[24px]" />
        </div>
      </div>
    );
  }

  if (!lesson) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center p-4 sm:p-6">
        <PromaxEmptyState
          variant="not-found"
          className="w-full max-w-md"
          title="Dars topilmadi"
          description="Bu dars o'chirilgan yoki vaqtincha yashirilgan bo'lishi mumkin."
          actions={
            <button
              type="button"
              onClick={() => router.push("/dashboard/lessons")}
              className="px-5 py-2.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
            >
              <ArrowLeft size={15} />
              <span>Darslar ro&apos;yxatiga qaytish</span>
            </button>
          }
        />
      </div>
    );
  }

  const renderExtraMaterial = (material: Material) => {
    switch (material.type) {
      case "video":
        return (
          <div className="rounded-[20px] overflow-hidden border border-slate-200/70 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90">
            {material.title && (
              <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200">
                {material.title}
              </div>
            )}
            <SmartLessonVideoPlayer url={material.url} title={material.title} />
          </div>
        );
      case "pdf":
        return (
          <a
            href={material.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (!primaryVideo) handleAutoComplete();
            }}
            className="flex items-center justify-between gap-3 p-3.5 sm:p-4 bg-white/90 dark:bg-slate-900/90 rounded-2xl border border-slate-200/70 dark:border-slate-800 hover:border-brand-blue/40 active:scale-[0.99] transition-all"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                <FileDown size={19} />
              </div>
              <div className="min-w-0">
                <span className="font-bold text-sm text-slate-900 dark:text-white block truncate">
                  {material.title}
                </span>
                <span className="text-[11px] font-semibold text-slate-400">
                  PDF qo&apos;llanma / konspekt
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-brand-blue px-3 py-1.5 bg-brand-blue/10 rounded-xl shrink-0">
              <span>Ochish</span>
              <ExternalLink size={12} />
            </span>
          </a>
        );
      case "link":
        return (
          <a
            href={material.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (!primaryVideo) handleAutoComplete();
            }}
            className="flex items-center justify-between gap-3 p-3.5 sm:p-4 bg-white/90 dark:bg-slate-900/90 rounded-2xl border border-slate-200/70 dark:border-slate-800 hover:border-brand-blue/40 active:scale-[0.99] transition-all"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-brand-blue/10 text-brand-blue dark:text-blue-400 flex items-center justify-center shrink-0">
                <LinkIcon size={19} />
              </div>
              <div className="min-w-0">
                <span className="font-bold text-sm text-slate-900 dark:text-white block truncate">
                  {material.title}
                </span>
                <span className="text-[11px] font-semibold text-slate-400">
                  Qo&apos;shimcha havola
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-brand-blue px-3 py-1.5 bg-brand-blue/10 rounded-xl shrink-0">
              <span>O&apos;tish</span>
              <ExternalLink size={12} />
            </span>
          </a>
        );
      case "text":
        return (
          <div className="p-5 bg-white/90 dark:bg-slate-900/90 rounded-[22px] border border-slate-200/70 dark:border-slate-800 space-y-2">
            {material.title && (
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {material.title}
              </h3>
            )}
            <div
              className="prose prose-sm sm:prose-base dark:prose-invert max-w-none text-slate-700 dark:text-slate-300"
              dangerouslySetInnerHTML={{
                __html: material.content || material.url || "",
              }}
            />
          </div>
        );
      default:
        return null;
    }
  };

  const completedSet = new Set(completedIds);

  return (
    <div className="space-y-4 sm:space-y-5 pb-12 max-w-6xl mx-auto pt-1 sm:pt-2">
      {/* ── COMPACT TOP NAVIGATION BAR (No manual completion button!) ── */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() =>
            lesson.subject_id
              ? router.push(`/dashboard/subjects/${lesson.subject_id}`)
              : router.back()
          }
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors cursor-pointer group"
        >
          <span className="w-8 h-8 rounded-full bg-white/90 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-800 flex items-center justify-center shrink-0">
            <ArrowLeft size={15} className="group-hover:-translate-x-0.5 transition-transform" />
          </span>
          <span>Fanga qaytish</span>
        </button>

        <div className="flex items-center gap-2">
          {currentIdx !== -1 && siblingLessons.length > 0 && (
            <span className="px-3 py-1.5 rounded-full bg-white/90 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-extrabold tabular-nums">
              Dars {currentIdx + 1} / {siblingLessons.length}
            </span>
          )}
          {completed && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-xs font-extrabold">
              <CheckCircle2 size={14} />
              <span>Tugatilgan</span>
            </span>
          )}
        </div>
      </div>

      {/* ── MAIN 2-COLUMN THEATER LAYOUT ── */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px] gap-5 items-start">
        {/* LEFT / MAIN COLUMN: Video-First Card + Extra Materials + Next/Prev */}
        <div className="space-y-4 sm:space-y-5 min-w-0">
          {/* Unified Cinema Video + Lesson Details Card */}
          <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border border-slate-200/70 dark:border-slate-800 rounded-[26px] overflow-hidden">
            {/* Primary Video Player (Top, Edge-to-Edge inside card) */}
            {primaryVideo ? (
              <div className="relative">
                <SmartLessonVideoPlayer
                  url={primaryVideo.url}
                  title={lesson.title}
                  completionThreshold={0.85}
                  onProgress={setWatchProgress}
                  onComplete={handleAutoComplete}
                />
                {/* Sleek 3px Watch Progress Strip */}
                <div className="h-1 w-full bg-slate-200/80 dark:bg-slate-800">
                  <div
                    className={`h-full transition-all duration-500 ${
                      completed ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                    style={{ width: `${completed ? 100 : watchProgress}%` }}
                  />
                </div>
              </div>
            ) : extraMaterials.length === 0 ? (
              <div className="p-10 text-center space-y-2 border-b border-slate-100 dark:border-slate-800">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                  <FileText size={22} />
                </div>
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  Hozircha bu darsga video yoki material yuklanmagan
                </p>
              </div>
            ) : null}

            {/* Lesson Title, Description & Auto-Completion Status */}
            <div className="p-5 sm:p-6 space-y-3">
              <h1 className="text-lg sm:text-2xl font-sans font-semibold text-slate-900 dark:text-white leading-snug tracking-tight">
                {lesson.title}
              </h1>

              {lesson.description && (
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium leading-relaxed">
                  {lesson.description}
                </p>
              )}

              {/* Subtle status row */}
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                {completed ? (
                  <span className="inline-flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 size={15} />
                    <span>Bu dars muvaffaqiyatli o&apos;zlashtirildi</span>
                  </span>
                ) : primaryVideo ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-500 dark:text-slate-400">
                    <Sparkles size={14} className="text-amber-500 shrink-0" />
                    <span>
                      {watchProgress > 0
                        ? `Ko'rildi: ${watchProgress}% — video oxirida avtomatik tugatiladi`
                        : "Video oxirigacha ko'rilganda dars avtomatik tugatiladi"}
                    </span>
                  </span>
                ) : (
                  <span className="text-slate-400 font-medium">
                    Materiallarni o&apos;qib chiqqaningizda avtomatik tugatiladi
                  </span>
                )}

                {primaryVideoParsed?.originalUrl && (
                  <a
                    href={primaryVideoParsed.originalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 hover:text-brand-blue transition-colors"
                  >
                    <span>Tashqi oynada ochish</span>
                    <ExternalLink size={11} />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Extra Materials Section (PDFs, Links, Notes, Additional Videos) */}
          {extraMaterials.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
                Qo&apos;shimcha materiallar ({extraMaterials.length})
              </h2>
              <div className="space-y-3">
                {extraMaterials.map((mat) => (
                  <div key={mat.id}>{renderExtraMaterial(mat)}</div>
                ))}
              </div>
            </div>
          )}

          {/* Clean Sequential Prev / Next Lesson Footer */}
          {(prevLesson || nextLesson) && (
            <div
              className={`grid gap-3 ${
                prevLesson && nextLesson ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
              }`}
            >
              {prevLesson && (
                <Link
                  href={`/dashboard/lessons/${prevLesson.id}`}
                  className="flex items-center gap-3 p-4 rounded-[20px] bg-white/90 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-all group active:scale-[0.99]"
                >
                  <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 group-hover:text-slate-900 dark:group-hover:text-white shrink-0 transition-colors">
                    <ArrowLeft
                      size={16}
                      className="group-hover:-translate-x-0.5 transition-transform"
                    />
                  </span>
                  <div className="min-w-0 flex-1 text-left">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                      Oldingi dars
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate block">
                      {prevLesson.title}
                    </span>
                  </div>
                </Link>
              )}

              {nextLesson && (
                <Link
                  href={`/dashboard/lessons/${nextLesson.id}`}
                  className="flex items-center justify-between gap-3 p-4 rounded-[20px] bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 transition-all group active:scale-[0.99]"
                >
                  <div className="min-w-0 flex-1 text-left">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-white/65 dark:text-slate-500 block">
                      Keyingi dars
                    </span>
                    <span className="text-xs sm:text-sm font-bold truncate block">
                      {nextLesson.title}
                    </span>
                  </div>
                  <span className="w-9 h-9 rounded-xl bg-white/15 dark:bg-slate-900/10 flex items-center justify-center shrink-0">
                    <ArrowRight
                      size={16}
                      className="group-hover:translate-x-0.5 transition-transform"
                    />
                  </span>
                </Link>
              )}
            </div>
          )}
        </div>

        {/* RIGHT SIDEBAR (Desktop) / BOTTOM PLAYLIST (Mobile): Course Curriculum */}
        {siblingLessons.length > 1 && (
          <aside className="bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border border-slate-200/70 dark:border-slate-800 rounded-[26px] p-4 sm:p-5 space-y-4 lg:sticky lg:top-20">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ListVideo size={17} className="text-brand-blue shrink-0" />
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Darslar ro&apos;yxati
                  </h2>
                </div>
                <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {subjectProgress.completedCount}/{subjectProgress.totalCount}
                </span>
              </div>

              <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                  style={{ width: `${subjectProgress.percentage}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-0.5 custom-scrollbar">
              {siblingLessons.map((item, idx) => {
                const isCurrent = item.id === lesson.id;
                const isDone = completedSet.has(item.id);
                return (
                  <Link
                    key={item.id}
                    href={`/dashboard/lessons/${item.id}`}
                    className={`flex items-center gap-3 p-2.5 rounded-2xl transition-all border ${
                      isCurrent
                        ? "bg-brand-blue/10 dark:bg-brand-blue/15 border-brand-blue/30 text-brand-blue dark:text-blue-300"
                        : "bg-transparent border-transparent hover:bg-slate-100/80 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-extrabold shrink-0 tabular-nums ${
                        isDone
                          ? "bg-emerald-500 text-white"
                          : isCurrent
                          ? "bg-brand-blue text-white"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                      }`}
                    >
                      {isDone ? (
                        <CheckCircle2 size={14} />
                      ) : isCurrent ? (
                        <Play size={11} className="fill-current ml-0.5" />
                      ) : (
                        idx + 1
                      )}
                    </span>
                    <span
                      className={`text-xs leading-snug line-clamp-2 flex-1 min-w-0 ${
                        isCurrent ? "font-bold" : "font-semibold"
                      }`}
                    >
                      {item.title}
                    </span>
                  </Link>
                );
              })}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
