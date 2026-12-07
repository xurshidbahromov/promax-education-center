import { createClient } from '@/utils/supabase/client';
import { UserProfile } from './profile';
import directionsData from "@/data/dtm_directions.json";

export interface StudentGroupInfo {
  id: string;
  name: string;
  subject?: string;
}

export interface Student extends UserProfile {
  status?: string; // Derived or placeholder
  course?: string; // Derived or placeholder
  joined_at: string;
  groups?: StudentGroupInfo[];
  is_enrolled?: boolean;
}

// Teacher Interface (extending Profile)
export interface Teacher extends UserProfile {
  subjects: string[];
  total_tests: number;
  joined_date: string;
  groups_count?: number;
  students_count?: number;
  assigned_groups?: { id: string; name: string; subject?: string }[];
}

// Fetch Teachers
export async function getTeachers(searchTerm: string = ""): Promise<Teacher[]> {
  const supabase = createClient();

  let query = supabase
    .from('profiles')
    .select(`
      *,
      groups:groups!groups_teacher_id_fkey(
        id,
        name,
        subject:subjects(title),
        group_students:group_students(id)
      )
    `)
    .eq('role', 'teacher')
    .order('created_at', { ascending: false });

  if (searchTerm) {
    query = query.or(`full_name.ilike.%${searchTerm}%,phone.ilike.%${searchTerm}%`);
  }

  const { data, error } = await query;

  if (error) {
    const { data: basicData, error: basicError } = await supabase
      .from('profiles')
      .select('*')
      .eq('role', 'teacher')
      .order('created_at', { ascending: false });

    if (basicError) {
      console.error('Error fetching teachers:', basicError);
      return [];
    }

    return (basicData || []).map(profile => ({
      ...profile,
      joined_date: profile.created_at,
      subjects: profile.settings?.subjects || [],
      total_tests: 0,
      groups_count: 0,
      students_count: 0,
      assigned_groups: [],
    }));
  }

  return (data || []).map((profile: any) => {
    const rawGroups = profile.groups || [];
    const assignedGroups = rawGroups.map((g: any) => ({
      id: g.id,
      name: g.name,
      subject: g.subject?.title || '',
    }));

    const groupSubjects = assignedGroups.map((g: any) => g.subject).filter(Boolean);
    const settingSubjects = profile.settings?.subjects || [];
    const allSubjects = Array.from(new Set([...groupSubjects, ...settingSubjects]));

    let totalStudents = 0;
    rawGroups.forEach((g: any) => {
      totalStudents += (g.group_students || []).length;
    });

    return {
      ...profile,
      joined_date: profile.created_at,
      subjects: allSubjects,
      total_tests: 0,
      groups_count: rawGroups.length,
      students_count: totalStudents,
      assigned_groups: assignedGroups,
    };
  });
}

// Get Single Teacher
export async function getTeacher(id: string): Promise<Teacher | null> {
 const supabase = createClient();

 const { data, error } = await supabase
 .from('profiles')
 .select('*')
 .eq('id', id)
 .eq('role', 'teacher')
 .single();

 if (error || !data) {
 console.error('Error fetching teacher:', error);
 return null;
 }

 return {
 ...data,
 joined_date: data.created_at,
 subjects: data.settings?.subjects || [],
 total_tests: 0
 };
}

// Update Teacher
export async function updateTeacher(id: string, updates: { full_name: string; phone: string; subjects: string[] }): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  // 1. Get current settings safely (abort on error so we never wipe existing settings keys)
  const { data: profile, error: fetchErr } = await supabase.from('profiles').select('settings').eq('id', id).single();
  if (fetchErr) {
    return { success: false, error: fetchErr.message };
  }
  const currentSettings = profile?.settings || {};

  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: updates.full_name,
      phone: updates.phone,
      settings: {
        ...currentSettings,
        subjects: updates.subjects
      }
    })
    .eq('id', id);

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true };
}

// Demote Teacher (also unassigns from groups so demoted users lose group payment read access)
export async function demoteTeacher(id: string): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  const { error } = await supabase
    .from('profiles')
    .update({ role: 'student' })
    .eq('id', id);

  if (error) {
    return { success: false, error: error.message };
  }

  await supabase
    .from('groups')
    .update({ teacher_id: null })
    .eq('teacher_id', id);

  return { success: true };
}

// Promote user to teacher (by ID)
export async function promoteToTeacher(userId: string, subjects: string[] = []): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  const { data: profile, error: fetchErr } = await supabase.from('profiles').select('settings').eq('id', userId).single();
  if (fetchErr) {
    return { success: false, error: fetchErr.message };
  }
  const currentSettings = profile?.settings || {};

  const newSettings = {
    ...currentSettings,
    subjects: subjects
  };

  const { error: updateError } = await supabase
    .from('profiles')
    .update({
      role: 'teacher',
      settings: newSettings
    })
    .eq('id', userId);

  if (updateError) {
    return { success: false, error: updateError.message };
  }

  return { success: true };
}

function sanitizePostgrestSearch(term: string): string {
  return term.replace(/[,()\\]/g, ' ').trim();
}

export interface AdminActor {
  userId: string | null;
  role: string | null;
  isTeacher: boolean;
}

