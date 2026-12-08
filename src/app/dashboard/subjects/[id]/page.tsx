"use client";

import { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { getSubjectById, getLessonsBySubjectId } from "@/lib/supabase-queries";
import {
  getCompletedLessonIds,
  calculateSubjectProgress,
  syncCompletedLessonsFromServer,
} from "@/lib/lesson-progress";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Play,
  ListVideo,
  ChevronRight,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import { soundFx } from "@/lib/sound-effects";
import LessonsComingSoonEmblem from "@/components/ui/LessonsComingSoonEmblem";
import PromaxEmptyState from "@/components/ui/PromaxEmptyState";

export default function SubjectDetailPage() {
  const params = useParams();
  const router = useRouter();
  const subjectId = params.id as string;

  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [filterMode, setFilterMode] = useState<"all" | "pending" | "done">("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const handleSync = () => setCompletedIds(getCompletedLessonIds());
    handleSync();
    syncCompletedLessonsFromServer().then(setCompletedIds);
    window.addEventListener("promax_lesson_progress_updated", handleSync);
    return () =>
      window.removeEventListener("promax_lesson_progress_updated", handleSync);
  }, []);

  const { data, isLoading: loading } = useQuery({
    queryKey: ["subjectDetail", subjectId],
    queryFn: async () => {
      if (!subjectId) return null;
      const [subj, less] = await Promise.all([
        getSubjectById(subjectId),
        getLessonsBySubjectId(subjectId),
      ]);
      return { subject: subj, lessons: less };
    },
    enabled: !!subjectId,
    staleTime: 3 * 60 * 1000,
  });

  const subject = data?.subject || null;
  const lessons = useMemo(() => data?.lessons ?? [], [data?.lessons]);

  const completedSet = useMemo(() => new Set(completedIds), [completedIds]);
  const progress = useMemo(
    () =>
      calculateSubjectProgress(
        lessons.map((l) => l.id),
        completedIds
      ),
    [lessons, completedIds]
  );

  const nextIncompleteLesson = useMemo(
    () => lessons.find((l) => !completedSet.has(l.id)) || lessons[0],
    [lessons, completedSet]
  );

  // Prefetch next lesson for instant navigation
  useEffect(() => {
    if (nextIncompleteLesson?.id) {
      router.prefetch(`/dashboard/lessons/${nextIncompleteLesson.id}`);
    }
  }, [nextIncompleteLesson?.id, router]);

  const filteredLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lessons
      .map((lesson, idx) => ({ lesson, order: idx + 1 }))
      .filter(({ lesson }) => {
        const isDone = completedSet.has(lesson.id);
        if (filterMode === "done" && !isDone) return false;
        if (filterMode === "pending" && isDone) return false;
        if (q) {
          const inTitle = (lesson.title || "").toLowerCase().includes(q);
          const inDesc = (lesson.description || "").toLowerCase().includes(q);
          return inTitle || inDesc;
        }
        return true;
      });
  }, [lessons, completedSet, filterMode, searchQuery]);

  if (loading) {
    return (
      <div className="pb-10 animate-pulse">
        <div className="relative -mx-4 -mt-20 lg:-mx-6 lg:-mt-16 h-[310px] sm:h-[360px] bg-slate-200/60 dark:bg-slate-800/50" />
        <div className="max-w-4xl mx-auto -mt-12 relative z-10 space-y-5">
          <div className="h-24 bg-white/85 dark:bg-slate-900/85 rounded-[24px] w-full" />
          <div className="space-y-2.5 pt-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-20 bg-white/80 dark:bg-slate-900/80 rounded-2xl w-full"
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!subject) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center p-4 sm:p-6">
        <PromaxEmptyState
          variant="not-found"
          className="w-full max-w-md"
          title="Fan topilmadi"
          description="Bu fan o'chirilgan yoki mavjud emas."
          actions={
            <Link
              href="/dashboard/lessons"
              data-no-sound="true"
              onClick={() => soundFx.playNavigate()}
              className="px-5 py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-all"
            >
              <ArrowLeft size={15} />
              <span>Fanlar ro&apos;yxatiga qaytish</span>
            </Link>
          }
        />
      </div>
    );
  }

  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (progress.percentage / 100) * ringCircumference;

  return (
    <div className="pb-10">
      {/* ── BORDERLESS FULL-BLEED ATMOSPHERIC HERO (Breaks out of card & dissolves into canvas) ── */}
      <section
        className="relative -mx-4 -mt-20 lg:-mx-6 lg:-mt-16 overflow-x-clip"
        style={{ marginTop: "calc(-5rem - var(--tg-top-offset, 0px))" }}
      >
        {/* Layer 1: Ambient Color Halo bleeding gently behind the page */}
        {subject.cover_image && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[440px] sm:h-[490px] overflow-hidden"
            style={{
              maskImage:
                "radial-gradient(ellipse 90% 70% at 50% 18%, black 0%, transparent 100%)",
              WebkitMaskImage:
                "radial-gradient(ellipse 90% 70% at 50% 18%, black 0%, transparent 100%)",
            }}
          >
            <Image
              src={subject.cover_image}
              alt=""
              fill
              priority
              className="object-cover scale-125 blur-3xl opacity-35 dark:opacity-25 saturate-125"
            />
          </div>
        )}

        {/* Layer 2: Seamless Alpha-Masked Cover Backdrop (zero hard edges, melts into page) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[310px] sm:h-[370px] lg:h-[410px] overflow-hidden"
          style={{
            maskImage:
              "linear-gradient(to bottom, black 0%, black 38%, rgba(0,0,0,0.58) 68%, transparent 100%)",
            WebkitMaskImage:
              "linear-gradient(to bottom, black 0%, black 38%, rgba(0,0,0,0.58) 68%, transparent 100%)",
          }}
        >
          {subject.cover_image ? (
            <motion.div
              initial={{ scale: 1.05, opacity: 0.85 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-full h-full"
            >
              <Image
                src={subject.cover_image}
                alt={subject.title}
                fill
                priority
                className="object-cover object-center"
              />
              {/* Subtle top vignette for crisp navbar & back pill legibility */}
              <div className="absolute inset-0 bg-gradient-to-b from-slate-950/35 via-slate-950/10 to-transparent" />
            </motion.div>
          ) : (
            <div className="relative w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-slate-700 dark:from-slate-900 dark:via-slate-800 dark:to-slate-950">
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    "radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)",
                  backgroundSize: "20px 20px",
                }}
              />
              <BookOpen
                size={140}
                strokeWidth={1}
                className="absolute right-8 sm:right-16 top-20 text-white/10"
              />
            </div>
          )}
        </div>

        {/* Layer 3: Foreground Navigation, Editorial Title & Floating Glass Command Dock */}
        <div
          className="relative z-10 max-w-4xl mx-auto px-4 lg:px-6 pt-20 sm:pt-22 lg:pt-20 pb-2"
          style={{ paddingTop: "calc(5rem + var(--tg-top-offset, 0px))" }}
        >
          {/* Top Floating Controls Row */}
          <div className="flex items-center justify-between gap-3 mb-20 sm:mb-28 lg:mb-32">
            <Link
              href="/dashboard/lessons"
              data-no-sound="true"
              onClick={() => soundFx.playNavigate()}
              className="inline-flex items-center gap-2 pl-1.5 pr-3.5 py-1.5 rounded-full bg-white/75 dark:bg-slate-950/60 backdrop-blur-xl border border-white/70 dark:border-white/15 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white shadow-[0_4px_16px_rgba(15,23,42,0.08)] hover:bg-white/95 dark:hover:bg-slate-900/85 transition-all group active:scale-[0.98]"
            >
              <span className="w-7 h-7 rounded-full bg-slate-900/8 dark:bg-white/12 flex items-center justify-center shrink-0">
                <ArrowLeft
                  size={14}
                  className="group-hover:-translate-x-0.5 transition-transform"
                />
              </span>
              <span>Fanlar</span>
            </Link>

            {lessons.length > 0 && (
              <span className="px-3.5 py-1.5 rounded-full bg-white/75 dark:bg-slate-950/60 backdrop-blur-xl border border-white/70 dark:border-white/15 text-xs font-semibold text-slate-900 dark:text-white tabular-nums shadow-[0_4px_16px_rgba(15,23,42,0.08)]">
                {lessons.length} ta dars
              </span>
            )}
          </div>

          {/* Floating Glass Hero Title + Progress + Action Dock */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="bg-white/80 dark:bg-slate-900/78 backdrop-blur-2xl backdrop-saturate-150 border border-white/80 dark:border-slate-800/80 rounded-[28px] p-5 sm:p-7 shadow-[0_14px_40px_rgba(15,23,42,0.07)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.4)] space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <span className="inline-block text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
                  O&apos;quv kursi
                </span>
                <h1 className="text-2xl sm:text-3xl font-sans font-semibold text-slate-900 dark:text-white leading-tight tracking-tight">
                  {subject.title}
                </h1>
                {subject.description && (
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-normal leading-relaxed max-w-2xl">
                    {subject.description}
                  </p>
                )}
              </div>

              {nextIncompleteLesson && (
                <Link
                  href={`/dashboard/lessons/${nextIncompleteLesson.id}`}
                  data-no-sound="true"
                  onClick={() => soundFx.playNavigate()}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-semibold text-xs sm:text-sm transition-all shrink-0 active:scale-[0.98]"
                >
                  <Play size={14} className="fill-current" />
                  <span>
                    {progress.completedCount > 0 &&
                    progress.completedCount < progress.totalCount
                      ? "Davom ettirish"
                      : progress.percentage === 100
                      ? "Qayta ko'rish"
                      : "Darsni boshlash"}
                  </span>
                </Link>
              )}
            </div>

            {/* Integrated Circular Progress Ring + Linear Track */}
            {lessons.length > 0 && (
              <div className="pt-4 border-t border-slate-200/60 dark:border-slate-800/80 flex items-center gap-4">
                <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
                  <svg className="w-11 h-11 -rotate-90" viewBox="0 0 44 44">
                    <circle
                      cx="22"
                      cy="22"
                      r={ringRadius}
                      fill="none"
                      strokeWidth="3"
                      className="stroke-slate-200/80 dark:stroke-slate-800"
                    />
                    <circle
                      cx="22"
                      cy="22"
                      r={ringRadius}
                      fill="none"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="stroke-slate-900 dark:stroke-white transition-all duration-500"
                    />
                  </svg>
                  <span className="absolute text-[10px] font-bold text-slate-900 dark:text-white tabular-nums">
                    {progress.percentage}%
                  </span>
                </div>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                    <span className="text-slate-500 dark:text-slate-400">
                      O&apos;zlashtirish ko&apos;rsatkichi
                    </span>
                    <span className="text-slate-900 dark:text-white">
                      {progress.completedCount} / {progress.totalCount} dars
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-200/75 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-slate-900 dark:bg-white rounded-full transition-all duration-500"
                      style={{ width: `${progress.percentage}%` }}
                    />
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      </section>

      {/* Lessons Section */}
      <div className="max-w-4xl mx-auto mt-6 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ListVideo className="text-slate-500 dark:text-slate-400 shrink-0" size={18} />
            <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
              Darslar ro&apos;yxati
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs font-semibold tabular-nums">
              {lessons.length}
            </span>
          </div>

          {lessons.length > 0 && (
            <div className="inline-flex items-center p-1 rounded-2xl bg-white/92 dark:bg-slate-900/90 border border-slate-200/75 dark:border-slate-800 self-start sm:self-auto">
              {(
                [
                  { id: "all", label: "Barchasi" },
                  { id: "pending", label: "Qolgan" },
                  { id: "done", label: "Tugatilgan" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  data-no-sound="true"
                  onClick={() => {
                    soundFx.playTap();
                    setFilterMode(tab.id);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    filterMode === tab.id
                      ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {lessons.length > 4 && (
          <div className="relative flex items-center bg-white/92 dark:bg-slate-900/90 p-1.5 rounded-2xl border border-slate-200/75 dark:border-slate-800 focus-within:border-slate-400 dark:focus-within:border-slate-600 transition-colors">
            <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
              <Search size={14} />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Mavzu nomini qidiring..."
              className="bg-transparent border-none text-xs sm:text-sm w-full text-slate-800 dark:text-slate-100 placeholder:text-slate-400 px-3 py-1 outline-none font-medium"
            />
            {searchQuery.trim() && (
              <button
                type="button"
                data-no-sound="true"
                onClick={() => {
                  soundFx.playTap();
                  setSearchQuery("");
                }}
                className="w-7 h-7 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>
        )}

        {lessons.length === 0 ? (
          <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl rounded-[24px] border border-white/70 dark:border-slate-800/70 p-8 sm:p-10 flex flex-col items-center text-center gap-3.5">
            <LessonsComingSoonEmblem />
            <div className="space-y-1 max-w-sm">
              <h3 className="text-base sm:text-lg font-semibold font-sans tracking-tight text-slate-900 dark:text-white">
                Bu fanga darslar tez kunda yuklanadi
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium">
                Hozircha boshqa fanlarni ko&apos;rib chiqishingiz yoki online testlarni yechib turishingiz mumkin.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link
                href="/dashboard/tests"
                data-no-sound="true"
                onClick={() => soundFx.playNavigate()}
                className="px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold transition-colors"
              >
                Online testlar
              </Link>
              <Link
                href="/dashboard/lessons"
                data-no-sound="true"
                onClick={() => soundFx.playNavigate()}
                className="px-4 py-2 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors"
              >
                Barcha fanlar
              </Link>
            </div>
          </div>
        ) : filteredLessons.length === 0 ? (
          <PromaxEmptyState
            variant="not-found"
            compact
            title="Mos darslar topilmadi"
            description="Filtr yoki qidiruv so'zini o'zgartirib qayta urinib ko'ring."
          />
        ) : (
          <div className="space-y-2">
            {filteredLessons.map(({ lesson, order }) => {
              const isDone = completedSet.has(lesson.id);
              return (
                <Link
                  href={`/dashboard/lessons/${lesson.id}`}
                  key={lesson.id}
                  data-no-sound="true"
                  onClick={() => soundFx.playNavigate()}
                  className="rounded-2xl border border-slate-200/75 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 p-3.5 sm:p-4 transition-all active:scale-[0.99] flex items-center gap-3.5 group bg-white/92 dark:bg-slate-900/90"
                >
                  <div
                    className={`w-10 h-10 sm:w-11 sm:h-11 shrink-0 rounded-xl flex items-center justify-center font-semibold text-sm tabular-nums transition-colors ${
                      isDone
                        ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:bg-slate-900 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-slate-900"
                    }`}
                  >
                    {isDone ? <Check size={17} strokeWidth={2.5} /> : order}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-white line-clamp-2 sm:line-clamp-1">
                        {lesson.title}
                      </h3>
                      {isDone && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          Tugatilgan
                        </span>
                      )}
                    </div>
                    {lesson.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {lesson.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 text-xs font-semibold text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition-colors shrink-0">
                    <span className="hidden sm:inline">
                      {isDone ? "Qayta ko'rish" : "Boshlash"}
                    </span>
                    <ChevronRight size={16} />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
