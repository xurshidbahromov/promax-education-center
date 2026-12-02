import { createClient } from '@/utils/supabase/client';

export interface InternationalQuestion {
  id: string;
  question_text: string;
  question_type: 'multiple_choice' | 'grid_in' | 'true_false' | 'short_answer';
  options?: {
    A: string;
    B: string;
    C: string;
    D: string;
  };
  correct_answer: string;
  accepted_answers?: string[];
  explanation?: string;
  points: number;
  image_url?: string | null;
  category?: 'sat_math' | 'sat_reading' | 'amc_math' | 'ielts_english' | 'general';
}

export interface InternationalTournament {
  id: string;
  title: string;
  category: 'sat' | 'amc' | 'ielts' | 'stem' | 'general';
  categoryLabel: string;
  subject: string;
  description: string;
  badge: string;
  badgeBg: string;
  status: 'live' | 'upcoming' | 'finished';
  startDate: string;
  startTime: string;
  endDate?: string;
  endTime?: string;
  durationMinutes: number;
  totalQuestions: number;
  entryCoins: number;
  prizePool: string;
  topPrizes: string[];
  rules: string[];
  participantsCount: number;
  questions?: InternationalQuestion[];
  isPublished?: boolean;
  scoringScale?: string;
  created_at?: string;
}

export interface InternationalLeaderboardEntry {
  id: string;
  tournament_id: string;
  user_id: string;
  student_name: string;
  student_avatar: string;
  score: number;
  max_score: number;
  scaled_score?: string;
  percentage: number;
  time_spent_seconds: number;
  rank: number;
  completed_at: string;
  prize?: string;
}

export interface InternationalComment {
  id: string;
  tournament_id?: string;
  author: string;
  avatar: string;
  role: string;
  time: string;
  text: string;
  likes: number;
  created_at?: string;
}

// ── Storage Keys (Single source of truth) ──
const STORAGE_INTERNATIONAL_TOURNAMENTS = 'promax_intl_tournaments_v3';
const STORAGE_INTERNATIONAL_LEADERBOARDS = 'promax_intl_leaderboards_v3';
const STORAGE_INTERNATIONAL_REGISTRATIONS = 'promax_intl_registrations_v3';

// ── GET CACHED INTERNATIONAL TOURNAMENTS (Instant Synchronous) ──
export function getCachedInternationalTournaments(): InternationalTournament[] {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem(STORAGE_INTERNATIONAL_TOURNAMENTS);
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {}
    }
  }
  return [];
}

