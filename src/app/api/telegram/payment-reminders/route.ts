import { NextRequest, NextResponse } from 'next/server';
import { createClient, createTelegramBotClient } from '@/utils/supabase/server';
import { sendMessage, escapeTelegramHtml } from '@/lib/telegram/bot';

export const dynamic = 'force-dynamic';

const UZ_MONTHS = [
  'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun',
  'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr',
];

function getTashkentMonthKey(): string {
  const tashkentNow = new Date(Date.now() + 5 * 60 * 60 * 1000);
  const yyyy = tashkentNow.getUTCFullYear();
  const mm = String(tashkentNow.getUTCMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

function formatMonthLabel(monthYear: string): string {
  const [y, m] = monthYear.split('-');
  const idx = parseInt(m, 10) - 1;
  if (idx >= 0 && idx < 12) return `${UZ_MONTHS[idx]} ${y}`;
  return monthYear;
}

async function authorizeRequest(request: NextRequest): Promise<boolean> {
  const authHeader = request.headers.get('authorization') || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const cronSecret = request.headers.get('x-cron-secret') || request.headers.get('x-internal-secret') || bearerToken;

  const validSecrets = [
    process.env.CRON_SECRET,
    process.env.INTERNAL_NOTIFY_SECRET,
    process.env.TELEGRAM_WEBHOOK_SECRET,
    process.env.TELEGRAM_BOT_TOKEN,
  ].filter(Boolean);

  if (cronSecret && validSecrets.includes(cronSecret)) {
    return true;
  }

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    return Boolean(profile && ['admin', 'staff', 'superadmin'].includes(profile.role));
  } catch {
    return false;
  }
}

interface DebtorEntry {
  studentId: string;
  studentName: string;
  studentTelegramId: number | null;
  groupId: string;
  groupName: string;
  groupPrice: number;
  paidAmount: number;
  remainingDebt: number;
  isPartial: boolean;
}

function buildReminderHtml(params: {
  recipientName: string;
  isParent: boolean;
  studentName: string;
  groupName: string;
  monthLabel: string;
  groupPrice: number;
  paidAmount: number;
  remainingDebt: number;
  customNote?: string;
}): string {
  const safeRecipient = escapeTelegramHtml(params.recipientName);
  const safeStudent = escapeTelegramHtml(params.studentName);
  const safeGroup = escapeTelegramHtml(params.groupName);
  const safeMonth = escapeTelegramHtml(params.monthLabel);
  const safeNote = params.customNote ? escapeTelegramHtml(params.customNote.trim()) : '';

  const greeting = params.isParent
    ? `Assalomu alaykum, hurmatli <b>${safeRecipient}</b>!`
    : `Assalomu alaykum, <b>${safeStudent}</b>!`;

  const subjectLine = params.isParent
    ? `Farzandingiz <b>${safeStudent}</b>ning <b>${safeGroup}</b> guruhi bo'yicha <b>${safeMonth}</b> oyi to'lovi haqida eslatma:`
    : `<b>${safeGroup}</b> guruhi bo'yicha <b>${safeMonth}</b> oyi to'lovi haqida eslatma:`;

  const lines = [
    `💳 <b>TO'LOV ESLATMASI</b>`,
    ``,
    greeting,
    subjectLine,
    ``,
    `📌 Oylik to'lov: <b>${params.groupPrice.toLocaleString('uz-UZ')} so'm</b>`,
  ];

  if (params.paidAmount > 0) {
    lines.push(`✅ To'langan: <b>${params.paidAmount.toLocaleString('uz-UZ')} so'm</b>`);
  }
  lines.push(`⚠️ Qoldiq qarz: <b>${params.remainingDebt.toLocaleString('uz-UZ')} so'm</b>`);

  if (safeNote) {
    lines.push(``);
    lines.push(`📝 <i>${safeNote}</i>`);
  }

  lines.push(``);
  lines.push(`To'lovni markaz ma'muriyati orqali amalga oshirishingiz mumkin. Rahmat!`);
  lines.push(`<i>PROMAX Ta'lim Markazi</i>`);

  return lines.join('\n');
}

async function runPaymentReminders(options: {
  monthYear: string;
  groupId?: string;
  studentId?: string;
  customNote?: string;
  dryRun?: boolean;
}) {
  const botClient = await createTelegramBotClient();
  const monthLabel = formatMonthLabel(options.monthYear);

  // 1. Fetch active groups & enrolled students
  let groupsQuery = botClient
    .from('groups')
    .select(`
      id, name, price,
      students:group_students(
        student_id,
        student:profiles!group_students_student_id_fkey(id, full_name, telegram_id)
      )
    `)
    .eq('status', 'active');

  if (options.groupId) {
    groupsQuery = groupsQuery.eq('id', options.groupId);
  }

  const { data: groupsData, error: groupsError } = await groupsQuery;
  if (groupsError) throw new Error(groupsError.message);

  const groups = groupsData || [];
  const groupIds = groups.map((g: any) => g.id);

  if (groupIds.length === 0) {
    return {
      success: true,
      dryRun: !!options.dryRun,
      monthYear: options.monthYear,
      totalDebtors: 0,
      reachableStudents: 0,
      reachableParents: 0,
      totalDebtAmount: 0,
      sentCount: 0,
      failedCount: 0,
      sampleMessage: null,
    };
  }

  // 2. Fetch existing payments for the month
  const { data: paymentsData, error: paymentsError } = await botClient
    .from('payments')
    .select('student_id, group_id, amount, status')
    .eq('month_year', options.monthYear)
    .in('group_id', groupIds);

  if (paymentsError) throw new Error(paymentsError.message);

  const paymentMap = new Map<string, any>();
  (paymentsData || []).forEach((p: any) => {
    paymentMap.set(`${p.student_id}_${p.group_id}`, p);
  });

  // 3. Collect all debtors (unpaid or partial with remainingDebt > 0)
  const debtors: DebtorEntry[] = [];
  for (const g of groups as any[]) {
    const price = Number(g.price) || 0;
    if (price <= 0) continue;

    for (const gs of g.students || []) {
      const st = Array.isArray(gs.student) ? gs.student[0] : gs.student;
      if (!st) continue;
      if (options.studentId && st.id !== options.studentId) continue;

      const pay = paymentMap.get(`${st.id}_${g.id}`);
      if (pay?.status === 'completed') continue;

      const paidAmount = Number(pay?.amount) || 0;
      const remainingDebt = Math.max(0, price - paidAmount);
      if (remainingDebt <= 0) continue;

      debtors.push({
        studentId: st.id,
        studentName: st.full_name || "O'quvchi",
        studentTelegramId: st.telegram_id ? Number(st.telegram_id) : null,
        groupId: g.id,
        groupName: g.name || 'Guruh',
        groupPrice: price,
        paidAmount,
        remainingDebt,
        isPartial: paidAmount > 0,
      });
    }
  }

  const totalDebtAmount = debtors.reduce((sum, d) => sum + d.remainingDebt, 0);

  if (debtors.length === 0) {
    return {
      success: true,
      dryRun: !!options.dryRun,
      monthYear: options.monthYear,
      totalDebtors: 0,
      reachableStudents: 0,
      reachableParents: 0,
      totalDebtAmount: 0,
      sentCount: 0,
      failedCount: 0,
      sampleMessage: null,
    };
  }

  // 4. Fetch linked parents for all debtor students in 1 query
  const debtorStudentIds = Array.from(new Set(debtors.map((d) => d.studentId)));
  const { data: parentLinks } = await botClient
    .from('parent_students')
    .select('student_id, parent_telegram_id, parent_name')
    .in('student_id', debtorStudentIds)
    .not('parent_telegram_id', 'is', null);

  const parentsByStudent = new Map<string, { telegramId: number; name: string }[]>();
  (parentLinks || []).forEach((l: any) => {
    if (!l.parent_telegram_id) return;
    const list = parentsByStudent.get(l.student_id) || [];
    list.push({
      telegramId: Number(l.parent_telegram_id),
      name: l.parent_name || 'Ota-ona',
    });
    parentsByStudent.set(l.student_id, list);
  });

  // Build deduplicated dispatch queue
  const tasks: { chatId: number; html: string; isParent: boolean }[] = [];
  const seenKeys = new Set<string>();
  let reachableStudents = 0;
  let reachableParents = 0;

  for (const d of debtors) {
    if (d.studentTelegramId) {
      const key = `st_${d.studentTelegramId}_${d.groupId}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        reachableStudents++;
        tasks.push({
          chatId: d.studentTelegramId,
          isParent: false,
          html: buildReminderHtml({
            recipientName: d.studentName,
            isParent: false,
            studentName: d.studentName,
            groupName: d.groupName,
            monthLabel,
            groupPrice: d.groupPrice,
            paidAmount: d.paidAmount,
            remainingDebt: d.remainingDebt,
            customNote: options.customNote,
          }),
        });
      }
    }

    const parents = parentsByStudent.get(d.studentId) || [];
    for (const p of parents) {
      const key = `pr_${p.telegramId}_${d.studentId}_${d.groupId}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        reachableParents++;
        tasks.push({
          chatId: p.telegramId,
          isParent: true,
          html: buildReminderHtml({
            recipientName: p.name,
            isParent: true,
            studentName: d.studentName,
            groupName: d.groupName,
            monthLabel,
            groupPrice: d.groupPrice,
            paidAmount: d.paidAmount,
            remainingDebt: d.remainingDebt,
            customNote: options.customNote,
          }),
        });
      }
    }
  }

  const sampleMessage =
    tasks[0]?.html ||
    buildReminderHtml({
      recipientName: debtors[0].studentName,
      isParent: false,
      studentName: debtors[0].studentName,
      groupName: debtors[0].groupName,
      monthLabel,
      groupPrice: debtors[0].groupPrice,
      paidAmount: debtors[0].paidAmount,
      remainingDebt: debtors[0].remainingDebt,
      customNote: options.customNote,
    });

  if (options.dryRun) {
    return {
      success: true,
      dryRun: true,
      monthYear: options.monthYear,
      totalDebtors: debtors.length,
      reachableStudents,
      reachableParents,
      totalDebtAmount,
      sentCount: 0,
      failedCount: 0,
      sampleMessage,
    };
  }

  // 5. Send Telegram messages in controlled batches of 5
  let sentCount = 0;
  let failedCount = 0;
  const BATCH_SIZE = 5;

  for (let i = 0; i < tasks.length; i += BATCH_SIZE) {
    const chunk = tasks.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      chunk.map((t) => sendMessage(t.chatId, t.html, { parse_mode: 'HTML' }))
    );
    for (const r of results) {
      if (r.status === 'fulfilled' && r.value) sentCount++;
      else failedCount++;
    }
    if (i + BATCH_SIZE < tasks.length) {
      await new Promise((res) => setTimeout(res, 150));
    }
  }

  // 6. Also insert in-app notifications for debtor students (best-effort)
  try {
    const notifRows = debtors.map((d) => ({
      user_id: d.studentId,
      title: `To'lov eslatmasi (${monthLabel})`,
      message: `${d.groupName} guruhi bo'yicha ${d.remainingDebt.toLocaleString('uz-UZ')} so'm qoldiq to'lov mavjud.${options.customNote ? ` ${options.customNote.trim()}` : ''}`,
      type: 'warning',
      is_read: false,
    }));
    if (notifRows.length > 0) {
      await botClient.from('notifications').insert(notifRows);
    }
  } catch (nErr) {
    console.warn('[payment-reminders] In-app notification insert skipped:', nErr);
  }

  return {
    success: true,
    dryRun: false,
    monthYear: options.monthYear,
    totalDebtors: debtors.length,
    reachableStudents,
    reachableParents,
    totalDebtAmount,
    sentCount,
    failedCount,
    sampleMessage: null,
  };
}

