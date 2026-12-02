// Supabase Query Functions for Dashboard
// Centralized data fetching logic

import { createClient } from '@/utils/supabase/client';

export interface ExamResult {
 id: string;
 exam_id: string;
 student_id: string;
 total_score: number;
 compulsory_math_score: number | null;
 compulsory_history_score: number | null;
 compulsory_lang_score: number | null;
 subject_1_score: number | null;
 subject_2_score: number | null;
 created_at: string;
 exam?: {
 title: string;
 date: string;
 type: string;
 max_score: number;
 };
 direction?: {
 title: string;
 code: string;
 };
}

export interface Exam {
 id: string;
 title: string;
 date: string;
 max_score: number;
 type: 'dtm' | 'quiz' | 'topic';
 status: 'upcoming' | 'active' | 'finished';
 created_at: string;
}

export interface DashboardStats {
 totalTests: number;
 averageScore: number;
 bestScore: number;
 totalCoins: number;
}

/**
 * Get student's exam results with related data
 */
export async function getStudentResults(studentId: string): Promise<ExamResult[]> {
  const supabase = createClient();

  // 1 & 2. Fetch DTM results and completed online test attempts in parallel
  const [{ data: results }, { data: attempts }] = await Promise.all([
    supabase
      .from('results')
      .select('*')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false }),
    supabase
      .from('test_attempts')
      .select('id, student_id, test_id, score, max_score, completed_at, created_at, test:tests(id, title)')
      .eq('student_id', studentId)
      .eq('status', 'completed')
      .order('completed_at', { ascending: false })
  ]);

  // 3 & 4. Map DTM exams and directions in parallel
  const examIds = [...new Set((results || []).map(r => r.exam_id).filter(Boolean))];
  const dirIds = [...new Set((results || []).map(r => r.direction_id).filter(Boolean))];

  const [examsRes, directionsRes] = await Promise.all([
    examIds.length > 0
      ? supabase.from('exams').select('id, title, date, type, max_score').in('id', examIds)
      : Promise.resolve({ data: null }),
    dirIds.length > 0
      ? supabase.from('directions').select('id, title, code').in('id', dirIds)
      : Promise.resolve({ data: null })
  ]);

  const examsMap: Record<string, ExamResult['exam']> = {};
  if (examsRes.data) {
    examsRes.data.forEach((e: any) => { examsMap[e.id] = e; });
  }

  const directionsMap: Record<string, ExamResult['direction']> = {};
  if (directionsRes.data) {
    directionsRes.data.forEach((d: any) => { directionsMap[d.id] = d; });
  }

  const dtmResults = (results || []).map(r => ({
    ...r,
    exam: r.exam_id ? examsMap[r.exam_id] : undefined,
    direction: r.direction_id ? directionsMap[r.direction_id] : undefined,
  }));

  const onlineTestResults = (attempts || []).map((a: any) => ({
    id: a.id,
    student_id: a.student_id,
    exam_id: a.test_id,
    direction_id: null,
    total_score: a.score,
    created_at: a.completed_at || a.created_at,
    exam: {
      id: a.test?.id || a.test_id,
      title: a.test?.title || 'Online Test',
      date: a.completed_at || a.created_at,
      type: 'quiz',
      max_score: a.max_score || 100
    }
  }));

  const combined = [...dtmResults, ...onlineTestResults];
  combined.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return combined;
}


/**
 * Get a specific exam result by its ID
 */
export async function getExamResultById(resultId: string): Promise<ExamResult | null> {
 const supabase = createClient();

 // Step 1: Get the result row itself (no joins — avoids FK resolution errors)
 // Use .maybeSingle() — returns null (not error) when 0 rows found
 const { data: result, error } = await supabase
 .from('results')
 .select('*')
 .eq('id', resultId)
 .maybeSingle();

 if (error) {
 console.error('Error fetching exam result:', error.message, JSON.stringify(error));
 return null;

 }

 if (!result) return null;

  // Step 2 & 3: Fetch exam and direction data in parallel
  const [examRes, dirRes] = await Promise.all([
    result.exam_id
      ? supabase.from('exams').select('title, date, type, max_score').eq('id', result.exam_id).single()
      : Promise.resolve({ data: null }),
    result.direction_id
      ? supabase.from('directions').select('title, code').eq('id', result.direction_id).single()
      : Promise.resolve({ data: null }),
  ]);

  const examData: ExamResult['exam'] | undefined = examRes.data || undefined;
  const directionData: ExamResult['direction'] | undefined = dirRes.data || undefined;

 return {
   ...result,
   exam: examData,
   direction: directionData,
 };
}