let cachedActor: { data: AdminActor; ts: number } | null = null;

export async function getCurrentAdminActor(): Promise<AdminActor> {
  if (cachedActor && Date.now() - cachedActor.ts < 30_000) {
    return cachedActor.data;
  }
  const supabase = createClient();
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return { userId: null, role: null, isTeacher: false };
    }
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    const role = profile?.role || null;
    const actor: AdminActor = {
      userId: user.id,
      role,
      isTeacher: role === 'teacher',
    };
    cachedActor = { data: actor, ts: Date.now() };
    return actor;
  } catch {
    return { userId: null, role: null, isTeacher: false };
  }
}

export async function getStudents(searchTerm: string = ""): Promise<Student[]> {
  const supabase = createClient();
  const cleanSearch = sanitizePostgrestSearch(searchTerm);
  const actor = await getCurrentAdminActor();

  // Data isolation: Teachers only see students enrolled in their own groups
  let teacherStudentIds: string[] | null = null;
  if (actor.isTeacher && actor.userId) {
    const { data: teacherGroups } = await supabase
      .from('groups')
      .select('id')
      .eq('teacher_id', actor.userId);

    const groupIds = (teacherGroups || []).map((g: any) => g.id);
    if (groupIds.length === 0) return [];

    const { data: enrolledRows } = await supabase
      .from('group_students')
      .select('student_id')
      .in('group_id', groupIds);

    teacherStudentIds = Array.from(
      new Set((enrolledRows || []).map((r: any) => r.student_id).filter(Boolean))
    );
    if (teacherStudentIds.length === 0) return [];
  }

  let query = supabase
    .from('profiles')
    .select(`
      *,
      group_students:group_students(
        id,
        group:groups(
          id,
          name,
          subject:subjects(title)
        )
      )
    `)
    .eq('role', 'student')
    .order('created_at', { ascending: false });

  if (teacherStudentIds) {
    query = query.in('id', teacherStudentIds);
  }

  if (cleanSearch) {
    query = query.or(`full_name.ilike.%${cleanSearch}%,phone.ilike.%${cleanSearch}%,parent_phone.ilike.%${cleanSearch}%,parent_name.ilike.%${cleanSearch}%`);
  }

  const { data, error } = await query;

  if (error) {
    let basicQuery = supabase
      .from('profiles')
      .select('*')
      .eq('role', 'student')
      .order('created_at', { ascending: false });

    if (teacherStudentIds) {
      basicQuery = basicQuery.in('id', teacherStudentIds);
    }

    if (cleanSearch) {
      basicQuery = basicQuery.or(`full_name.ilike.%${cleanSearch}%,phone.ilike.%${cleanSearch}%`);
    }

    const { data: basicData, error: basicError } = await basicQuery;

    if (basicError) {
      console.error('Error fetching students:', basicError);
      return [];
    }

    return (basicData || []).map(profile => ({
      ...profile,
      joined_at: profile.created_at || '',
      status: 'Unassigned',
      course: 'N/A',
      groups: [],
      is_enrolled: false,
    }));
  }

  return (data || []).map((profile: any) => {
    const rawGroupStudents = profile.group_students || [];
    const groups: StudentGroupInfo[] = rawGroupStudents
      .map((gs: any) => {
        if (!gs.group) return null;
        return {
          id: gs.group.id,
          name: gs.group.name,
          subject: gs.group.subject?.title || '',
        };
      })
      .filter(Boolean);

    const isEnrolled = groups.length > 0;

    return {
      ...profile,
      joined_at: profile.created_at || '',
      status: isEnrolled ? 'Active' : 'Unassigned',
      course: groups.map(g => g.name).join(', ') || 'Guruhsiz',
      groups,
      is_enrolled: isEnrolled,
    };
  });
}

// Get Single Student
export async function getStudent(id: string): Promise<Student | null> {
 const supabase = createClient();

 const { data, error } = await supabase
 .from('profiles')
 .select('*')
 .eq('id', id)
 .eq('role', 'student')
 .single();

 if (error || !data) {
 console.error('Error fetching student:', error);
 return null;
 }

 return {
 ...data,
 joined_at: data.created_at,
 status: 'Active',
 course: 'N/A'
 };
}

// Update Student
export async function updateStudent(id: string, updates: { full_name: string; phone: string; parent_phone?: string | null; parent_name?: string | null }): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  const payload: any = {
    full_name: updates.full_name,
    phone: updates.phone,
  };
  if (updates.parent_phone !== undefined) payload.parent_phone = updates.parent_phone;
  if (updates.parent_name !== undefined) payload.parent_name = updates.parent_name;

  const { error } = await supabase
    .from('profiles')
    .update(payload)
    .eq('id', id);

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true };
}

// Delete Student (Cascades cleanly across all child records and removes profile)
export async function deleteStudent(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch('/api/admin/delete-user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: id })
    });

    const data = await res.json();
    if (!res.ok) {
      return { success: false, error: data.error || "O'chirishda xatolik yuz berdi" };
    }

    return { success: true };
  } catch (err: any) {
    console.error('Delete student request error:', err);
    return { success: false, error: err.message || "Server bilan bog'lanishda xatolik" };
  }
}