// ── GET INTERNATIONAL TOURNAMENTS (Live Network-First) ──
export async function getInternationalTournaments(): Promise<InternationalTournament[]> {
  // 1. Fetch from API first (Live cross-device source of truth)
  try {
    const res = await fetch(`/api/tournaments?type=international&_t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' }
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.tournaments)) {
        if (typeof window !== 'undefined') {
          try {
            const lightList = data.tournaments.map((t: InternationalTournament) => ({ ...t, questions: [] }));
            localStorage.setItem(STORAGE_INTERNATIONAL_TOURNAMENTS, JSON.stringify(lightList));
          } catch (storageErr) {
            console.warn('localStorage cache skipped (quota):', storageErr);
          }
        }
        return data.tournaments;
      }
    }
  } catch (apiErr) {
    console.warn('Live intl tournaments fetch failed, fallback to local storage:', apiErr);
  }

  // 2. Offline / LocalStorage fallback
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem(STORAGE_INTERNATIONAL_TOURNAMENTS);
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {}
    }
  }

  // 3. Database fallback if available
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('tournaments')
      .select('id, title, category, category_label, subject, description, badge, badge_bg, status, start_date, start_time, end_date, end_time, duration_minutes, total_questions, entry_coins, prize_pool, top_prizes, rules, participants_count, scoring_scale, is_published, created_at')
      .eq('is_published', true)
      .eq('type', 'international')
      .order('created_at', { ascending: false });

    if (!error && data && data.length > 0) {
      const mapped: InternationalTournament[] = data.map((row: any) => ({
        id: row.id,
        title: row.title || 'SAT',
        category: row.category || 'sat',
        categoryLabel: row.category_label || (row.category === 'sat' ? 'SAT Digital' : 'SAT'),
        subject: row.subject || 'SAT Math & Reading',
        description: row.description || '',
        badge: row.badge || '🔥 XALQARO ARENA',
        badgeBg: row.badge_bg || 'bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white',
        status: row.status || 'upcoming',
        startDate: row.start_date || '',
        startTime: row.start_time || '10:00',
        endDate: row.end_date || '',
        endTime: row.end_time || '20:00',
        durationMinutes: Number(row.duration_minutes) || 60,
        totalQuestions: Number(row.total_questions) || 0,
        entryCoins: Number(row.entry_coins) || 0,
        prizePool: row.prize_pool || '',
        topPrizes: Array.isArray(row.top_prizes) ? row.top_prizes : [],
        rules: Array.isArray(row.rules) ? row.rules : [],
        participantsCount: Number(row.participants_count) || 0,
        questions: [],
        scoringScale: row.scoring_scale || (row.category === 'sat' ? '1600 Ballik SAT Shkalasi' : '100 Ballik Shkala'),
        isPublished: row.is_published ?? true,
        created_at: row.created_at || new Date().toISOString()
      }));

      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(STORAGE_INTERNATIONAL_TOURNAMENTS, JSON.stringify(mapped));
        } catch {}
      }
      return mapped;
    }
  } catch {}

  return [];
}

export async function getInternationalTournamentById(id: string): Promise<InternationalTournament | null> {
  // 1. Fetch fresh version from API first (cross-device / Telegram Mini App sync)
  try {
    const res = await fetch(`/api/tournaments?type=international&id=${encodeURIComponent(id)}&_t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' }
    });
    if (res.ok) {
      const data = await res.json();
      if (data.tournament) return data.tournament;
    }
  } catch (e) {}

  // 2. Fallback to getInternationalTournaments
  const tournaments = await getInternationalTournaments();
  const match = tournaments.find(t => t.id === id);
  if (match) return match;

  // 3. Offline local cache fallback
  const cached = getCachedInternationalTournaments();
  return cached.find(t => t.id === id) || null;
}

// ── International Benchmark Contenders (Disabled: Real Users Only) ──
export function getInternationalBenchmarks(_tournamentId: string): InternationalLeaderboardEntry[] {
  return [];
}

export function mergeWithInternationalBenchmarks(entries: InternationalLeaderboardEntry[], _tournamentId: string): InternationalLeaderboardEntry[] {
  const clean = entries.filter(
    e => !e.id?.startsWith('intl_bench_') && !e.id?.startsWith('bench_') && !e.user_id?.startsWith('bench_')
  );
  clean.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.time_spent_seconds - b.time_spent_seconds;
  });

  // Deduplicate entries by user so each student appears only once with their best attempt!
  const seen = new Set<string>();
  const unique: InternationalLeaderboardEntry[] = [];
  for (const entry of clean) {
    const key = (entry.user_id && entry.user_id !== 'anonymous_user' && entry.user_id !== 'current_user' && entry.user_id !== 'guest')
      ? entry.user_id
      : (entry.student_name ? entry.student_name.trim().toLowerCase() : entry.id);

    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(entry);
  }

  return unique.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
    prize: entry.prize || (idx === 0 ? "🥇 1-O'rin: 100% Kurs Granti + Rasmiy Sertifikat"
      : idx === 1 ? "🥈 2-O'rin: 500,000 So'm Chegirma Vafcheri"
      : idx === 2 ? "🥉 3-O'rin: 300,000 So'm Chegirma Vafcheri"
      : undefined)
  }));
}