/**
 * Get available exams (for tests page)
 */
export async function getAvailableExams(): Promise<Exam[]> {
 const supabase = createClient();

 const { data, error } = await supabase
 .from('exams')
 .select('*')
 .in('status', ['active', 'upcoming'])
 .order('date', { ascending: true });

 if (error) {
 console.error('Error fetching exams:', error);
 return [];
 }

 return data || [];
}

/**
 * Get dashboard statistics for a student
 */
export async function getDashboardStats(studentId: string): Promise<DashboardStats> {
  const supabase = createClient();

  const [
    { data: results, error },
    { data: attempts, error: attemptsError },
    { data: tournResults },
    { data: profile }
  ] = await Promise.all([
    supabase
      .from('results')
      .select('total_score, exam:exams(max_score)')
      .eq('student_id', studentId),
    supabase
      .from('test_attempts')
      .select('score, max_score, percentage')
      .eq('student_id', studentId)
      .eq('status', 'completed'),
    supabase
      .from('tournament_results')
      .select('score, max_score, percentage')
      .eq('student_id', studentId),
    supabase
      .from('profiles')
      .select('coins')
      .eq('id', studentId)
      .maybeSingle()
  ]);

  const totalCoins = profile?.coins || 0;

  if (error && attemptsError && !tournResults) {
    return {
      totalTests: 0,
      averageScore: 0,
      bestScore: 0,
      totalCoins
    };
  }

  const allPercentages: number[] = [];

  for (const r of (results as any[]) || []) {
    const examObj = Array.isArray(r.exam) ? r.exam[0] : r.exam;
    const maxS = Number(examObj?.max_score) || 189;
    const pct = Math.min(100, Math.max(0, Math.round((Number(r.total_score || 0) / maxS) * 100)));
    allPercentages.push(pct);
  }

  for (const a of (attempts as any[]) || []) {
    const pct =
      a.percentage !== null && a.percentage !== undefined
        ? Math.min(100, Math.max(0, Math.round(Number(a.percentage))))
        : Number(a.max_score) > 0
        ? Math.min(100, Math.max(0, Math.round((Number(a.score || 0) / Number(a.max_score)) * 100)))
        : 0;
    allPercentages.push(pct);
  }

  for (const tr of (tournResults as any[]) || []) {
    const pct =
      tr.percentage !== null && tr.percentage !== undefined
        ? Math.min(100, Math.max(0, Math.round(Number(tr.percentage))))
        : Number(tr.max_score) > 0
        ? Math.min(100, Math.max(0, Math.round((Number(tr.score || 0) / Number(tr.max_score)) * 100)))
        : 0;
    allPercentages.push(pct);
  }

  if (allPercentages.length === 0) {
    return {
      totalTests: 0,
      averageScore: 0,
      bestScore: 0,
      totalCoins
    };
  }

  const totalTests = allPercentages.length;
  const averageScore = Math.round(
    allPercentages.reduce((sum, v) => sum + v, 0) / totalTests
  );
  const bestScore = Math.max(...allPercentages);

  return {
    totalTests,
    averageScore,
    bestScore,
    totalCoins
  };
}

/**
 * Get recent 6 results for chart (normalized to 0–100% across DTM, Online Tests, and Competitions)
 */
