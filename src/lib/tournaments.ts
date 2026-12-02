import { createClient } from '@/utils/supabase/client';

export interface TournamentQuestion {
  id: string;
  question_text: string;
  question_type?: string;
  options: {
    A: string;
    B: string;
    C: string;
    D: string;
  };
  correct_answer: 'A' | 'B' | 'C' | 'D';
  explanation?: string;
  points: number;
  image_url?: string | null;
}

export interface AdminTournament {
  id: string;
  title: string;
  subject: string;
  description: string;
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
  questions?: TournamentQuestion[];
  isPublished?: boolean;
  created_at?: string;
}

export interface TournamentParticipant {
  id: string;
  tournament_id: string;
  user_id: string;
  student_name: string;
  student_avatar?: string;
  registered_at: string;
  status: 'registered' | 'in_progress' | 'completed';
  score?: number;
  max_score?: number;
  percentage?: number;
  time_spent_seconds?: number;
  completed_at?: string;
}

export interface TournamentLeaderboardEntry {
  id: string;
  tournament_id: string;
  user_id: string;
  student_name: string;
  student_avatar: string;
  score: number;
  max_score: number;
  percentage: number;
  time_spent_seconds: number;
  rank: number;
  completed_at: string;
  prize?: string;
}

export interface AdminTournamentComment {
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

// ── GET CACHED TOURNAMENTS (Instant Synchronous) ──
export function getCachedAdminTournaments(): AdminTournament[] {
  if (typeof window !== 'undefined') {
    const local = localStorage.getItem('promax_tournaments_v3');
    if (local) {
      try {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
  }
  return [];
}

// ── GET TOURNAMENTS (Live Network-First) ──
export async function getAdminTournaments(): Promise<AdminTournament[]> {
  // 1. Fetch from API first (Live cross-device source of truth)
  try {
    const res = await fetch(`/api/tournaments?type=national&_t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' }
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.tournaments)) {
        if (typeof window !== 'undefined') {
          try {
            // Store lightweight list without heavy question payloads to avoid WKWebView QuotaExceededError
            const lightList = data.tournaments.map((t: AdminTournament) => ({ ...t, questions: [] }));
            localStorage.setItem('promax_tournaments_v3', JSON.stringify(lightList));
          } catch (storageErr) {
            console.warn('localStorage cache skipped (quota):', storageErr);
          }
        }
        return data.tournaments;
      }
    }
  } catch (apiErr) {
    console.warn('Live tournaments fetch failed, fallback to local storage:', apiErr);
  }

  // 2. Offline / LocalStorage fallback
  if (typeof window !== 'undefined') {
    const local = localStorage.getItem('promax_tournaments_v3');
    if (local) {
      try {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
  }

  // 3. Database fallback if available (lightweight columns without multi-MB base64 question images)
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('tournaments')
      .select('id, title, subject, description, status, start_date, start_time, end_date, end_time, duration_minutes, total_questions, entry_coins, prize_pool, top_prizes, rules, participants_count, is_published, created_at')
      .eq('type', 'national')
      .order('created_at', { ascending: false });
    
    if (!error && data && data.length > 0) {
      const mapped: AdminTournament[] = data.map((row: any) => ({
        id: row.id,
        title: row.title || 'Musobaqa',
        subject: row.subject || 'Matematika',
        description: row.description || '',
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
        isPublished: row.is_published ?? true,
        created_at: row.created_at || new Date().toISOString()
      }));

      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('promax_tournaments_v3', JSON.stringify(mapped));
        } catch {}
      }
      return mapped;
    }
  } catch (err) {}

  return [];
}

// ── GET SINGLE TOURNAMENT (Network-First for cross-device / Telegram Mini App sync) ──
export async function getTournamentById(id: string): Promise<AdminTournament | null> {
  // 1. Fetch fresh version from API first
  try {
    const res = await fetch(`/api/tournaments?type=national&id=${encodeURIComponent(id)}&_t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' }
    });
    if (res.ok) {
      const data = await res.json();
      if (data.tournament) return data.tournament;
    }
  } catch (e) {}

  // 2. Fallback to getAdminTournaments
  const tournaments = await getAdminTournaments();
  const match = tournaments.find((t) => t.id === id);
  if (match) return match;

  // 3. Offline local cache fallback
  const cached = getCachedAdminTournaments();
  return cached.find((t) => t.id === id) || null;
}

// ── SAVE TOURNAMENT ──
export async function saveAdminTournament(
  tournament: Partial<AdminTournament>
): Promise<{ success: boolean; data?: any; error?: string }> {
  const id = tournament.id || `tourn_${Date.now()}`;

  // Safe partial update path (e.g., status toggle) — never overwrite questions/metadata with defaults!
  if (tournament.id && tournament.title === undefined && tournament.questions === undefined) {
    try {
      const res = await fetch('/api/tournaments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'national',
          id: tournament.id,
          status: tournament.status,
        }),
      });
      const resJson = await res.json().catch(() => ({}));
      if (res.ok && resJson.success && resJson.data) {
        if (typeof window !== 'undefined') {
          try {
            const local = localStorage.getItem('promax_tournaments_v3');
            if (local) {
              const list: AdminTournament[] = JSON.parse(local);
              const updated = list.map((t) =>
                t.id === id ? { ...t, status: resJson.data.status } : t
              );
              localStorage.setItem('promax_tournaments_v3', JSON.stringify(updated));
            }
          } catch {}
        }
        return { success: true, data: resJson.data };
      }
      return {
        success: false,
        error: resJson.error || "Holatni yangilab bo'lmadi",
      };
    } catch (apiErr: any) {
      return {
        success: false,
        error: apiErr?.message || 'Server bilan ulanishda xatolik yuz berdi',
      };
    }
  }

  const fullTournament: AdminTournament = {
    id,
    title: tournament.title || "Yangi Musobaqa",
    subject: tournament.subject || "Matematika",
    description: tournament.description || "",
    status: tournament.status || "upcoming",
    startDate: tournament.startDate || new Date().toISOString().split("T")[0],
    startTime: tournament.startTime || "12:00",
    endDate: tournament.endDate || new Date().toISOString().split("T")[0],
    endTime: tournament.endTime || "18:00",
    durationMinutes: tournament.durationMinutes || 60,
    totalQuestions: tournament.questions?.length || tournament.totalQuestions || 0,
    entryCoins: tournament.entryCoins ?? 0,
    prizePool: tournament.prizePool || "Diplom",
    topPrizes: tournament.topPrizes || [],
    rules: tournament.rules || [],
    participantsCount: tournament.participantsCount || 0,
    questions: tournament.questions || [],
    created_at: tournament.created_at || new Date().toISOString()
  };

  // 1. Sync to API (server-side persistence — never fake success if DB failed)
  try {
    const res = await fetch('/api/tournaments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'national', tournament: fullTournament })
    });
    const resJson = await res.json().catch(() => ({}));
    if (res.ok && resJson.success && resJson.data) {
      if (typeof window !== 'undefined') {
        try {
          const local = localStorage.getItem('promax_tournaments_v3');
          let list: AdminTournament[] = [];
          try { if (local) list = JSON.parse(local); } catch (e) {}
          const lightSaved = { ...resJson.data, questions: [] };
          const existingIndex = list.findIndex(t => t.id === id);
          if (existingIndex >= 0) {
            list[existingIndex] = lightSaved;
          } else {
            list = [lightSaved, ...list];
          }
          localStorage.setItem('promax_tournaments_v3', JSON.stringify(list));
        } catch {}
      }
      return { success: true, data: resJson.data };
    }
    return {
      success: false,
      error: resJson.error || 'Musobaqani server bazasiga saqlab bo\'lmadi',
    };
  } catch (apiErr: any) {
    console.error('Save tournament API error:', apiErr);
    return {
      success: false,
      error: apiErr?.message || 'Server bilan ulanishda xatolik yuz berdi',
    };
  }
}