// ── GET CACHED INTERNATIONAL LEADERBOARD (Instant Synchronous 0ms) ──
export function getCachedInternationalLeaderboard(tournamentId: string): InternationalLeaderboardEntry[] {
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(STORAGE_INTERNATIONAL_LEADERBOARDS);
      if (stored) {
        const map = JSON.parse(stored);
        if (map[tournamentId] && Array.isArray(map[tournamentId])) {
          const list = map[tournamentId].filter(
            (e: any) => !e.id?.startsWith('intl_bench_') && !e.id?.startsWith('bench_') && !e.user_id?.startsWith('bench_')
          );
          // Strictly deduplicate by student: Keep only best attempt
          list.sort((a: any, b: any) => {
            if (b.score !== a.score) return b.score - a.score;
            return (a.time_spent_seconds || 0) - (b.time_spent_seconds || 0);
          });
          const seen = new Set<string>();
          const unique: InternationalLeaderboardEntry[] = [];
          for (const e of list) {
            const key = (e.user_id && e.user_id !== 'anonymous_user' && e.user_id !== 'current_user' && e.user_id !== 'guest')
              ? e.user_id
              : (e.student_name ? e.student_name.trim().toLowerCase() : e.id);
            if (!key || seen.has(key)) continue;
            seen.add(key);
            unique.push(e);
          }
          const ranked = unique.map((entry, idx) => ({ ...entry, rank: idx + 1 }));

          // Resave clean deduplicated list back to cache
          if (ranked.length !== map[tournamentId].length) {
            map[tournamentId] = ranked;
            localStorage.setItem(STORAGE_INTERNATIONAL_LEADERBOARDS, JSON.stringify(map));
          }

          return ranked;
        }
      }
    } catch (e) {}
  }
  return [];
}