export async function POST(request: NextRequest) {
  if (!(await authorizeRequest(request))) {
    return NextResponse.json({ error: 'Ruxsat berilmagan' }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const monthYear =
      typeof body.monthYear === 'string' && /^\d{4}-\d{2}$/.test(body.monthYear)
        ? body.monthYear
        : getTashkentMonthKey();

    const result = await runPaymentReminders({
      monthYear,
      groupId: body.groupId || undefined,
      studentId: body.studentId || undefined,
      customNote: typeof body.customNote === 'string' ? body.customNote.slice(0, 300) : undefined,
      dryRun: Boolean(body.dryRun),
    });

    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[payment-reminders] POST error:', err);
    return NextResponse.json(
      { error: err?.message || "Eslatma yuborishda xatolik yuz berdi" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  if (!(await authorizeRequest(request))) {
    return NextResponse.json({ error: 'Ruxsat berilmagan' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const monthYear = searchParams.get('monthYear') || getTashkentMonthKey();
    const dryRun = searchParams.get('dryRun') === 'true';

    const result = await runPaymentReminders({ monthYear, dryRun });
    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[payment-reminders] GET error:', err);
    return NextResponse.json(
      { error: err?.message || "Eslatma yuborishda xatolik yuz berdi" },
      { status: 500 }
    );
  }
}