export async function getRecentResultsForChart(studentId: string) {
  const supabase = createClient();

  const [{ data: results }, { data: attempts }, { data: tournResults }] = await Promise.all([
    supabase
      .from('results')
      .select('total_score, created_at, exam:exams (title, max_score)')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false })
      .limit(6),
    supabase
      .from('test_attempts')
      .select('score, max_score, percentage, completed_at, test:tests (title)')
      .eq('student_id', studentId)
      .eq('status', 'completed')
      .order('completed_at', { ascending: false })
      .limit(6),
    supabase
      .from('tournament_results')
      .select('score, max_score, percentage, completed_at, tournament_id')
      .eq('student_id', studentId)
      .order('completed_at', { ascending: false })
      .limit(6),
  ]);

  const combined: {
    score: number;
    maxScore: number;
    percentage: number;
    date: Date;
    title: string;
  }[] = [];

  for (const r of (results as any[]) || []) {
    const dt = r.created_at ? new Date(r.created_at) : null;
    if (!dt || Number.isNaN(dt.getTime())) continue;
    const examObj = Array.isArray(r.exam) ? r.exam[0] : r.exam;
    const maxScore = Number(examObj?.max_score) || 189;
    const score = Number(r.total_score || 0);
    combined.push({
      score,
      maxScore,
      percentage: Math.min(100, Math.max(0, Math.round((score / maxScore) * 100))),
      date: dt,
      title: examObj?.title || 'Imtihon',
    });
  }

  for (const a of (attempts as any[]) || []) {
    const dt = a.completed_at ? new Date(a.completed_at) : null;
    if (!dt || Number.isNaN(dt.getTime())) continue;
    const testObj = Array.isArray(a.test) ? a.test[0] : a.test;
    const score = Number(a.score || 0);
    const maxScore = Number(a.max_score) || 100;
    const percentage =
      a.percentage !== null && a.percentage !== undefined
        ? Math.min(100, Math.max(0, Math.round(Number(a.percentage))))
        : Math.min(100, Math.max(0, Math.round((score / maxScore) * 100)));
    combined.push({
      score,
      maxScore,
      percentage,
      date: dt,
      title: testObj?.title || 'Online Test',
    });
  }

  for (const tr of (tournResults as any[]) || []) {
    const dt = tr.completed_at ? new Date(tr.completed_at) : null;
    if (!dt || Number.isNaN(dt.getTime())) continue;
    const score = Number(tr.score || 0);
    const maxScore = Number(tr.max_score) || 100;
    const percentage =
      tr.percentage !== null && tr.percentage !== undefined
        ? Math.min(100, Math.max(0, Math.round(Number(tr.percentage))))
        : Math.min(100, Math.max(0, Math.round((score / maxScore) * 100)));
    combined.push({
      score,
      maxScore,
      percentage,
      date: dt,
      title: tr.tournament_id?.startsWith('intl') ? 'SAT Imtihoni' : 'Milliy sertifikat',
    });
  }

  const recent = combined
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .slice(0, 6)
    .reverse();

  return recent.map((item) => {
    const day = item.date.getDate().toString().padStart(2, '0');
    const month = (item.date.getMonth() + 1).toString().padStart(2, '0');
    return {
      date: `${day}.${month}`,
      score: item.score,
      maxScore: item.maxScore,
      percentage: item.percentage,
      examTitle: item.title,
    };
  });
}

/**
 * Get student's recent activity (e.g. completed tests)
 */
export async function getStudentActivity(studentId: string) {
 const supabase = createClient();

 // Fetch DTM results
 const { data: results } = await supabase
 .from('results')
 .select(`
 id,
 total_score,
 created_at,
 exam:exams (title, max_score)
 `)
 .eq('student_id', studentId)
 .order('created_at', { ascending: false })
 .limit(10);

 // Fetch Online Test attempts
 const { data: attempts } = await supabase
 .from('test_attempts')
 .select(`
 id,
 score,
 max_score,
 completed_at,
 test:tests (title)
 `)
 .eq('student_id', studentId)
 .eq('status', 'completed')
 .order('completed_at', { ascending: false })
 .limit(10);

 // Combine and sort
 const combined = [
 ...((results as any[])?.map(r => ({
 id: r.id,
 title: Array.isArray(r.exam) ? r.exam[0]?.title : r.exam?.title || 'Unknown Exam',
 score: r.total_score,
 maxScore: (Array.isArray(r.exam) ? r.exam[0]?.max_score : r.exam?.max_score) || 189,
 date: r.created_at,
 type: 'result'
 })) || []),
 ...((attempts as any[])?.map(a => ({
 id: a.id,
 title: Array.isArray(a.test) ? a.test[0]?.title : a.test?.title || 'Online Test',
 score: a.score,
 maxScore: a.max_score,
 date: a.completed_at,
 type: 'test'
 })) || [])
 ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 10);

 return combined;
}