export function getUserCompletedInternationalTournamentIdsSync(userId?: string): string[] {
  if (typeof window === 'undefined') return [];
  const localKey = `promax_completed_intl_tournaments_${userId || 'current'}`;
  try {
    const raw = localStorage.getItem(localKey);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

export async function getInternationalLeaderboard(tournamentId: string): Promise<InternationalLeaderboardEntry[]> {
  // 1. Fetch from server API first (which reads DB & returns real results)
  try {
    const res = await fetch(`/api/tournaments/leaderboard?tournamentId=${encodeURIComponent(tournamentId)}&type=international&_t=${Date.now()}`, {
      cache: 'no-store'
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.leaderboard)) {
        const clean = data.leaderboard.filter(
          (e: any) => !e.id?.startsWith('intl_bench_') && !e.id?.startsWith('bench_') && !e.user_id?.startsWith('bench_')
        );
        const seen = new Set<string>();
        const uniqueClean: InternationalLeaderboardEntry[] = [];
        for (const e of clean) {
          const key = (e.user_id && e.user_id !== 'anonymous_user' && e.user_id !== 'current_user' && e.user_id !== 'guest')
            ? e.user_id
            : (e.student_name ? e.student_name.trim().toLowerCase() : e.id);
          if (!key || seen.has(key)) continue;
          seen.add(key);
          uniqueClean.push(e);
        }
        const finalClean = uniqueClean.map((entry, idx) => ({ ...entry, rank: idx + 1 }));

        if (typeof window !== 'undefined') {
          try {
            const stored = localStorage.getItem(STORAGE_INTERNATIONAL_LEADERBOARDS);
            let map: Record<string, InternationalLeaderboardEntry[]> = stored ? JSON.parse(stored) : {};
            map[tournamentId] = finalClean;
            localStorage.setItem(STORAGE_INTERNATIONAL_LEADERBOARDS, JSON.stringify(map));
          } catch {}
        }
        return finalClean;
      }
    }
  } catch (apiErr) {
    console.warn('Intl Leaderboard API fetch failed, fallback to cache:', apiErr);
  }

  // 2. Query direct Supabase if available
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('tournament_results')
      .select('*')
      .eq('tournament_id', tournamentId)
      .order('score', { ascending: false })
      .order('time_spent_seconds', { ascending: true });

    if (!error && Array.isArray(data)) {
      if (data.length === 0) {
        if (typeof window !== 'undefined') {
          try {
            const stored = localStorage.getItem(STORAGE_INTERNATIONAL_LEADERBOARDS);
            let map: Record<string, InternationalLeaderboardEntry[]> = stored ? JSON.parse(stored) : {};
            map[tournamentId] = [];
            localStorage.setItem(STORAGE_INTERNATIONAL_LEADERBOARDS, JSON.stringify(map));
          } catch {}
        }
        return [];
      }

      // Deduplicate so each user only has their single BEST score
      const seenUsers = new Set<string>();
      const uniqueData = data.filter((d: any) => {
        const uid = (d.student_id && d.student_id !== 'anonymous_user')
          ? d.student_id
          : (d.student_name ? d.student_name.trim().toLowerCase() : d.id);
        if (!uid || seenUsers.has(uid)) return false;
        seenUsers.add(uid);
        return true;
      });

      const studentIds = Array.from(new Set(uniqueData.map((d: any) => d.student_id).filter(Boolean)));
      let profilesMap: Record<string, { full_name: string; avatar_url: string }> = {};
      if (studentIds.length > 0) {
        try {
          const { data: profs } = await supabase
            .from('profiles')
            .select('id, full_name, avatar_url')
            .in('id', studentIds);
          if (profs) {
            profs.forEach((p: any) => {
              profilesMap[p.id] = { full_name: p.full_name, avatar_url: p.avatar_url };
            });
          }
        } catch {}
      }

      const entries: InternationalLeaderboardEntry[] = uniqueData.map((d: any, idx: number) => {
        const prof = profilesMap[d.student_id];
        return {
          id: d.id,
          tournament_id: tournamentId,
          user_id: d.student_id,
          student_name: prof?.full_name || d.student_name || "O'quvchi",
          student_avatar: prof?.avatar_url || d.student_avatar || '',
          score: Number(d.score),
          max_score: Number(d.max_score),
          scaled_score: d.scaled_score,
          percentage: Number(d.percentage) || Math.round((Number(d.score) / (Number(d.max_score) || 1)) * 100),
          time_spent_seconds: Number(d.time_spent_seconds) || 0,
          rank: idx + 1,
          completed_at: d.completed_at ? new Date(d.completed_at).toLocaleString('uz-UZ', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : "Yaqinda",
          prize: idx === 0 ? "1-O'rin" : idx === 1 ? "2-O'rin" : idx === 2 ? "3-O'rin" : undefined
        };
      });

      if (typeof window !== 'undefined') {
        try {
          const stored = localStorage.getItem(STORAGE_INTERNATIONAL_LEADERBOARDS);
          let map: Record<string, InternationalLeaderboardEntry[]> = stored ? JSON.parse(stored) : {};
          map[tournamentId] = entries;
          localStorage.setItem(STORAGE_INTERNATIONAL_LEADERBOARDS, JSON.stringify(map));
        } catch {}
      }

      return entries;
    }
  } catch (e) {
    console.error("Error fetching intl leaderboard:", e);
  }

  // 3. Instant Cache Fallback (Real submissions only, never mock benchmarks)
  return getCachedInternationalLeaderboard(tournamentId);
}

export async function registerForInternationalTournament(tournamentId: string, userId?: string): Promise<boolean> {
  const userKey = userId || 'anonymous_user';

  // 1. Sync to local storage
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem(STORAGE_INTERNATIONAL_REGISTRATIONS);
    let regMap: Record<string, string[]> = {};
    if (stored) {
      try { regMap = JSON.parse(stored); } catch (e) {}
    }
    if (!regMap[userKey]) regMap[userKey] = [];
    if (!regMap[userKey].includes(tournamentId)) {
      regMap[userKey].push(tournamentId);
      localStorage.setItem(STORAGE_INTERNATIONAL_REGISTRATIONS, JSON.stringify(regMap));

      // Also update cached tournament participant count
      const storedTournaments = localStorage.getItem(STORAGE_INTERNATIONAL_TOURNAMENTS);
      if (storedTournaments) {
        try {
          const list = JSON.parse(storedTournaments);
          if (Array.isArray(list)) {
            const updated = list.map((t: any) =>
              t.id === tournamentId ? { ...t, participantsCount: (t.participantsCount || 0) + 1 } : t
            );
            localStorage.setItem(STORAGE_INTERNATIONAL_TOURNAMENTS, JSON.stringify(updated));
          }
        } catch (e) {}
      }
    }
  }

  // 2. Persist to Supabase
  if (userId) {
    try {
      const supabase = createClient();
      await supabase
        .from('tournament_registrations')
        .upsert({
          id: `reg_intl_${tournamentId}_${userId}`,
          tournament_id: tournamentId,
          student_id: userId,
          created_at: new Date().toISOString()
        }, { onConflict: 'tournament_id,student_id' });
    } catch (e) {}

    // 3. Send Telegram registration confirmation in background
    try {
      fetch('/api/tournaments/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tournamentId,
          studentId: userId,
          mode: 'registration'
        })
      }).catch(() => {});
    } catch (e) {}
  }

  return true;
}