export async function createMockExam(
  title: string,
  date: string,
  maxScore: number = 189.0
): Promise<{ success: boolean; data?: any; error?: string }> {
  const supabase = createClient();
  try {
    const { data, error } = await supabase
      .from('exams')
      .insert({
        title,
        date,
        type: 'dtm',
        status: 'finished',
        max_score: maxScore
      })
      .select()
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (err: any) {
    console.error('Error creating mock exam:', err);
    return { success: false, error: err.message };
  }
}

export async function getExamsList(): Promise<any[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('exams')
    .select('*')
    .order('date', { ascending: false });

  if (error) {
    console.error('Error fetching exams:', error);
    return [];
  }
  return data || [];
}

export async function deleteExam(examId: string, examTitle?: string): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();
  try {
    // 1. Delete associated results & exam by exam_id (safe single-exam deletion)
    if (examId && !examId.includes('___')) {
      const { error: resErr } = await supabase
        .from('results')
        .delete()
        .eq('exam_id', examId);
      if (resErr) return { success: false, error: resErr.message };

      const { error: exErr } = await supabase
        .from('exams')
        .delete()
        .eq('id', examId);
      if (exErr) return { success: false, error: exErr.message };

      return { success: true };
    }

    // 2. Fallback: aggregate key (examTitle___examDate) or title-only delete
    if (examTitle) {
      const datePart = examId && examId.includes('___') ? examId.split('___')[1] : undefined;
      let findQuery = supabase.from('exams').select('id').eq('title', examTitle);
      if (datePart) {
        findQuery = findQuery.eq('date', datePart);
      }
      const { data: foundExams, error: findErr } = await findQuery;
      if (findErr) return { success: false, error: findErr.message };

      if (foundExams && foundExams.length > 0) {
        const ids = foundExams.map((ex: any) => ex.id);
        const { error: rErr } = await supabase.from('results').delete().in('exam_id', ids);
        if (rErr) return { success: false, error: rErr.message };
        const { error: eErr } = await supabase.from('exams').delete().in('id', ids);
        if (eErr) return { success: false, error: eErr.message };
      }
    }

    return { success: true };
  } catch (err: any) {
    console.error('Error deleting exam:', err);
    return { success: false, error: err.message };
  }
}

export async function saveExamResult(
  studentId: string,
  examDate: string,
  directionCode: string,
  scores: any,
  customExamTitle?: string,
  customExamId?: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  try {
    // 1. Find or Create Exam (match both title AND date so different dates don't merge)
    let examId = customExamId;
    if (!examId) {
      const examTitleToFind = customExamTitle || `DTM Mock Exam (${examDate})`;
      const { data: existingExams } = await supabase
        .from('exams')
        .select('id')
        .eq('title', examTitleToFind)
        .eq('date', examDate)
        .limit(1);

      if (existingExams && existingExams.length > 0) {
        examId = existingExams[0].id;
      } else {
        // Create new exam
        const { data: newExam, error: createExamError } = await supabase
          .from('exams')
          .insert({
            title: examTitleToFind,
            date: examDate,
            type: 'dtm',
            status: 'finished',
            max_score: 189.0
          })
          .select()
          .single();

        if (createExamError) throw new Error('Error creating exam: ' + createExamError.message);
        examId = newExam.id;
      }
    }

 // 2. Find or Create Direction
 let directionId;
 const { data: existingDirection } = await supabase
 .from('directions')
 .select('id')
 .eq('code', directionCode)
 .single();

 if (existingDirection) {
 directionId = existingDirection.id;
 } else {
 // Find details from JSON
 const dirInfo = directionsData.find(d => d.code === directionCode);
 if (!dirInfo) throw new Error('Invalid direction code');

 const { data: newDirection, error: createDirError } = await supabase
 .from('directions')
 .insert({
 code: dirInfo.code,
 title: dirInfo.name
 })
 .select()
 .single();

 if (createDirError) throw new Error('Error creating direction: '+ createDirError.message);
 directionId = newDirection.id;
 }

  // 3. Save Result (Upsert on exam_id, student_id)
  const resultPayload = {
    student_id: studentId,
    exam_id: examId,
    direction_id: directionId,
    total_score: scores.total,
    compulsory_math_score: scores.comp_math,
    compulsory_history_score: scores.comp_history,
    compulsory_lang_score: scores.comp_lang,
    subject_1_score: scores.subject_1,
    subject_2_score: scores.subject_2
  };

  const { error: saveError } = await supabase
    .from('results')
    .upsert(resultPayload, { onConflict: 'exam_id,student_id' });

  if (saveError) {
    // If upsert fails or onConflict syntax differs, check for existing row and update
    const { data: existing } = await supabase
      .from('results')
      .select('id')
      .eq('exam_id', examId)
      .eq('student_id', studentId)
      .maybeSingle();

    if (existing) {
      const { error: updateError } = await supabase
        .from('results')
        .update(resultPayload)
        .eq('id', existing.id);
      if (updateError) throw updateError;
    } else {
      throw saveError;
    }
  }

  return { success: true };

  } catch (error: any) {
    console.error('Save result error:', error);
    return { success: false, error: error.message };
  }
}