/**
 * Update user coins
 */
export async function updateUserCoins(userId: string, amount: number) {
 const supabase = createClient();

 // 1. Get current coins
 const { data: profile, error: fetchError } = await supabase
 .from('profiles')
 .select('coins')
 .eq('id', userId)
 .single();

 if (fetchError) {
 console.error('Error fetching coins:', fetchError);
 return { success: false, error: fetchError };
 }

 const currentCoins = profile?.coins || 0;
 const newBalance = currentCoins+ amount;

 // 2. Update coins
 const { error: updateError } = await supabase
 .from('profiles')
 .update({ coins: newBalance })
 .eq('id', userId);

 if (updateError) {
 console.error('Error updating coins:', updateError);
 return { success: false, error: updateError };
 }

 return { success: true, newBalance };
}

/**
 * Get leaderboard (top students by coins)
 */
export async function getLeaderboard(limit: number = 1000) {
 const supabase = createClient();

 const { data, error } = await supabase
 .rpc('get_leaderboard_data', { limit_count: limit });

 if (error) {
 console.error('Error fetching leaderboard:', error);
 return [];
 }

  return ((data as any[]) || []).map((user) => ({
    id: user.id,
    name: user.full_name,
    points: user.coins,
    rank: user.rank,
    avatar: ""
  }));
}

/**
 * Get specific user rank and stats
 */
export async function getUserRank(userId: string) {
 const supabase = createClient();

 // 1. Get user basic info first (name, role) - RLS allows reading own profile
 const { data: user, error } = await supabase
 .from('profiles')
 .select('full_name, role, coins') // Get coins here as fallback/display
 .eq('id', userId)
 .single();

 if (error || !user) return null;

 // If admin/teacher, mock a rank for display purposes
 if (user.role !== 'student') {
 return {
 id: userId,
 name: user.full_name || 'User',
 points: user.coins || 0,
 rank: 0, // Special indicator
 avatar: ""
 };
 }

 // 2. Get secure rank from RPC
 const { data: rankData, error: rankError } = await supabase
 .rpc('get_student_rank', { target_student_id: userId })
 .single();

 if (rankError) {
 console.error("Error fetching rank:", rankError);
 // Fallback to basic data
 return {
 id: userId,
 name: user.full_name || 'Student',
 points: user.coins || 0,
 rank: 0,
 avatar: ""
 };
 }

 const rank = Number((rankData as any)?.rank) || 0;
 const points = (rankData as any)?.coins ?? user.coins ?? 0;

 return {
 id: userId,
 name: user.full_name || 'Student',
 points: points,
 rank,
 avatar: ""
 };
}

/**
 * Notification System Queries
 */
export async function getNotifications(limit: number = 20, userId?: string) {
  const supabase = createClient();
  let targetUserId = userId;
  if (!targetUserId) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    targetUserId = user.id;
  }

  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', targetUserId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('Error fetching notifications:', error);
    return [];
  }
  return data;
}

export async function getUnreadNotificationCount(userId?: string) {
  const supabase = createClient();
  let targetUserId = userId;
  if (!targetUserId) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return 0;
    targetUserId = user.id;
  }

  const { count, error } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', targetUserId)
    .eq('is_read', false);

  if (error) return 0;
  return count || 0;
}

export async function markNotificationAsRead(id: string) {
 const supabase = createClient();
 const { error } = await supabase
 .from('notifications')
 .update({ is_read: true })
 .eq('id', id);

 return !error;
}