export function getInternationalRegistrations(userId?: string): string[] {
  if (typeof window === 'undefined') return [];
  const userKey = userId || 'anonymous_user';
  const stored = localStorage.getItem(STORAGE_INTERNATIONAL_REGISTRATIONS);
  if (stored) {
    try {
      const map = JSON.parse(stored);
      return map[userKey] || [];
    } catch (e) {}
  }
  return [];
}

export async function submitInternationalAttempt(
  tournamentId: string,
  userId: string,
  userName: string,
  userAvatar: string,
  score: number,
  maxScore: number,
  timeSpentSeconds: number
): Promise<{ success: boolean; rank: number; scaledScore: string }> {
  const percentage = Math.round((score / (maxScore || 1)) * 100);
  const scaledScoreNum = 400 + Math.round((score / (maxScore || 1)) * 1200);
  const scaledScore = `${scaledScoreNum} / 1600`;
  const attemptId = `intl_attempt_${tournamentId}_${userId}_${Date.now()}`;

  const newEntry: InternationalLeaderboardEntry = {
    id: attemptId,
    tournament_id: tournamentId,
    user_id: userId,
    student_name: userName || "O'quvchi",
    student_avatar: userAvatar || "",
    score,
    max_score: maxScore,
    scaled_score: scaledScore,
    percentage,
    time_spent_seconds: timeSpentSeconds,
    rank: 1,
    completed_at: "Hozirginagina"
  };

  let currentList = await getInternationalLeaderboard(tournamentId);
  currentList = currentList.filter(
    e => !e.id?.startsWith('intl_bench_') && !e.id?.startsWith('bench_') && !e.user_id?.startsWith('bench_') && e.user_id !== userId
  );
  currentList.push(newEntry);

  currentList.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.time_spent_seconds - b.time_spent_seconds;
  });

  currentList.forEach((entry, idx) => {
    entry.rank = idx + 1;
    if (entry.rank === 1) entry.prize = "1-O'rin";
    else if (entry.rank === 2) entry.prize = "2-O'rin";
    else if (entry.rank === 3) entry.prize = "3-O'rin";
  });

  const myRank = currentList.find(e => e.user_id === userId)?.rank || 1;
  const myPrize = myRank === 1 ? "1-O'rin" : myRank === 2 ? "2-O'rin" : myRank === 3 ? "3-O'rin" : null;

  // 1. Submit to server API (reliable backend persistence with admin/bot client)
  let savedViaApi = false;
  try {
    const res = await fetch('/api/tournaments/leaderboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'international',
        tournamentId,
        userId,
        studentName: userName,
        studentAvatar: userAvatar,
        score,
        maxScore,
        scaledScore,
        percentage,
        timeSpentSeconds
      })
    });
    if (res.ok) {
      savedViaApi = true;
      const data = await res.json();
      if (data.leaderboard && Array.isArray(data.leaderboard)) {
        const cleanBoard = data.leaderboard.filter(
          (e: any) => !e.id?.startsWith('intl_bench_') && !e.id?.startsWith('bench_') && !e.user_id?.startsWith('bench_')
        );
        if (typeof window !== 'undefined') {
          try {
            const stored = localStorage.getItem(STORAGE_INTERNATIONAL_LEADERBOARDS);
            let map: Record<string, InternationalLeaderboardEntry[]> = stored ? JSON.parse(stored) : {};
            map[tournamentId] = cleanBoard;
            localStorage.setItem(STORAGE_INTERNATIONAL_LEADERBOARDS, JSON.stringify(map));
          } catch {}
        }
      }
    }
  } catch (apiErr) {
    console.warn('[International] Leaderboard API submit error:', apiErr);
  }

  // 2. Save to Supabase tournament_results table fallback ONLY when API failed (prevents duplicate rows)
  if (!savedViaApi) {
    try {
      const supabase = createClient();
      await supabase.from('tournament_results').upsert({
        id: attemptId,
        tournament_id: tournamentId,
        student_id: userId,
        score,
        max_score: maxScore,
        scaled_score: scaledScore,
        percentage,
        time_spent_seconds: timeSpentSeconds,
        rank: myRank,
        prize: myPrize,
        completed_at: new Date().toISOString()
      });
    } catch (dbErr) {
      console.warn('[International] DB attempt save error:', dbErr);
    }
  }

  // 3. Keep local storage synced without clobbering fresh server leaderboard
  if (typeof window !== 'undefined') {
    if (!savedViaApi) {
      try {
        const stored = localStorage.getItem(STORAGE_INTERNATIONAL_LEADERBOARDS);
        let map: Record<string, InternationalLeaderboardEntry[]> = stored ? JSON.parse(stored) : {};
        map[tournamentId] = currentList;
        localStorage.setItem(STORAGE_INTERNATIONAL_LEADERBOARDS, JSON.stringify(map));
      } catch {}
    }

    const localKey = `promax_completed_intl_tournaments_${userId || 'current'}`;
    try {
      const raw = localStorage.getItem(localKey);
      const list: string[] = raw ? JSON.parse(raw) : [];
      if (!list.includes(tournamentId)) {
        list.push(tournamentId);
        localStorage.setItem(localKey, JSON.stringify(list));
      }
    } catch (e) {}
  }

  return { success: true, rank: myRank, scaledScore };
}