export async function getAllResults(limit: number = 500): Promise<any[]> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from('results')
    .select(`
      *,
      student:profiles!results_student_id_fkey(id, full_name, phone, parent_name, parent_phone, telegram_id),
      exam:exams(id, title, date, status, max_score),
      direction:directions(id, title, code)
    `)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('Error fetching results:', error);
    return [];
  }

  return data;
}

export async function getStudentResults(studentId: string): Promise<any[]> {
 const supabase = createClient();

 const { data, error } = await supabase
 .from('results')
 .select(`
 *,
 exam:exams(title, date),
 direction:directions(title, code)
 `)
 .eq('student_id', studentId)
 .order('created_at', { ascending: false });

 if (error) {
 console.error('Error fetching student results:', error);
 return [];
 }

 return data;
}

export async function getResultById(id: string): Promise<any | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('results')
    .select(`
      *,
      student:profiles!results_student_id_fkey(id, full_name, phone, parent_name, parent_phone, telegram_id),
      exam:exams(id, title, date, status, max_score),
      direction:directions(id, title, code)
    `)
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching result by id:', error);
    return null;
  }
  return data;
}

export async function updateFullResult(
  resultId: string,
  studentId: string,
  examDate: string,
  directionCode: string,
  scores: {
    total: number;
    comp_math?: number;
    comp_history?: number;
    comp_lang?: number;
    subject_1?: number;
    subject_2?: number;
  },
  examTitle?: string
) {
  const supabase = createClient();
  try {
    // 1. Resolve Exam
    let examId: string | null = null;
    if (examTitle) {
      const { data: existingExam } = await supabase
        .from('exams')
        .select('id')
        .eq('title', examTitle)
        .maybeSingle();

      if (existingExam) {
        examId = existingExam.id;
      }
    }

    // 2. Resolve Direction
    let directionId: string | null = null;
    const { data: existingDirection } = await supabase
      .from('directions')
      .select('id')
      .eq('code', directionCode)
      .maybeSingle();

    if (existingDirection) {
      directionId = existingDirection.id;
    } else {
      const dirInfo = directionsData.find(d => d.code === directionCode);
      if (dirInfo) {
        const { data: newDirection } = await supabase
          .from('directions')
          .insert({ code: dirInfo.code, title: dirInfo.name })
          .select()
          .single();
        if (newDirection) directionId = newDirection.id;
      }
    }

    const updates: any = {
      student_id: studentId,
      total_score: scores.total,
      compulsory_math_score: scores.comp_math,
      compulsory_history_score: scores.comp_history,
      compulsory_lang_score: scores.comp_lang,
      subject_1_score: scores.subject_1,
      subject_2_score: scores.subject_2,
    };

    if (examId) updates.exam_id = examId;
    if (directionId) updates.direction_id = directionId;

    const { data, error } = await supabase
      .from('results')
      .update(updates)
      .eq('id', resultId)
      .select();

    if (error) throw error;
    return { success: true, data };
  } catch (error: any) {
    console.error('Update full result error:', error);
    return { success: false, error: error.message };
  }
}

export async function updateResult(id: string, updates: { total_score?: number; notes?: string }) {
  const supabase = createClient();

  const { data, error } = await supabase
    .from('results')
    .update(updates)
    .eq('id', id)
    .select();

  if (error) {
    const { data: attData, error: attError } = await supabase
      .from('test_attempts')
      .update({ score: updates.total_score })
      .eq('id', id)
      .select();

    if (attError) {
      console.error('Error updating result:', error || attError);
      return { success: false, error: (error || attError).message };
    }
    return { success: true, data: attData };
  }

  return { success: true, data };
}

export async function deleteResult(id: string) {
  const supabase = createClient();

  const { error } = await supabase
    .from('results')
    .delete()
    .eq('id', id);

  if (error) {
    const { error: attError } = await supabase
      .from('test_attempts')
      .delete()
      .eq('id', id);

    if (attError) {
      console.error('Error deleting result:', error || attError);
      return { success: false, error: (error || attError).message };
    }
  }

  return { success: true };
}