export async function markAllNotificationsAsRead() {
 const supabase = createClient();
 const { data: { user } } = await supabase.auth.getUser();
 if (!user) return false;

 const { error } = await supabase
 .from('notifications')
 .update({ is_read: true })
 .eq('user_id', user.id)
 .eq('is_read', false);

 return !error;
}

export async function getAnnouncements(limit: number = 5) {
  try {
    const { getActiveStudentAnnouncements } = await import('@/lib/announcements');
    const data = await getActiveStudentAnnouncements();
    return data.slice(0, limit);
  } catch (error) {
    console.error('Error fetching announcements:', error);
    return [];
  }
}

export interface Subject {
 id: string;
 title: string;
 description: string;
 cover_image: string;
 created_at: string;
 lesson_ids?: string[];
}

export interface Lesson {
 id: string;
 subject_id: string;
 title: string;
 description: string;
 order_num: number;
 created_at: string;
}

export interface Material {
 id: string;
 lesson_id: string;
 title: string;
 type: 'video' | 'pdf' | 'text' | 'link';
 url: string;
 content?: string;
 created_at: string;
}

export async function getAllSubjects(): Promise<Subject[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('subjects')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching all subjects:', error);
    return [];
  }
  return (data || []).map((s: any) => ({
    ...s,
    title: s.title || s.name || 'Nomsiz Fan',
    name: s.name || s.title || 'Nomsiz Fan',
  }));
}

export async function getSubjects(options?: { onlyWithLessons?: boolean }): Promise<Subject[]> {
  const onlyWithLessons = options?.onlyWithLessons ?? true;
  const supabase = createClient();

  if (!onlyWithLessons) {
    return getAllSubjects();
  }

  // Fetch subjects and lessons to ensure only subjects with video lessons appear in student panels
  const [subjectsRes, lessonsRes] = await Promise.all([
    supabase
      .from('subjects')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('lessons')
      .select('id, subject_id')
  ]);

  if (subjectsRes.error) {
    console.error('Error fetching subjects:', subjectsRes.error);
    return [];
  }

  if (lessonsRes.error) {
    console.error('Error fetching lessons for subjects:', lessonsRes.error);
    return (subjectsRes.data || []).map((s: any) => ({
      ...s,
      title: s.title || s.name || 'Nomsiz Fan',
      name: s.name || s.title || 'Nomsiz Fan',
      lesson_ids: [],
    }));
  }

  const lessonsBySubject = new Map<string, string[]>();
  for (const l of lessonsRes.data || []) {
    if (!l.subject_id || !l.id) continue;
    const existing = lessonsBySubject.get(l.subject_id);
    if (existing) {
      existing.push(l.id);
    } else {
      lessonsBySubject.set(l.subject_id, [l.id]);
    }
  }

  const filtered = (subjectsRes.data || []).filter((s: any) =>
    lessonsBySubject.has(s.id)
  );

  return filtered.map((s: any) => ({
    ...s,
    title: s.title || s.name || 'Nomsiz Fan',
    name: s.name || s.title || 'Nomsiz Fan',
    lesson_ids: lessonsBySubject.get(s.id) || [],
  }));
}

export async function getSubjectById(id: string): Promise<Subject | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('subjects')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching subject:', error);
    return null;
  }
  if (data) {
    return {
      ...data,
      title: data.title || data.name || 'Nomsiz Fan',
      name: data.name || data.title || 'Nomsiz Fan',
    };
  }
  return data;
}

export async function getLessonsBySubjectId(subjectId: string): Promise<Lesson[]> {
 const supabase = createClient();
 const { data, error } = await supabase
 .from('lessons')
 .select('*')
 .eq('subject_id', subjectId)
 .order('order_num', { ascending: true });

 if (error) {
 console.error('Error fetching lessons:', error);
 return [];
 }
 return data || [];
}

export async function getLessonById(id: string): Promise<Lesson | null> {
 const supabase = createClient();
 const { data, error } = await supabase
 .from('lessons')
 .select('*')
 .eq('id', id)
 .single();

 if (error) {
 console.error('Error fetching lesson:', error);
 return null;
 }
 return data;
}