/**
 * Get all international tournament IDs that the current user has completed.
 */
export async function getUserCompletedInternationalTournamentIds(userId?: string): Promise<string[]> {
  if (!userId && typeof window === 'undefined') return [];

  const localKey = `promax_completed_intl_tournaments_${userId || 'current'}`;
  let localList: string[] = [];
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(localKey);
      if (raw) localList = JSON.parse(raw);
    } catch {}
  }

  if (userId) {
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('tournament_results')
        .select('tournament_id')
        .eq('student_id', userId);

      if (!error && data) {
        const dbIds = Array.from(new Set(data.map((d: any) => d.tournament_id as string)));
        const merged = Array.from(new Set([...localList, ...dbIds]));
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(localKey, JSON.stringify(merged));
          } catch {}
        }
        return merged;
      }
    } catch (e) {}
  }

  return localList;
}

// ── Admin Tournament Management ──
export async function saveInternationalTournament(
  tournament: Partial<InternationalTournament>
): Promise<InternationalTournament> {
  const id = tournament.id || `intl_${Date.now()}`;

  // Safe partial update path (e.g., status toggle) — never wipe questions/metadata!
  if (tournament.id && tournament.title === undefined && tournament.questions === undefined) {
    const res = await fetch('/api/tournaments', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'international',
        id: tournament.id,
        status: tournament.status,
      }),
    });
    const resJson = await res.json().catch(() => ({}));
    if (!res.ok || !resJson.success || !resJson.data) {
      throw new Error(resJson.error || "Xalqaro musobaqa holatini yangilab bo'lmadi");
    }
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(STORAGE_INTERNATIONAL_TOURNAMENTS);
        if (stored) {
          const list: InternationalTournament[] = JSON.parse(stored);
          const updated = list.map((t) =>
            t.id === id ? { ...t, status: resJson.data.status } : t
          );
          localStorage.setItem(STORAGE_INTERNATIONAL_TOURNAMENTS, JSON.stringify(updated));
        }
      } catch {}
    }
    return resJson.data;
  }

  const category = tournament.category || 'sat';
  const categoryLabel = category === 'sat' ? 'SAT Digital' : category === 'amc' ? 'AMC Math' : category === 'ielts' ? 'IELTS Arena' : 'Xalqaro';
  
  const fullTournament: InternationalTournament = {
    id,
    title: tournament.title || "Yangi Xalqaro Musobaqa",
    category,
    categoryLabel,
    subject: tournament.subject || "SAT Math & Reading",
    description: tournament.description || "",
    badge: tournament.badge || "🔥 XALQARO ARENA",
    badgeBg: tournament.badgeBg || "bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white",
    status: tournament.status || "upcoming",
    startDate: tournament.startDate || new Date().toISOString().split("T")[0],
    startTime: tournament.startTime || "15:00",
    endDate: tournament.endDate,
    endTime: tournament.endTime,
    durationMinutes: tournament.durationMinutes ?? 60,
    totalQuestions: tournament.questions?.length ?? tournament.totalQuestions ?? 0,
    entryCoins: tournament.entryCoins ?? 0,
    prizePool: tournament.prizePool || "Top o'rinlar uchun mukofotlar",
    topPrizes: tournament.topPrizes || [
      "1-O'rin: Xalqaro Grant & Sertifikat",
      "2-O'rin: 500,000 So'm Vafcher",
      "3-O'rin: 300,000 So'm Vafcher"
    ],
    rules: tournament.rules || [
      "Test davomiyligi belgilangan vaqtda yakunlanadi.",
      "Yopiq savollarda faqat son yoki kasr kiritilishi lozim.",
      "Natijalar xalqaro shkala bo'yicha hisoblanadi."
    ],
    participantsCount: tournament.participantsCount ?? 0,
    questions: tournament.questions || [],
    scoringScale: tournament.scoringScale || (category === 'sat' ? '1600 Ballik SAT Shkalasi' : '100 Ballik Shkala'),
    created_at: tournament.created_at || new Date().toISOString()
  };

  // 1. Sync to API (throw if DB persistence fails so admin is notified instead of local-only ghost save)
  const res = await fetch('/api/tournaments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'international', tournament: fullTournament })
  });
  const resJson = await res.json().catch(() => ({}));
  if (!res.ok || !resJson.success || !resJson.data) {
    throw new Error(resJson.error || 'Xalqaro musobaqani server bazasiga saqlab bo\'lmadi');
  }

  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(STORAGE_INTERNATIONAL_TOURNAMENTS);
      let list: InternationalTournament[] = [];
      try { if (stored) list = JSON.parse(stored); } catch (e) {}
      const lightSaved = { ...resJson.data, questions: [] };
      const existingIndex = list.findIndex(t => t.id === id);
      if (existingIndex >= 0) {
        list[existingIndex] = lightSaved;
      } else {
        list = [lightSaved, ...list];
      }
      localStorage.setItem(STORAGE_INTERNATIONAL_TOURNAMENTS, JSON.stringify(list));
    } catch {}
  }
  return resJson.data;
}