// Admin Dashboard Stats
export async function getAdminStats() {
  const supabase = createClient();

  try {
    const actor = await getCurrentAdminActor();

    // Scoped stats for teachers (only their groups & students; center revenue hidden)
    if (actor.isTeacher && actor.userId) {
      const [{ data: myGroups }, { count: totalTests }] = await Promise.all([
        supabase
          .from('groups')
          .select('id')
          .eq('teacher_id', actor.userId)
          .eq('status', 'active'),
        supabase
          .from('tests')
          .select('*', { count: 'exact', head: true })
          .eq('created_by', actor.userId),
      ]);

      const groupIds = (myGroups || []).map((g: any) => g.id);
      let myStudentCount = 0;
      if (groupIds.length > 0) {
        const { data: enrolled } = await supabase
          .from('group_students')
          .select('student_id')
          .in('group_id', groupIds);
        myStudentCount = new Set((enrolled || []).map((e: any) => e.student_id)).size;
      }

      return {
        totalStudents: myStudentCount,
        activeTeachers: 1,
        totalGroups: groupIds.length,
        totalTests: totalTests || 0,
        monthlyRevenue: '—',
        rawMonthlyRevenue: 0,
        isTeacher: true,
      };
    }

    const tashkentNow = new Date(Date.now() + 5 * 60 * 60 * 1000);
    const currentMonth = `${tashkentNow.getUTCFullYear()}-${String(tashkentNow.getUTCMonth() + 1).padStart(2, '0')}`;

    const [
      { count: totalStudents },
      { count: activeTeachers },
      { count: totalGroups },
      { count: totalTests },
      { data: paymentsData }
    ] = await Promise.all([
      supabase
        .from('profiles')
        .select('*', { count: 'exact', head: true })
        .eq('role', 'student'),
      supabase
        .from('profiles')
        .select('*', { count: 'exact', head: true })
        .eq('role', 'teacher'),
      supabase
        .from('groups')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'active'),
      supabase
        .from('exams')
        .select('*', { count: 'exact', head: true }),
      supabase
        .from('payments')
        .select('amount')
        .eq('month_year', currentMonth)
    ]);

    const monthlyRevenueRaw = (paymentsData || []).reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);

    return {
      totalStudents: totalStudents || 0,
      activeTeachers: activeTeachers || 0,
      totalGroups: totalGroups || 0,
      totalTests: totalTests || 0,
      monthlyRevenue: monthlyRevenueRaw.toLocaleString('uz-UZ'),
      rawMonthlyRevenue: monthlyRevenueRaw,
      isTeacher: false,
    };
  } catch (error) {
    console.error('Error fetching admin stats:', error);
    return {
      totalStudents: 0,
      activeTeachers: 0,
      totalGroups: 0,
      totalTests: 0,
      monthlyRevenue: '0',
      rawMonthlyRevenue: 0,
      isTeacher: false,
    };
  }
}

// Admin Dashboard Recent Activity
export async function getRecentActivity() {
  const supabase = createClient();

  try {
    // Fetch latest results and latest student registrations in parallel
    const [{ data: recentResults }, { data: recentUsers }] = await Promise.all([
      supabase
        .from('results')
        .select(`
          id,
          created_at,
          total_score,
          student:profiles!results_student_id_fkey(full_name)
        `)
        .order('created_at', { ascending: false })
        .limit(5),
      supabase
        .from('profiles')
        .select('id, full_name, created_at, role')
        .eq('role', 'student')
        .order('created_at', { ascending: false })
        .limit(5)
    ]);

 // Normalize and merge
 const activities = [
 ...(recentResults || []).map((r: any) => ({
 id: r.id,
 user: r.student?.full_name || 'Unknown Student',
 action: `Imtihon topshirdi (${Number(r.total_score || 0).toFixed(1)} ball)`,
 date: r.created_at,
 status: 'Result', // for badge color
 type: 'exam'
 })),
 ...(recentUsers || []).map((u: any) => ({
 id: u.id,
 user: u.full_name || 'New User',
 action: 'Tizimdan ro\'yxatdan o\'tdi',
 date: u.created_at,
 status: 'New',
 type: 'user'
 }))
 ];

 // Sort by date desc
 return activities.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 10);

 } catch (error) {
 console.error('Error fetching recent activity:', error);
 return [];
 }
}

// Broadcast Notification
export async function broadcastNotification(
 title: string,
 message: string,
 type: 'info' | 'success' | 'warning' | 'error',
 audience: 'all' | 'students' | 'teachers' | 'admin' = 'all'
): Promise<{ success: boolean; error?: string; count?: number }> {
 const supabase = createClient();

 try {
 const { data, error } = await supabase.rpc('broadcast_announcement', {
 title,
 message,
 type,
 audience
 });

 if (error) throw error;

 // RPC returns { success: boolean, count?: number, error?: string }
 return data as { success: boolean; error?: string; count?: number };
 } catch (error: any) {
 console.error('Error broadcasting notification:', error);
 return { success: false, error: error.message };
 }
}

// ============================================================
// GURUHLAR (Groups) CRUD
// ============================================================

export interface Group {
  id: string;
  name: string;
  subject_id: string;
  description: string | null;
  max_students: number;
  schedule: string | null;
  teacher_id: string | null;
  status: 'active' | 'archived';
  price: number;
  created_at: string;
  updated_at: string;
  subject?: { title: string };
  teacher?: { full_name: string | null; email: string | null };
  student_count?: number;
}

export interface GroupStudent {
  id: string;
  group_id: string;
  student_id: string;
  joined_at: string;
  student?: { id: string; full_name: string | null; email: string | null; phone: string | null; avatar_url: string | null };
}

export async function getGroups(subjectId?: string): Promise<Group[]> {
  const supabase = createClient();
  const actor = await getCurrentAdminActor();

  let query = supabase
    .from("groups")
    .select("*, subject:subjects(title), teacher:profiles!groups_teacher_id_fkey(full_name, phone)")
    .order("created_at", { ascending: false });
  if (subjectId) query = query.eq("subject_id", subjectId);
  if (actor.isTeacher && actor.userId) query = query.eq("teacher_id", actor.userId);
  const { data, error } = await query;
  if (error) throw error;
  const groups = data || [];
  if (groups.length === 0) return [];
  const { data: counts } = await supabase
    .from("group_students").select("group_id").in("group_id", groups.map((g: any) => g.id));
  const countMap: Record<string, number> = {};
  (counts || []).forEach((row: any) => { countMap[row.group_id] = (countMap[row.group_id] || 0) + 1; });
  return groups.map((g: any) => ({ ...g, student_count: countMap[g.id] || 0 }));
}