export async function getMaterialsByLessonId(lessonId: string): Promise<Material[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('materials')
    .select('*')
    .eq('lesson_id', lessonId)
    .order('created_at', { ascending: true });

  if (error) {
    console.error('Error fetching materials:', error);
    return [];
  }
  return data || [];
}

/**
 * Batch fetch materials for multiple lessons in a single query (prevents N+1 requests)
 */
export async function getMaterialsByLessonIds(lessonIds: string[]): Promise<Record<string, Material[]>> {
  const grouped: Record<string, Material[]> = {};
  for (const id of lessonIds) {
    grouped[id] = [];
  }
  if (!lessonIds.length) return grouped;

  const supabase = createClient();
  const { data, error } = await supabase
    .from('materials')
    .select('*')
    .in('lesson_id', lessonIds)
    .order('created_at', { ascending: true });

  if (error) {
    console.error('Error batch fetching materials:', error);
    return grouped;
  }

  for (const item of data || []) {
    if (!grouped[item.lesson_id]) {
      grouped[item.lesson_id] = [];
    }
    grouped[item.lesson_id].push(item);
  }
  return grouped;
}

// -------------------------------------------------------------
// PROMAX COIN SHOP FUNCTIONS
// -------------------------------------------------------------

export interface ShopItem {
  id: string;
  title: string;
  description: string;
  price_coins: number;
  category: 'merch' | 'exam' | 'discount' | 'gadget';
  image_url?: string;
  stock: number;
  is_active: boolean;
  created_at?: string;
}

export interface ShopOrder {
  id: string;
  student_id: string;
  item_id: string;
  coins_spent: number;
  status: 'pending' | 'delivered' | 'cancelled';
  notes?: string;
  created_at: string;
  item?: ShopItem;
  student?: { full_name: string; phone?: string };
}

export async function getShopItems(): Promise<ShopItem[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('shop_items')
    .select('id, title, description, price_coins, category, image_url, stock, is_active, created_at')
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  if (error || !data) {
    return [];
  }
  return data;
}

export async function purchaseShopItem(studentId: string, item: ShopItem): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  // 1. Get student profile & coins balance
  const { data: profile, error: profileErr } = await supabase
    .from('profiles')
    .select('coins')
    .eq('id', studentId)
    .single();

  if (profileErr || !profile) {
    return { success: false, error: "Profil topilmadi" };
  }

  if (typeof item.stock === 'number' && item.stock <= 0) {
    return { success: false, error: "Ushbu sovg'a hozircha tugagan" };
  }

  const currentCoins = profile.coins || 0;
  if (currentCoins < item.price_coins) {
    return { success: false, error: `Tangalaringiz yetarli emas! Sizda ${currentCoins} tanga bor, sovg'a narxi ${item.price_coins} tanga.` };
  }

  // 2. Deduct coins
  const newBalance = currentCoins - item.price_coins;
  const { error: updateErr } = await supabase
    .from('profiles')
    .update({ coins: newBalance })
    .eq('id', studentId);

  if (updateErr) {
    return { success: false, error: "Tangani ayirishda xatolik" };
  }

  // 3. Create order row and refund if insertion fails
  const { error: orderErr } = await supabase.from('shop_orders').insert({
    student_id: studentId,
    item_id: item.id.startsWith('item-') ? null : item.id,
    coins_spent: item.price_coins,
    status: 'pending',
    notes: `Sovg'a: ${item.title}`
  });

  if (orderErr) {
    console.error("Order creation error, refunding coins:", orderErr);
    await supabase.from('profiles').update({ coins: currentCoins }).eq('id', studentId);
    return { success: false, error: "Buyurtmani saqlashda xatolik yuz berdi, tangalaringiz qaytarildi" };
  }

  // Reduce stock if DB item
  if (!item.id.startsWith('item-')) {
    await supabase.from('shop_items').update({ stock: Math.max(0, item.stock - 1) }).eq('id', item.id);
  }

  return { success: true };
}