export async function deleteInternationalTournament(id: string): Promise<boolean> {
  let deleted = false;
  try {
    const res = await fetch(`/api/tournaments?type=international&id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success !== false) deleted = true;
  } catch (e) {
    console.error('Delete intl tournament error:', e);
  }

  if (!deleted) {
    try {
      const supabase = createClient();
      const { error } = await supabase.from('tournaments').delete().eq('id', id);
      if (!error) deleted = true;
    } catch {}
  }

  if (!deleted) return false;

  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem(STORAGE_INTERNATIONAL_TOURNAMENTS);
    if (stored) {
      try {
        const list: InternationalTournament[] = JSON.parse(stored);
        const newList = list.filter(t => t.id !== id);
        localStorage.setItem(STORAGE_INTERNATIONAL_TOURNAMENTS, JSON.stringify(newList));
      } catch (e) {}
    }
  }

  return true;
}

export async function duplicateInternationalTournament(id: string): Promise<InternationalTournament | null> {
  const tournament = await getInternationalTournamentById(id);
  if (!tournament) return null;

  const duplicated: Partial<InternationalTournament> = {
    ...tournament,
    id: `intl_copy_${Date.now()}`,
    title: `${tournament.title} (Nusxa)`,
    status: 'upcoming',
    participantsCount: 0,
    created_at: new Date().toISOString()
  };

  return await saveInternationalTournament(duplicated);
}

export async function getAdminInternationalComments(): Promise<InternationalComment[]> {
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('tournament_comments')
      .select('*')
      .eq('category', 'international')
      .order('created_at', { ascending: false });

    if (!error && data) {
      return data;
    }
  } catch {}

  return [];
}

export async function deleteAdminInternationalComment(id: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/tournament-comments?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) return true;
  } catch {}
  try {
    const supabase = createClient();
    const { error } = await supabase.from('tournament_comments').delete().eq('id', id);
    return !error;
  } catch {}
  return false;
}