export async function getGroup(id: string): Promise<Group | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("groups")
    .select("*, subject:subjects(title), teacher:profiles!groups_teacher_id_fkey(full_name, phone)")
    .eq("id", id).single();
  if (error) return null;
  return data;
}

export async function createGroup(groupData: {
  name: string; subject_id: string; description?: string;
  max_students?: number; schedule?: string; teacher_id?: string | null;
  price?: number;
}): Promise<{ success: boolean; error?: string; id?: string }> {
  const supabase = createClient();
  const { data, error } = await supabase.from("groups").insert(groupData).select("id").single();
  if (error) return { success: false, error: error.message };
  return { success: true, id: data.id };
}

export async function updateGroup(
  id: string,
  updates: Partial<{ name: string; description: string; max_students: number; schedule: string; teacher_id: string | null; status: "active" | "archived", price: number }>
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();
  const { error } = await supabase.from("groups").update(updates).eq("id", id);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function deleteGroup(id: string): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();
  const { error } = await supabase.from("groups").delete().eq("id", id);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function getGroupStudents(groupId: string): Promise<GroupStudent[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("group_students")
    .select("*, student:profiles!group_students_student_id_fkey(id, full_name, phone, avatar_url)")
    .eq("group_id", groupId).order("joined_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function addStudentToGroup(
  groupId: string, studentId: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();
  const { error } = await supabase.from("group_students").insert({ group_id: groupId, student_id: studentId });
  if (error) {
    if (error.code === "23505") return { success: false, error: "O'quvchi bu guruhda allaqachon mavjud" };
    return { success: false, error: error.message };
  }
  return { success: true };
}

export async function addMultipleStudentsToGroup(
  groupId: string, studentIds: string[]
): Promise<{ success: boolean; count: number; error?: string }> {
  if (!studentIds.length) return { success: true, count: 0 };
  const supabase = createClient();
  const rows = studentIds.map(id => ({ group_id: groupId, student_id: id }));
  const { error } = await supabase
    .from("group_students")
    .upsert(rows, { onConflict: "group_id,student_id", ignoreDuplicates: true });
  if (error) return { success: false, count: 0, error: error.message };
  return { success: true, count: studentIds.length };
}

export async function removeStudentFromGroup(
  groupId: string, studentId: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();
  const { error } = await supabase
    .from("group_students").delete().eq("group_id", groupId).eq("student_id", studentId);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function getStudentGroups(studentId: string): Promise<Group[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("group_students").select("group:groups(*, subject:subjects(title))").eq("student_id", studentId);
  if (error) throw error;
  return (data || []).map((d: any) => d.group).filter(Boolean);
}

export async function getStudentsNotInGroup(groupId: string, searchTerm: string = ""): Promise<Student[]> {
  const supabase = createClient();
  const { data: existing } = await supabase.from("group_students").select("student_id").eq("group_id", groupId);
  const existingIds = (existing || []).map((e: any) => e.student_id);
  let query = supabase.from("profiles").select("*").neq("role", "teacher").neq("role", "admin").order("full_name");
  if (existingIds.length > 0) query = query.not("id", "in", "(" + existingIds.join(",") + ")");
  if (searchTerm) query = query.or("full_name.ilike.%" + searchTerm + "%,phone.ilike.%" + searchTerm + "%,parent_phone.ilike.%" + searchTerm + "%");
  const { data, error } = await query.limit(50);
  if (error) throw error;
  return (data || []) as Student[];
}

// --- VIDEO LESSONS ---

export async function createVideoLesson(
  subjectId: string,
  title: string,
  videoUrlInput: string,
  description?: string,
  orderNum?: number,
  extraMaterial?: { title?: string; url?: string; type?: 'pdf' | 'link' } | null
): Promise<{ success: boolean; error?: string; id?: string }> {
  const supabase = createClient();
  const { extractRawVideoUrl } = await import('./video-utils');

  const cleanTitle = title.trim();
  const cleanVideoUrl = extractRawVideoUrl(videoUrlInput);
  const cleanDesc = (description || '').trim() || null;

  if (!cleanTitle) {
    return { success: false, error: "Dars nomini kiriting" };
  }

  // Auto-calculate next order_num if not provided
  let finalOrder = orderNum;
  if (finalOrder === undefined || finalOrder === null) {
    const { data: lastLesson } = await supabase
      .from('lessons')
      .select('order_num')
      .eq('subject_id', subjectId)
      .order('order_num', { ascending: false })
      .limit(1)
      .maybeSingle();
    finalOrder = (Number(lastLesson?.order_num) || 0) + 1;
  }

  // 1. Create Lesson
  const { data: lesson, error: lessonError } = await supabase
    .from('lessons')
    .insert({
      subject_id: subjectId,
      title: cleanTitle,
      description: cleanDesc,
      order_num: finalOrder,
    })
    .select()
    .single();

  if (lessonError || !lesson?.id) {
    return { success: false, error: lessonError?.message || "Dars yaratib bo'lmadi" };
  }

  // 2. Create Primary Video Material
  if (cleanVideoUrl) {
    const { error: materialError } = await supabase.from('materials').insert({
      lesson_id: lesson.id,
      title: cleanTitle,
      type: 'video',
      url: cleanVideoUrl,
    });

    if (materialError) {
      // Roll back orphan lesson if video material failed
      await supabase.from('lessons').delete().eq('id', lesson.id);
      return { success: false, error: materialError.message };
    }
  }

  // 3. Optional Extra PDF / Link Material
  if (extraMaterial?.url?.trim()) {
    const matType = extraMaterial.type || (extraMaterial.url.toLowerCase().includes('.pdf') ? 'pdf' : 'link');
    await supabase.from('materials').insert({
      lesson_id: lesson.id,
      title: extraMaterial.title?.trim() || (matType === 'pdf' ? "Dars konspekti (PDF)" : "Qo'shimcha havola"),
      type: matType,
      url: extraMaterial.url.trim(),
    });
  }

  return { success: true, id: lesson.id };
}

export async function updateVideoLesson(
  lessonId: string,
  title: string,
  description: string,
  videoUrlInput: string,
  orderNum?: number,
  extraMaterial?: { title?: string; url?: string; type?: 'pdf' | 'link' } | null
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();
  const { extractRawVideoUrl } = await import('./video-utils');

  const cleanTitle = title.trim();
  const cleanVideoUrl = extractRawVideoUrl(videoUrlInput);
  const cleanDesc = (description || '').trim() || null;

  // 1. Update Lesson
  const lessonUpdate: Record<string, any> = {
    title: cleanTitle,
    description: cleanDesc,
  };
  if (orderNum !== undefined && Number.isFinite(orderNum)) {
    lessonUpdate.order_num = orderNum;
  }

  const { error: lessonError } = await supabase
    .from('lessons')
    .update(lessonUpdate)
    .eq('id', lessonId);

  if (lessonError) return { success: false, error: lessonError.message };

  // 2. Update or insert primary video material
  const { data: existingVideos } = await supabase
    .from('materials')
    .select('id')
    .eq('lesson_id', lessonId)
    .eq('type', 'video')
    .order('created_at', { ascending: true });

  if (cleanVideoUrl) {
    if (existingVideos && existingVideos.length > 0) {
      const { error: materialError } = await supabase
        .from('materials')
        .update({ url: cleanVideoUrl, title: cleanTitle })
        .eq('id', existingVideos[0].id);
      if (materialError) return { success: false, error: materialError.message };
    } else {
      const { error: materialError } = await supabase.from('materials').insert({
        lesson_id: lessonId,
        title: cleanTitle,
        type: 'video',
        url: cleanVideoUrl,
      });
      if (materialError) return { success: false, error: materialError.message };
    }
  }

  // 3. Reconcile optional extra PDF/link attachment when explicitly passed
  if (extraMaterial !== undefined) {
    const { data: existingExtras } = await supabase
      .from('materials')
      .select('id')
      .eq('lesson_id', lessonId)
      .in('type', ['pdf', 'link'])
      .order('created_at', { ascending: true });

    const extraUrl = extraMaterial?.url?.trim() || '';
    if (extraUrl) {
      const matType = extraMaterial?.type || (extraUrl.toLowerCase().includes('.pdf') ? 'pdf' : 'link');
      const matTitle =
        extraMaterial?.title?.trim() ||
        (matType === 'pdf' ? "Dars konspekti (PDF)" : "Qo'shimcha havola");

      if (existingExtras && existingExtras.length > 0) {
        await supabase
          .from('materials')
          .update({ url: extraUrl, title: matTitle, type: matType })
          .eq('id', existingExtras[0].id);
      } else {
        await supabase.from('materials').insert({
          lesson_id: lessonId,
          title: matTitle,
          type: matType,
          url: extraUrl,
        });
      }
    } else if (existingExtras && existingExtras.length > 0) {
      await supabase.from('materials').delete().eq('id', existingExtras[0].id);
    }
  }

  return { success: true };
}

export async function reorderVideoLessons(
  orderedLessonIds: string[]
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();
  try {
    await Promise.all(
      orderedLessonIds.map((id, idx) =>
        supabase.from('lessons').update({ order_num: idx + 1 }).eq('id', id)
      )
    );
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Tartibni saqlab bo'lmadi" };
  }
}

export async function deleteVideoLesson(lessonId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();
  await supabase.from('materials').delete().eq('lesson_id', lessonId);
  const { error } = await supabase.from('lessons').delete().eq('id', lessonId);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

// Subject CRUD & Aliases
export async function createSubject(title: string, description?: string, cover_image?: string): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();
  const trimmedTitle = title.trim();

  // Supply both 'name' and 'title' so it satisfies both table schemas
  const fullPayload: any = {
    name: trimmedTitle,
    title: trimmedTitle,
    description: description?.trim() || null,
    cover_image: cover_image?.trim() || null,
  };

  const { error } = await supabase.from('subjects').insert(fullPayload);
  if (error) {
    // If 'title' column doesn't exist in the database, insert with 'name' only
    if (error.message?.includes('title') || error.code === '42703') {
      const fallbackPayload: any = {
        name: trimmedTitle,
        description: description?.trim() || null,
        cover_image: cover_image?.trim() || null,
      };
      const { error: fallbackError } = await supabase.from('subjects').insert(fallbackPayload);
      if (fallbackError) return { success: false, error: fallbackError.message };
      return { success: true };
    }
    return { success: false, error: error.message };
  }
  return { success: true };
}

export async function updateSubject(id: string, title: string, description?: string, cover_image?: string): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();
  const trimmedTitle = title.trim();

  const fullPayload: any = {
    name: trimmedTitle,
    title: trimmedTitle,
    description: description?.trim() || null,
    cover_image: cover_image?.trim() || null,
  };

  const { error } = await supabase.from('subjects').update(fullPayload).eq('id', id);
  if (error) {
    if (error.message?.includes('title') || error.code === '42703') {
      const fallbackPayload: any = {
        name: trimmedTitle,
        description: description?.trim() || null,
        cover_image: cover_image?.trim() || null,
      };
      const { error: fallbackError } = await supabase.from('subjects').update(fallbackPayload).eq('id', id);
      if (fallbackError) return { success: false, error: fallbackError.message };
      return { success: true };
    }
    return { success: false, error: error.message };
  }
  return { success: true };
}

export async function deleteSubject(id: string): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();
  const { error } = await supabase.from('subjects').delete().eq('id', id);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function getSubjectById(id: string) {
  const supabase = createClient();
  const { data } = await supabase.from('subjects').select('*').eq('id', id).single();
  if (data) {
    return {
      ...data,
      title: data.title || data.name || 'Nomsiz Fan',
      name: data.name || data.title || 'Nomsiz Fan',
    };
  }
  return data;
}

export async function getSubjectGroups(subjectId: string): Promise<Group[]> {
  return getGroups(subjectId);
}

export interface VideoLesson {
  id: string;
  subject_id: string;
  title: string;
  description: string | null;
  video_url: string;
  order_num: number;
  extra_material_url?: string | null;
  extra_material_title?: string | null;
  extra_material_type?: 'pdf' | 'link' | null;
  duration?: string;
  created_at: string;
}

export async function getSubjectLessons(subjectId: string): Promise<VideoLesson[]> {
  const supabase = createClient();
  const { data } = await supabase
    .from('lessons')
    .select('*, materials(id, title, type, url, created_at)')
    .eq('subject_id', subjectId)
    .order('order_num', { ascending: true })
    .order('created_at', { ascending: true });

  return (data || []).map((l: any, idx: number) => {
    const mats = Array.isArray(l.materials) ? l.materials : [];
    const videoMat = mats.find((m: any) => m.type === 'video' && m.url) || mats.find((m: any) => m.url);
    const extraMat = mats.find((m: any) => (m.type === 'pdf' || m.type === 'link') && m.url);
    return {
      id: l.id,
      subject_id: l.subject_id,
      title: l.title,
      description: l.description || null,
      video_url: videoMat?.url || l.video_url || '',
      order_num: Number(l.order_num) || idx + 1,
      extra_material_url: extraMat?.url || null,
      extra_material_title: extraMat?.title || null,
      extra_material_type: (extraMat?.type as 'pdf' | 'link') || null,
      duration: l.description && l.description.length <= 24 ? l.description : undefined,
      created_at: l.created_at,
    };
  });
}

export const assignStudentToGroup = addStudentToGroup;
export const assignMultipleStudentsToGroup = addMultipleStudentsToGroup;
export const demoteToStudent = demoteTeacher;

// ── TOURNAMENTS (MUSOBAQALAR) ADMIN QUERIES ──
import type { AdminTournamentComment } from './tournaments';
export type {
  TournamentQuestion,
  AdminTournament,
  AdminTournamentComment,
  TournamentParticipant,
  TournamentLeaderboardEntry
} from './tournaments';

export {
  getCachedAdminTournaments,
  getAdminTournaments,
  getTournamentById,
  duplicateAdminTournament,
  saveAdminTournament,
  deleteAdminTournament,
  registerForTournament,
  getTournamentRegistrations,
  getTournamentLeaderboard,
  submitTournamentAttempt
} from './tournaments';

export async function getAdminTournamentComments(): Promise<AdminTournamentComment[]> {
  const supabase = createClient();
  try {
    const { data, error } = await supabase
      .from('tournament_comments')
      .select('*')
      .eq('category', 'olympiad')
      .order('created_at', { ascending: false });
    
    if (!error && data) {
      return data;
    }
  } catch (err) {}
  return [];
}

export async function deleteAdminTournamentComment(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/tournament-comments?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) return { success: true };
  } catch {}
  const supabase = createClient();
  try {
    const { error } = await supabase.from('tournament_comments').delete().eq('id', id);
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Izohni o'chirishda xatolik" };
  }
}