export async function getStudentOrders(studentId: string): Promise<ShopOrder[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('shop_orders')
    .select('id, student_id, item_id, coins_spent, status, notes, created_at, item:shop_items(id, title, price_coins, category)')
    .eq('student_id', studentId)
    .order('created_at', { ascending: false });

  if (error) return [];
  return (data || []) as unknown as ShopOrder[];
}

export async function adminGetShopOrders(): Promise<ShopOrder[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('shop_orders')
    .select('*, item:shop_items(*), student:profiles!student_id(full_name, phone)')
    .order('created_at', { ascending: false });

  if (error) return [];
  return data || [];
}

export async function adminUpdateOrderStatus(
  orderId: string,
  status: 'delivered' | 'cancelled',
  studentId?: string,
  coinsSpent?: number
): Promise<{ success: boolean; coinsAdded?: number }> {
  const supabase = createClient();

  // 1. Fetch current order details
  const { data: order } = await supabase
    .from('shop_orders')
    .select('*, item:shop_items(*)')
    .eq('id', orderId)
    .single();

  const targetStudentId = studentId || order?.student_id;
  const targetNotes = order?.notes || '';
  const isCoinPurchase = !order?.item_id && (targetNotes.includes('Coin xaridi') || targetNotes.includes('coin'));

  let coinsAdded = 0;
  if (status === 'delivered' && targetStudentId && isCoinPurchase) {
    const match = targetNotes.match(/(\d+)\s*coin/i);
    if (match && match[1]) {
      coinsAdded = parseInt(match[1], 10);
    }
  }

  // 2. If it's a coin purchase being marked delivered, call our server API for guaranteed update
  if (status === 'delivered' && isCoinPurchase && targetStudentId && coinsAdded > 0) {
    try {
      const res = await fetch('/api/admin/credit-coins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: targetStudentId,
          coinsToAdd: coinsAdded,
          orderId: orderId,
          status: 'delivered'
        })
      });
      const data = await res.json();
      if (data.success) {
        return { success: true, coinsAdded };
      }
    } catch (apiErr) {
      console.error("API route error, falling back to direct query:", apiErr);
    }
  }

  // 3. Atomic pending-only update (prevents double-refund / double-approval race)
  const { data: updatedOrder, error } = await supabase
    .from('shop_orders')
    .update({ status })
    .eq('id', orderId)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle();

  if (error || !updatedOrder) return { success: false };

  // 4. Refund coins & restore item stock if regular gift order was cancelled
  if (status === 'cancelled') {
    const refundAmount = coinsSpent ?? order?.coins_spent ?? 0;
    if (targetStudentId && refundAmount > 0) {
      const { error: rpcErr } = await supabase.rpc('increment_student_coins', {
        p_student_id: targetStudentId,
        p_amount: refundAmount,
      });
      if (rpcErr) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('coins')
          .eq('id', targetStudentId)
          .single();
        if (profile) {
          await supabase
            .from('profiles')
            .update({ coins: (profile.coins || 0) + refundAmount })
            .eq('id', targetStudentId);
        }
      }
    }

    // Restore 1 unit of stock for cancelled gift items
    if (order?.item_id && order.item && typeof order.item.stock === 'number') {
      await supabase
        .from('shop_items')
        .update({ stock: order.item.stock + 1 })
        .eq('id', order.item_id);
    }
  }

  return { success: true, coinsAdded };
}

export async function adminCreditCoinsDirectly(
  studentId: string,
  coinsToAdd: number,
  orderId?: string,
  reason?: string
): Promise<{ success: boolean; newBalance?: number; error?: string }> {
  try {
    const res = await fetch('/api/admin/credit-coins', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId,
        coinsToAdd,
        orderId,
        reason,
        status: 'delivered'
      })
    });
    const data = await res.json();
    if (data.success) {
      return { success: true, newBalance: data.newBalance };
    }
    return { success: false, error: data.error || "Server xatosi" };
  } catch (err: any) {
    console.error("Credit coins fetch error:", err);
    return { success: false, error: err.message };
  }
}

