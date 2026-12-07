import { createClient } from "@/utils/supabase/client";

const STORAGE_KEY = "promax_completed_lessons_v1";
const LAST_LESSON_KEY = "promax_last_lesson_v1";

export interface LastVisitedLesson {
  lessonId: string;
  title: string;
  subjectId?: string;
  visitedAt: string;
}

export function saveLastVisitedLesson(lesson: Omit<LastVisitedLesson, "visitedAt">): void {
  if (typeof window === "undefined" || !lesson.lessonId) return;
  try {
    const payload: LastVisitedLesson = {
      ...lesson,
      visitedAt: new Date().toISOString(),
    };
    localStorage.setItem(LAST_LESSON_KEY, JSON.stringify(payload));
  } catch {}
}

export function getLastVisitedLesson(): LastVisitedLesson | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LAST_LESSON_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.lessonId === "string" && typeof parsed.title === "string") {
      return parsed as LastVisitedLesson;
    }
    return null;
  } catch {
    return null;
  }
}

export function getCompletedLessonIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function isLessonCompleted(lessonId: string): boolean {
  return getCompletedLessonIds().includes(lessonId);
}

async function persistCompletedLessons(updated: string[]): Promise<void> {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent("promax_lesson_progress_updated"));
    } catch {}
  }

  // Persist in background to user profile settings if authenticated
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user?.id) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("settings")
        .eq("id", user.id)
        .maybeSingle();

      const currentSettings = profile?.settings || {};
      await supabase
        .from("profiles")
        .update({
          settings: {
            ...currentSettings,
            completed_lessons: updated,
          },
        })
        .eq("id", user.id);
    }
  } catch {
    // Non-blocking background sync
  }
}

/**
 * Idempotently mark a lesson as completed (used by automatic video-end / 85% progress detection).
 * Returns { newlyCompleted: true } only the first time it transitions to completed.
 */
export async function markLessonCompleted(
  lessonId: string
): Promise<{ completed: boolean; newlyCompleted: boolean; allCompleted: string[] }> {
  const current = getCompletedLessonIds();
  if (current.includes(lessonId)) {
    return { completed: true, newlyCompleted: false, allCompleted: current };
  }

  const updated = [...current, lessonId];
  await persistCompletedLessons(updated);
  return { completed: true, newlyCompleted: true, allCompleted: updated };
}

/**
 * Merge server-saved completed lessons into localStorage so progress syncs across devices.
 */
export async function syncCompletedLessonsFromServer(): Promise<string[]> {
  const local = getCompletedLessonIds();
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user?.id) return local;

    const { data: profile } = await supabase
      .from("profiles")
      .select("settings")
      .eq("id", user.id)
      .maybeSingle();

    const serverIds: string[] = Array.isArray(profile?.settings?.completed_lessons)
      ? profile.settings.completed_lessons
      : [];

    if (serverIds.length === 0) return local;

    const merged = Array.from(new Set([...local, ...serverIds]));
    if (typeof window !== "undefined" && merged.length !== local.length) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        window.dispatchEvent(new CustomEvent("promax_lesson_progress_updated"));
      } catch {}
    }
    return merged;
  } catch {
    return local;
  }
}

export async function toggleLessonCompleted(lessonId: string): Promise<{ completed: boolean; allCompleted: string[] }> {
  const current = getCompletedLessonIds();
  const exists = current.includes(lessonId);
  const updated = exists
    ? current.filter((id) => id !== lessonId)
    : [...current, lessonId];

  await persistCompletedLessons(updated);
  return { completed: !exists, allCompleted: updated };
}

export function calculateSubjectProgress(lessonIds: string[], completedIds?: string[]): {
  completedCount: number;
  totalCount: number;
  percentage: number;
} {
  const totalCount = lessonIds.length;
  if (totalCount === 0) {
    return { completedCount: 0, totalCount: 0, percentage: 0 };
  }
  const activeCompleted = completedIds || getCompletedLessonIds();
  const completedSet = new Set(activeCompleted);
  const completedCount = lessonIds.filter((id) => completedSet.has(id)).length;
  const percentage = Math.round((completedCount / totalCount) * 100);
  return { completedCount, totalCount, percentage };
}