// ── DELETE TOURNAMENT ──
export async function deleteAdminTournament(id: string): Promise<{ success: boolean; error?: string }> {
  let apiDeleted = false;
  let lastError: string | undefined;

  try {
    const res = await fetch(`/api/tournaments?type=national&id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success !== false) {
      apiDeleted = true;
    } else {
      lastError = json?.error || `HTTP ${res.status}`;
    }
  } catch (apiErr: any) {
    lastError = apiErr?.message;
    console.error('Delete tournament API error:', apiErr);
  }

  if (!apiDeleted) {
    try {
      const supabase = createClient();
      const { error } = await supabase.from('tournaments').delete().eq('id', id);
      if (!error) apiDeleted = true;
      else lastError = error.message;
    } catch (err: any) {
      lastError = err?.message;
    }
  }

  if (!apiDeleted) {
    return { success: false, error: lastError || "O'chirishda xatolik yuz berdi" };
  }

  if (typeof window !== 'undefined') {
    const local = localStorage.getItem('promax_tournaments_v3');
    if (local) {
      try {
        const list: AdminTournament[] = JSON.parse(local);
        localStorage.setItem('promax_tournaments_v3', JSON.stringify(list.filter(t => t.id !== id)));
      } catch (e) {}
    }
  }

  return { success: true };
}

// ── DUPLICATE TOURNAMENT ──
export async function duplicateAdminTournament(id: string): Promise<AdminTournament | null> {
  const original = await getTournamentById(id);
  if (!original) return null;

  const duplicated: AdminTournament = {
    ...original,
    id: `tournament_${Date.now()}`,
    title: `${original.title} (Nusxa)`,
    status: 'upcoming',
    participantsCount: 0,
    created_at: new Date().toISOString()
  };

  const res = await saveAdminTournament(duplicated);
  if (!res.success) return null;
  return res.data || duplicated;
}

// ── REGISTRATION MANAGEMENT ──
export async function registerForTournament(
  tournamentId: string,
  user: { id: string; name: string; avatar?: string }
): Promise<{ success: boolean; message?: string }> {
  // 1. Sync to local storage
  if (typeof window !== 'undefined') {
    try {
      const key = `tournament_registrations_${user.id || 'current'}`;
      const existing = localStorage.getItem(key);
      const list: string[] = existing ? JSON.parse(existing) : [];
      if (!list.includes(tournamentId)) {
        list.push(tournamentId);
        localStorage.setItem(key, JSON.stringify(list));

        // Also update cached tournament participant count
        const local = localStorage.getItem('promax_tournaments_v3');
        if (local) {
          try {
            const parsed = JSON.parse(local);
            if (Array.isArray(parsed)) {
              const updated = parsed.map((t: any) =>
                t.id === tournamentId ? { ...t, participantsCount: (t.participantsCount || 0) + 1 } : t
              );
              localStorage.setItem('promax_tournaments_v3', JSON.stringify(updated));
            }
          } catch (e) {}
        }
      }
    } catch (e) {}
  }

  // 2. Persist to Supabase tournament_registrations table
  if (user.id) {
    try {
      const supabase = createClient();
      await supabase
        .from('tournament_registrations')
        .upsert({
          id: `reg_${tournamentId}_${user.id}`,
          tournament_id: tournamentId,
          student_id: user.id,
          created_at: new Date().toISOString()
        }, { onConflict: 'tournament_id,student_id' });
    } catch (dbErr) {
      console.warn('[Tournaments] Registration DB insert skipped:', dbErr);
    }
  }

  // 3. Send Telegram registration confirmation in background (participant count is computed live from tournament_registrations)
  if (user.id) {
    try {
      fetch('/api/tournaments/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tournamentId,
          studentId: user.id,
          mode: 'registration'
        })
      }).catch(() => {});
    } catch (e) {}
  }

  return { success: true, message: "Muvaffaqiyatli ro'yxatdan o'tdingiz!" };
}

export function getTournamentRegistrations(userId?: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const key = `tournament_registrations_${userId || 'current'}`;
    const existing = localStorage.getItem(key);
    return existing ? JSON.parse(existing) : [];
  } catch (e) {
    return [];
  }
}

// ── National Benchmark Contenders (Disabled: Real Users Only) ──
export function getNationalBenchmarks(_tournamentId: string): TournamentLeaderboardEntry[] {
  return [];
}

export function assignRanksAndPrizes(entries: TournamentLeaderboardEntry[]): TournamentLeaderboardEntry[] {
  const clean = entries.filter(
    e => !e.id?.startsWith('bench_') && !e.user_id?.startsWith('bench_')
  );
  clean.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.time_spent_seconds - b.time_spent_seconds;
  });

  // Deduplicate: Each student appears only once with their single best score
  const seen = new Set<string>();
  const unique: TournamentLeaderboardEntry[] = [];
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
    prize: entry.prize || (idx === 0 ? "🥇 1-O'rin: 1,000,000 So'm + Oltin Medal & Diplom"
      : idx === 1 ? "🥈 2-O'rin: 300,000 So'm + Kumush Medal"
      : idx === 2 ? "🥉 3-O'rin: 200,000 So'm + Bronza Medal"
      : undefined)
  }));
}

// ── GET CACHED LEADERBOARD (Instant Synchronous 0ms) ──
export function getCachedTournamentLeaderboard(tournamentId: string): TournamentLeaderboardEntry[] {
  if (typeof window !== 'undefined') {
    try {
      const local = localStorage.getItem(`promax_leaderboard_${tournamentId}`);
      if (local) {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed)) {
          const list = parsed.filter((e: any) => !e.id?.startsWith('bench_') && !e.user_id?.startsWith('bench_'));
          list.sort((a: any, b: any) => {
            if (b.score !== a.score) return b.score - a.score;
            return (a.time_spent_seconds || 0) - (b.time_spent_seconds || 0);
          });
          const seen = new Set<string>();
          const unique: TournamentLeaderboardEntry[] = [];
          for (const e of list) {
            const key = (e.user_id && e.user_id !== 'anonymous_user' && e.user_id !== 'current_user' && e.user_id !== 'guest')
              ? e.user_id
              : (e.student_name ? e.student_name.trim().toLowerCase() : e.id);
            if (!key || seen.has(key)) continue;
            seen.add(key);
            unique.push(e);
          }
          const ranked = unique.map((entry, idx) => ({ ...entry, rank: idx + 1 }));
          if (ranked.length !== list.length) {
            localStorage.setItem(`promax_leaderboard_${tournamentId}`, JSON.stringify(ranked));
          }
          return ranked;
        }
      }
    } catch (e) {}
  }
  return [];
}

export function getUserCompletedTournamentIdsSync(userId?: string): string[] {
  if (typeof window === 'undefined') return [];
  const localKey = `promax_completed_tournaments_${userId || 'current'}`;
  try {
    const raw = localStorage.getItem(localKey);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

// ── LEADERBOARD & SUBMISSION ──
export async function getTournamentLeaderboard(tournamentId: string): Promise<TournamentLeaderboardEntry[]> {
  // 1. Fetch from server API first (which reads DB & returns real results)
  try {
    const res = await fetch(`/api/tournaments/leaderboard?tournamentId=${encodeURIComponent(tournamentId)}&type=national&_t=${Date.now()}`, {
      cache: 'no-store'
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.leaderboard)) {
        const clean = data.leaderboard.filter(
          (e: any) => !e.id?.startsWith('bench_') && !e.user_id?.startsWith('bench_')
        );
        const seen = new Set<string>();
        const uniqueClean: TournamentLeaderboardEntry[] = [];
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
            localStorage.setItem(`promax_leaderboard_${tournamentId}`, JSON.stringify(finalClean));
          } catch (e) {}
        }
        return finalClean;
      }
    }
  } catch (apiErr) {
    console.warn('Leaderboard API fetch failed, fallback to cache:', apiErr);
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
            localStorage.setItem(`promax_leaderboard_${tournamentId}`, JSON.stringify([]));
          } catch (e) {}
        }
        return [];
      }

      // Deduplicate: each unique student only appears once with their best attempt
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

      const mapped: TournamentLeaderboardEntry[] = uniqueData.map((d: any, idx: number) => {
        const prof = profilesMap[d.student_id];
        return {
          id: d.id,
          tournament_id: tournamentId,
          user_id: d.student_id,
          student_name: prof?.full_name || d.student_name || "O'quvchi",
          student_avatar: prof?.avatar_url || d.student_avatar || "",
          score: Number(d.score),
          max_score: Number(d.max_score),
          percentage: Number(d.percentage) || Math.round((Number(d.score) / (Number(d.max_score) || 1)) * 100),
          time_spent_seconds: Number(d.time_spent_seconds) || 0,
          rank: idx + 1,
          prize: idx === 0 ? "1-O'rin" : idx === 1 ? "2-O'rin" : idx === 2 ? "3-O'rin" : undefined,
          completed_at: d.completed_at ? new Date(d.completed_at).toLocaleString('uz-UZ', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : "Yaqinda"
        };
      });

      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(`promax_leaderboard_${tournamentId}`, JSON.stringify(mapped));
        } catch (e) {}
      }

      return mapped;
    }
  } catch (e) {}

  // 3. Instant Cache Fallback (Real submissions only, never mock benchmarks)
  return getCachedTournamentLeaderboard(tournamentId);
}

export async function submitTournamentAttempt(params: {
  tournamentId: string;
  userId: string;
  studentName: string;
  studentAvatar?: string;
  answers: Record<string, string>;
  timeSpentSeconds: number;
}): Promise<{ success: boolean; result: TournamentLeaderboardEntry }> {
  const tournament = await getTournamentById(params.tournamentId);
  const questions = tournament?.questions || [];

  let totalScore = 0;
  let maxScore = 0;

  questions.forEach((q) => {
    const pts = q.points || 3.1;
    maxScore += pts;
    if (params.answers[q.id] === q.correct_answer) {
      totalScore += pts;
    }
  });

  const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
  const currentLeaderboard = await getTournamentLeaderboard(params.tournamentId);

  const attemptId = `sub_${params.tournamentId}_${params.userId}_${Date.now()}`;
  const newEntry: TournamentLeaderboardEntry = {
    id: attemptId,
    tournament_id: params.tournamentId,
    user_id: params.userId,
    student_name: params.studentName || "O'quvchi",
    student_avatar: params.studentAvatar || "",
    score: Number(totalScore.toFixed(1)),
    max_score: Number(maxScore.toFixed(1)),
    percentage,
    time_spent_seconds: params.timeSpentSeconds,
    rank: 1,
    completed_at: "Hozirginagina"
  };

  const cleanLeaderboard = currentLeaderboard.filter(
    e => !e.id?.startsWith('bench_') && !e.user_id?.startsWith('bench_') && e.user_id !== params.userId
  );
  const updatedList = [...cleanLeaderboard, newEntry];
  updatedList.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.time_spent_seconds - b.time_spent_seconds;
  });

  const prizes = tournament?.topPrizes || [];
  updatedList.forEach((item, index) => {
    item.rank = index + 1;
    if (index < prizes.length) {
      item.prize = prizes[index];
    } else {
      delete item.prize;
    }
  });

  const assignedResult = updatedList.find(e => e.user_id === params.userId) || newEntry;

  // 1. Submit to server API (reliable backend persistence with admin/bot client)
  let savedViaApi = false;
  try {
    const res = await fetch('/api/tournaments/leaderboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'national',
        tournamentId: params.tournamentId,
        userId: params.userId,
        studentName: params.studentName,
        studentAvatar: params.studentAvatar,
        score: assignedResult.score,
        maxScore: assignedResult.max_score,
        percentage: assignedResult.percentage,
        timeSpentSeconds: assignedResult.time_spent_seconds,
        answers: params.answers
      })
    });
    if (res.ok) {
      savedViaApi = true;
      const data = await res.json();
      if (data.result && Array.isArray(data.leaderboard)) {
        const cleanBoard = data.leaderboard.filter(
          (e: any) => !e.id?.startsWith('bench_') && !e.user_id?.startsWith('bench_')
        );
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(`promax_leaderboard_${params.tournamentId}`, JSON.stringify(cleanBoard));
          } catch (e) {}
        }
      }
    }
  } catch (apiErr) {
    console.warn('[Tournaments] Leaderboard API submit error:', apiErr);
  }

  // 2. Direct Supabase save fallback ONLY if API submit failed (prevents duplicate DB rows)
  if (!savedViaApi) {
    try {
      const supabase = createClient();
      await supabase.from('tournament_results').upsert({
        id: attemptId,
        tournament_id: params.tournamentId,
        student_id: params.userId,
        score: assignedResult.score,
        max_score: assignedResult.max_score,
        percentage: assignedResult.percentage,
        time_spent_seconds: assignedResult.time_spent_seconds,
        answers: params.answers,
        rank: assignedResult.rank,
        prize: assignedResult.prize || null,
        completed_at: new Date().toISOString()
      });
    } catch (dbErr) {}
  }

  // 3. Keep local cache synced without clobbering fresh server leaderboard
  if (typeof window !== 'undefined') {
    try {
      if (!savedViaApi) {
        localStorage.setItem(`promax_leaderboard_${params.tournamentId}`, JSON.stringify(updatedList));
      }
      const localKey = `promax_completed_tournaments_${params.userId || 'current'}`;
      const existing = localStorage.getItem(localKey);
      const list: string[] = existing ? JSON.parse(existing) : [];
      if (!list.includes(params.tournamentId)) {
        list.push(params.tournamentId);
        localStorage.setItem(localKey, JSON.stringify(list));
      }
    } catch (e) {}
  }

  return { success: true, result: assignedResult };
}

/**
 * Get all tournament IDs that the current user has already submitted/completed.
 */
export async function getUserCompletedTournamentIds(userId?: string): Promise<string[]> {
  if (!userId && typeof window === 'undefined') return [];

  const localKey = `promax_completed_tournaments_${userId || 'current'}`;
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