export async function adminUpdateShopItem(itemId: string, updates: Partial<ShopItem>): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  // If mock item with string ID like 'item-1', insert as new DB item
  if (itemId.startsWith('item-')) {
    const { error } = await supabase.from('shop_items').insert({
      title: updates.title || "Sovg'a",
      description: updates.description || "",
      price_coins: updates.price_coins || 100,
      stock: updates.stock || 10,
      category: updates.category || "merch",
      image_url: updates.image_url || "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=500&auto=format&fit=crop&q=80",
      is_active: true
    });

    if (error) return { success: false, error: error.message };
    return { success: true };
  }

  const { error } = await supabase
    .from('shop_items')
    .update(updates)
    .eq('id', itemId);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function adminDeleteShopItem(itemId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (itemId.startsWith('item-')) {
    return { success: true };
  }

  const { error } = await supabase
    .from('shop_items')
    .delete()
    .eq('id', itemId);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

// ── COIN PURCHASE PACKAGES ──
export interface CoinPackage {
  id: string;
  name: string;
  coins: number;
  originalPriceUzs: number;
  priceUzs: number;
  perCoinPrice: string;
  discountBadge?: string;
  tagBadge?: string;
  theme: 'starter' | 'standard' | 'pro' | 'vip';
  icon: 'sparkles' | 'star' | 'rocket' | 'crown';
}

export const COIN_PACKAGES: CoinPackage[] = [
  {
    id: "starter",
    name: "Starter",
    coins: 100,
    originalPriceUzs: 15000,
    priceUzs: 9000,
    perCoinPrice: "90 so'm / coin",
    discountBadge: "-40%",
    tagBadge: "Boshlang'ich",
    theme: "starter",
    icon: "sparkles"
  },
  {
    id: "standard",
    name: "Standard",
    coins: 300,
    originalPriceUzs: 40000,
    priceUzs: 24000,
    perCoinPrice: "80 so'm / coin",
    discountBadge: "-40%",
    tagBadge: "Mashhur",
    theme: "standard",
    icon: "star"
  },
  {
    id: "pro",
    name: "Pro",
    coins: 700,
    originalPriceUzs: 85000,
    priceUzs: 49000,
    perCoinPrice: "70 so'm / coin",
    discountBadge: "-42%",
    tagBadge: "Eng foydali",
    theme: "pro",
    icon: "rocket"
  },
  {
    id: "vip",
    name: "VIP Chempion",
    coins: 1500,
    originalPriceUzs: 170000,
    priceUzs: 89000,
    perCoinPrice: "59 so'm / coin",
    discountBadge: "-47%",
    tagBadge: "VIP To'plam",
    theme: "vip",
    icon: "crown"
  }
];

export async function buyCoinsPackage(
  studentId: string,
  totalCoins: number,
  priceUzs: number,
  paymentMethod: string,
  packageName: string
): Promise<{ success: boolean; newBalance?: number; error?: string }> {
  const supabase = createClient();

  try {
    // 1. Record pending order in shop_orders so admin can see and verify
    try {
      await supabase.from('shop_orders').insert({
        student_id: studentId,
        item_id: null,
        coins_spent: 0,
        status: 'pending',
        notes: `Coin xaridi: ${packageName} (${totalCoins} coin - ${priceUzs.toLocaleString()} so'm)`
      });
    } catch (orderErr) {
      console.log("Order record fallback:", orderErr);
    }

    // 2. Optionally record notification
    try {
      await supabase.from('notifications').insert({
        user_id: studentId,
        title: "Coin xarid so'rovi yuborildi ⏳",
        message: `${packageName} (${totalCoins} coin, ${priceUzs.toLocaleString()} so'm) bo'yicha to'lov cheki yuborildi. Admin tekshiruvidan so'ng hisobingizga qo'shiladi.`,
        type: 'info',
        is_read: false
      });
    } catch (nErr) {
      // Ignored if notifications table is not set up
    }

    return { success: true };
  } catch (err: any) {
    console.error("Coin purchase error:", err);
    return { success: false, error: err.message || "Xatolik yuz berdi" };
  }
}

