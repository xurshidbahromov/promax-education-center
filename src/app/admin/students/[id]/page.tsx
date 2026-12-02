"use client";

import { useEffect, useState, use, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/utils/supabase/client";
import { getCurrentAdminActor } from "@/lib/admin-queries";
import {
  ArrowLeft,
  User,
  Phone,
  Calendar,
  Layers,
  Banknote,
  FileText,
  CheckCircle2,
  XCircle,
  Clock,
  TrendingUp,
  UserCheck,
  PhoneCall,
  Coins,
  ShoppingBag,
  CalendarCheck,
  BookOpenCheck,
  Send,
  Award,
  AlertCircle
} from "lucide-react";
import { formatUzPhone } from "@/lib/phone-formatter";
import toast from "react-hot-toast";

interface StudentProfile {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: string;
  coins?: number | null;
  telegram_id?: number | null;
  created_at: string;
  parent_phone?: string | null;
  parent_name?: string | null;
}

interface EnrolledGroup {
  id: string;
  name: string;
  schedule: string | null;
  price: number | null;
  subject_title: string;
  teacher_name: string | null;
}

interface PaymentRecord {
  id: string;
  amount: number;
  month_year: string;
  status: "completed" | "partial" | "pending";
  payment_method: string;
  payment_date: string;
  group_name: string;
}

interface ExamResult {
  id: string;
  exam_title: string;
  total_score: number;
  created_at: string;
}

interface OnlineAttempt {
  id: string;
  test_title: string;
  score: number;
  max_score: number;
  percentage: number;
  completed_at: string;
}

interface AttendanceRecord {
  id: string;
  date: string;
  status: "present" | "absent" | "late";
  homework: "done" | "not_done" | "partially" | "none";
  notes: string | null;
  group_name: string;
}

interface ShopOrderRecord {
  id: string;
  item_name: string;
  coins_spent: number;
  status: string;
  notes: string | null;
  created_at: string;
}

interface PageProps {
  params: Promise<{ id: string }>;
}

type ActiveTab = "overview" | "attendance" | "results" | "payments" | "coins";

export default function StudentDetailPage({ params }: PageProps) {
  const router = useRouter();
  const { id: studentId } = use(params);

  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [groups, setGroups] = useState<EnrolledGroup[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [examResults, setExamResults] = useState<ExamResult[]>([]);
  const [onlineAttempts, setOnlineAttempts] = useState<OnlineAttempt[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [shopOrders, setShopOrders] = useState<ShopOrderRecord[]>([]);
  const [isTeacher, setIsTeacher] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [loading, setLoading] = useState(true);
  const [sendingReminder, setSendingReminder] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      const supabase = createClient();
      try {
        const actor = await getCurrentAdminActor();
        if (!cancelled) setIsTeacher(actor.isTeacher);

        const [
          profileRes,
          groupStudentsRes,
          paymentsRes,
          resultsRes,
          attemptsRes,
          attendanceRes,
          ordersRes,
        ] = await Promise.all([
          supabase.from("profiles").select("*").eq("id", studentId).maybeSingle(),
          supabase
            .from("group_students")
            .select(`
              group:groups(
                id, name, schedule, price,
                subject:subjects(title),
                teacher:profiles!groups_teacher_id_fkey(full_name)
              )
            `)
            .eq("student_id", studentId),
          actor.isTeacher
            ? Promise.resolve({ data: [] as any[] })
            : supabase
                .from("payments")
                .select(`id, amount, month_year, status, payment_method, payment_date, group:groups(name)`)
                .eq("student_id", studentId)
                .order("payment_date", { ascending: false }),
          supabase
            .from("results")
            .select(`id, total_score, created_at, exam:exams(title)`)
            .eq("student_id", studentId)
            .order("created_at", { ascending: false }),
          supabase
            .from("test_attempts")
            .select(`id, score, max_score, percentage, completed_at, test:tests(title)`)
            .eq("student_id", studentId)
            .eq("status", "completed")
            .order("completed_at", { ascending: false })
            .limit(30),
          supabase
            .from("attendance")
            .select(`id, date, status, homework, notes, group:groups(name)`)
            .eq("student_id", studentId)
            .order("date", { ascending: false })
            .limit(40),
          supabase
            .from("shop_orders")
            .select(`id, coins_spent, status, notes, created_at, item:shop_items(name)`)
            .eq("student_id", studentId)
            .order("created_at", { ascending: false })
            .limit(25),
        ]);

        if (cancelled) return;

        if (profileRes.data) setStudent(profileRes.data);

        const mappedGroups: EnrolledGroup[] = (groupStudentsRes.data || [])
          .map((item: any) => {
            const g = Array.isArray(item.group) ? item.group[0] : item.group;
            if (!g) return null;
            return {
              id: g.id,
              name: g.name,
              schedule: g.schedule,
              price: g.price,
              subject_title: g.subject?.title || "Fan kiritilmagan",
              teacher_name: g.teacher?.full_name || "Biriktirilmagan",
            };
          })
          .filter(Boolean) as EnrolledGroup[];
        setGroups(mappedGroups);

        setPayments(
          (paymentsRes.data || []).map((p: any) => ({
            id: p.id,
            amount: Number(p.amount) || 0,
            month_year: p.month_year,
            status: p.status,
            payment_method: p.payment_method,
            payment_date: p.payment_date,
            group_name: p.group?.name || "Guruh",
          }))
        );

        setExamResults(
          (resultsRes.data || []).map((r: any) => ({
            id: r.id,
            total_score: Number(r.total_score) || 0,
            created_at: r.created_at,
            exam_title: r.exam?.title || "DTM Imtihon",
          }))
        );

        setOnlineAttempts(
          (attemptsRes.data || []).map((a: any) => ({
            id: a.id,
            test_title: a.test?.title || "Online Test",
            score: Number(a.score) || 0,
            max_score: Number(a.max_score) || 0,
            percentage: Math.round(Number(a.percentage) || 0),
            completed_at: a.completed_at,
          }))
        );

        setAttendance(
          (attendanceRes.data || []).map((a: any) => ({
            id: a.id,
            date: a.date,
            status: a.status,
            homework: a.homework || "none",
            notes: a.notes || null,
            group_name: a.group?.name || "Guruh",
          }))
        );

        setShopOrders(
          (ordersRes.data || []).map((o: any) => ({
            id: o.id,
            item_name: o.item?.name || "Coin xaridi",
            coins_spent: Number(o.coins_spent) || 0,
            status: o.status || "pending",
            notes: o.notes || null,
            created_at: o.created_at,
          }))
        );
      } catch (e) {
        console.error("Error loading student 360 detail:", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadData();
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  const metrics = useMemo(() => {
    const totalAtt = attendance.length;
    const presentOrLate = attendance.filter((a) => a.status === "present" || a.status === "late").length;
    const attendanceRate = totalAtt > 0 ? Math.round((presentOrLate / totalAtt) * 100) : null;

    const avgTestPct =
      onlineAttempts.length > 0
        ? Math.round(onlineAttempts.reduce((s, a) => s + a.percentage, 0) / onlineAttempts.length)
        : null;

    const bestDtmScore =
      examResults.length > 0 ? Math.max(...examResults.map((r) => r.total_score)) : null;

    const totalPaid = payments.reduce((sum, p) => sum + (p.amount || 0), 0);

    return { attendanceRate, totalAtt, avgTestPct, bestDtmScore, totalPaid };
  }, [attendance, onlineAttempts, examResults, payments]);

  const handleSendStudentReminder = async () => {
    if (!student || sendingReminder) return;
    setSendingReminder(true);
    try {
      const res = await fetch("/api/telegram/payment-reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: student.id, dryRun: false }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Eslatma yuborishda xatolik");
        return;
      }
      if (data.totalDebtors === 0) {
        toast.success("Bu o'quvchining joriy oy uchun qarzdorligi yo'q!");
      } else if (data.sentCount > 0) {
        toast.success(`To'lov eslatmasi Telegram orqali yuborildi (${data.sentCount} ta chat)!`);
      } else {
        toast.success("O'quvchi kabinetiga to'lov eslatmasi yuborildi");
      }
    } catch {
      toast.error("Tarmoq xatosi");
    } finally {
      setSendingReminder(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full max-w-[1250px] mx-auto p-4 space-y-6 animate-pulse">
        <div className="h-10 bg-slate-200/70 dark:bg-slate-800 rounded-2xl w-56" />
        <div className="h-36 bg-slate-200/60 dark:bg-slate-800/70 rounded-3xl w-full" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-slate-200/60 dark:bg-slate-800/70 rounded-3xl" />
          ))}
        </div>
      </div>
    );
  }

  if (!student) {
    return (
      <div className="w-full max-w-[1200px] mx-auto py-16 text-center text-slate-400">
        <User size={36} className="mx-auto mb-2 opacity-40" />
        <p className="text-base font-semibold">O'quvchi ma'lumotlari topilmadi</p>
        <button
          onClick={() => router.push("/admin/students")}
          className="mt-3 px-4 py-2.5 text-xs sm:text-sm font-bold text-brand-blue hover:underline cursor-pointer"
        >
          O'quvchilar ro'yxatiga qaytish
        </button>
      </div>
    );
  }

  const initial = (student.full_name || "?")[0].toUpperCase();
  const formattedJoinedDate = student.created_at
    ? new Date(student.created_at).toLocaleDateString("uz-UZ", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "Ma'lum emas";

  const tabs: { id: ActiveTab; label: string; count?: number; hidden?: boolean }[] = [
    { id: "overview", label: "Umumiy & Guruhlar", count: groups.length },
    { id: "attendance", label: "Davomat", count: attendance.length },
    { id: "results", label: "Test & DTM Natijalar", count: examResults.length + onlineAttempts.length },
    { id: "payments", label: "To'lovlar", count: payments.length, hidden: isTeacher },
    { id: "coins", label: "Do'kon & Coinlar", count: shopOrders.length },
  ];

  return (
    <div className="w-full max-w-[1250px] mx-auto space-y-6 pb-20">
      {/* Header & Back */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push("/admin/students")}
            className="p-2.5 rounded-2xl bg-white/70 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
            title="Orqaga"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-slate-100 tracking-tight font-sans-pro">
              {student.full_name || "Ismsiz O'quvchi"}
            </h1>
            <p className="text-xs sm:text-sm font-medium text-slate-400 dark:text-slate-500 mt-0.5">
              O'quvchi 360° profili — davomat, natijalar, to'lovlar va faollik
            </p>
          </div>
        </div>

        {!isTeacher && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={sendingReminder}
              onClick={handleSendStudentReminder}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500/10 hover:bg-sky-500 text-sky-600 dark:text-sky-400 hover:text-white border border-sky-500/20 text-xs font-extrabold transition-all cursor-pointer disabled:opacity-50"
            >
              <Send size={13} />
              <span>{sendingReminder ? "Yuborilmoqda..." : "To'lov eslatmasi"}</span>
            </button>
            <Link
              href="/admin/payments"
              className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-brand-blue hover:text-white text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-all"
            >
              To'lovlar bo'limi
            </Link>
          </div>
        )}
      </div>

      {/* Profile Identity Banner */}
      <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 p-5 sm:p-6 rounded-3xl flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-brand-blue/10 text-brand-blue flex items-center justify-center font-black text-xl shrink-0">
            {initial}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-800 dark:text-slate-100">
                {student.full_name || "Ismsiz"}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400">
                O'quvchi
              </span>
              {student.telegram_id && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                  <Send size={10} />
                  Telegram ulangan
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-medium text-slate-500 mt-2">
              <span className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                <Phone size={14} className="text-slate-400" />
                {student.phone ? formatUzPhone(student.phone) : "Telefon ko'rsatilmadi"}
              </span>
              {student.parent_phone ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 text-brand-blue border border-blue-200/50 dark:border-blue-900/50 text-xs font-bold">
                  <UserCheck size={14} className="shrink-0" />
                  <span className="text-slate-500 dark:text-slate-400 font-semibold">Ota-onasi:</span>
                  <span className="text-slate-800 dark:text-slate-200 font-extrabold">
                    {student.parent_name || "Ota-ona"} ({formatUzPhone(student.parent_phone)})
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 text-xs font-medium">
                  <PhoneCall size={13} className="shrink-0" />
                  <span>Ota-ona biriktirilmagan</span>
                </span>
              )}
              <span className="flex items-center gap-1.5 text-slate-400">
                <Calendar size={14} />
                {formattedJoinedDate}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 360° KPI Summary Strip */}
      <div className={`grid grid-cols-2 ${isTeacher ? "lg:grid-cols-3" : "lg:grid-cols-4"} gap-4`}>
        <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 p-4 sm:p-5 rounded-3xl flex items-center justify-between">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Davomat darajasi</p>
            <p className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
              {metrics.attendanceRate !== null ? `${metrics.attendanceRate}%` : "—"}
            </p>
            <p className="text-[11px] text-slate-400 font-medium mt-0.5">{metrics.totalAtt} ta dars qaydi</p>
          </div>
          <CalendarCheck size={24} className="text-emerald-500 shrink-0 opacity-90" />
        </div>

        <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 p-4 sm:p-5 rounded-3xl flex items-center justify-between">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Test o'rtachasi</p>
            <p className="text-xl sm:text-2xl font-black text-blue-600 dark:text-blue-400 mt-0.5">
              {metrics.avgTestPct !== null ? `${metrics.avgTestPct}%` : "—"}
            </p>
            <p className="text-[11px] text-slate-400 font-medium mt-0.5">
              {metrics.bestDtmScore !== null ? `DTM top: ${metrics.bestDtmScore} ball` : `${onlineAttempts.length} ta test`}
            </p>
          </div>
          <TrendingUp size={24} className="text-blue-500 shrink-0 opacity-90" />
        </div>

        <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 p-4 sm:p-5 rounded-3xl flex items-center justify-between">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Coin balansi</p>
            <p className="text-xl sm:text-2xl font-black text-amber-500 mt-0.5">
              {Number(student.coins || 0).toLocaleString("uz-UZ")}
            </p>
            <p className="text-[11px] text-slate-400 font-medium mt-0.5">{shopOrders.length} ta buyurtma</p>
          </div>
          <Coins size={24} className="text-amber-500 shrink-0 opacity-90" />
        </div>

        {!isTeacher && (
          <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 p-4 sm:p-5 rounded-3xl flex items-center justify-between">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Jami to'langan</p>
              <p className="text-lg sm:text-xl font-black text-slate-800 dark:text-slate-100 mt-0.5 truncate">
                {metrics.totalPaid.toLocaleString("uz-UZ")} so'm
              </p>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">{payments.length} ta to'lov</p>
            </div>
            <Banknote size={24} className="text-emerald-500 shrink-0 opacity-90" />
          </div>
        )}
      </div>

      {/* Tab Switcher */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs
          .filter((t) => !t.hidden)
          .map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-2xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === tab.id
                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm"
                  : "bg-white/70 dark:bg-slate-900/70 border border-slate-200/60 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                    activeTab === tab.id
                      ? "bg-white/20 dark:bg-slate-900/15"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          ))}
      </div>

      {/* TAB 1: OVERVIEW & GROUPS */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 p-5 sm:p-6 rounded-3xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers size={18} className="text-brand-blue" />
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Qatnashadigan Guruhlari</h3>
              </div>
              <span className="text-xs font-bold text-slate-400">{groups.length} ta</span>
            </div>

            {groups.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400 font-medium">
                Hozircha birorta guruhga biriktirilmagan
              </p>
            ) : (
              <div className="space-y-3">
                {groups.map((g) => (
                  <div
                    key={g.id}
                    className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-sm text-slate-800 dark:text-slate-100">{g.name}</span>
                      <span className="text-xs font-bold text-brand-blue">{g.subject_title}</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 font-medium">
                      <span>O'qituvchi: {g.teacher_name}</span>
                      <span>{g.schedule || "Jadval kiritilmagan"}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 p-5 sm:p-6 rounded-3xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarCheck size={18} className="text-emerald-500" />
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">So'nggi Davomatlar</h3>
              </div>
              {attendance.length > 5 && (
                <button
                  type="button"
                  onClick={() => setActiveTab("attendance")}
                  className="text-xs font-bold text-brand-blue hover:underline cursor-pointer"
                >
                  Barchasi →
                </button>
              )}
            </div>

            {attendance.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400 font-medium">
                Hozircha davomat qaydlari yo'q
              </p>
            ) : (
              <div className="space-y-2.5">
                {attendance.slice(0, 6).map((a) => (
                  <div
                    key={a.id}
                    className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                        {a.group_name} • {a.date}
                      </p>
                      {a.notes && <p className="text-[11px] text-slate-400 mt-0.5">{a.notes}</p>}
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold ${
                        a.status === "present"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : a.status === "late"
                          ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                          : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {a.status === "present" ? "Keldi" : a.status === "late" ? "Kechikdi" : "Kelmadi"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ATTENDANCE HISTORY */}
      {activeTab === "attendance" && (
        <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 p-5 sm:p-6 rounded-3xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <CalendarCheck size={18} className="text-emerald-500" />
              <span>Davomat va Uy Vazifasi Tarixi</span>
            </h3>
            <span className="text-xs font-bold text-slate-400">{attendance.length} ta yozuv</span>
          </div>

          {attendance.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-400 font-medium">Davomat qaydlari topilmadi</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {attendance.map((a) => (
                <div key={a.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100">
                      {a.date} — {a.group_name}
                    </p>
                    {a.notes && <p className="text-xs text-slate-400">{a.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-extrabold ${
                        a.status === "present"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : a.status === "late"
                          ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                          : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {a.status === "present" ? (
                        <CheckCircle2 size={12} />
                      ) : a.status === "late" ? (
                        <Clock size={12} />
                      ) : (
                        <XCircle size={12} />
                      )}
                      {a.status === "present" ? "Keldi" : a.status === "late" ? "Kechikdi" : "Kelmadi"}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <BookOpenCheck size={12} />
                      {a.homework === "done"
                        ? "Vazifa: Bajarilgan"
                        : a.homework === "partially"
                        ? "Vazifa: Qisman"
                        : a.homework === "not_done"
                        ? "Vazifa: Bajarilmagan"
                        : "Vazifa yo'q"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DTM & ONLINE TEST RESULTS */}
      {activeTab === "results" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 p-5 sm:p-6 rounded-3xl space-y-4">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Award size={18} className="text-amber-500" />
              <span>DTM Mock Natijalari ({examResults.length})</span>
            </h3>
            {examResults.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400 font-medium">DTM natijalari hali yo'q</p>
            ) : (
              <div className="space-y-2.5">
                {examResults.map((r) => (
                  <div
                    key={r.id}
                    className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 flex items-center justify-between"
                  >
                    <div>
                      <p className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100">{r.exam_title}</p>
                      <p className="text-[11px] text-slate-400">
                        {new Date(r.created_at).toLocaleDateString("uz-UZ")}
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 font-black text-sm">
                      {r.total_score.toFixed(1)} ball
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 p-5 sm:p-6 rounded-3xl space-y-4">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <FileText size={18} className="text-blue-500" />
              <span>Online Test Urinishlari ({onlineAttempts.length})</span>
            </h3>
            {onlineAttempts.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400 font-medium">Online testlar hali topshirilmagan</p>
            ) : (
              <div className="space-y-2.5">
                {onlineAttempts.map((a) => (
                  <div
                    key={a.id}
                    className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100 truncate">
                        {a.test_title}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {a.score} / {a.max_score} ball •{" "}
                        {a.completed_at ? new Date(a.completed_at).toLocaleDateString("uz-UZ") : ""}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-xl font-black text-xs shrink-0 ${
                        a.percentage >= 70
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : a.percentage >= 50
                          ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                          : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {a.percentage}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: PAYMENTS (Admin/Staff Only) */}
      {activeTab === "payments" && !isTeacher && (
        <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 p-5 sm:p-6 rounded-3xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Banknote size={18} className="text-emerald-500" />
              <span>To'lovlar Tarixi</span>
            </h3>
            <span className="text-xs font-bold text-slate-400">{payments.length} ta yozuv</span>
          </div>

          {payments.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-400 font-medium">To'lov yozuvlari topilmadi</p>
          ) : (
            <div className="space-y-2.5">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                      {p.group_name} • {p.month_year}
                    </p>
                    <p className="text-xs text-slate-400 font-medium">
                      {p.payment_date ? new Date(p.payment_date).toLocaleDateString("uz-UZ") : ""} •{" "}
                      {p.payment_method === "card" ? "Karta" : p.payment_method === "transfer" ? "O'tkazma" : "Naqd"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-black text-slate-800 dark:text-slate-100">
                      {p.amount.toLocaleString("uz-UZ")} so'm
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold ${
                        p.status === "completed"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : p.status === "partial"
                          ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                          : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {p.status === "completed" ? "To'liq" : p.status === "partial" ? "Qisman" : "Kutilmoqda"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: SHOP & COINS */}
      {activeTab === "coins" && (
        <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 p-5 sm:p-6 rounded-3xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <ShoppingBag size={18} className="text-amber-500" />
              <span>Do'kon Buyurtmalari va Coin Harakati</span>
            </h3>
            <span className="text-xs font-extrabold text-amber-500">
              Balans: {Number(student.coins || 0).toLocaleString("uz-UZ")} coin
            </span>
          </div>

          {shopOrders.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-400 font-medium">Do'kon buyurtmalari hali yo'q</p>
          ) : (
            <div className="space-y-2.5">
              {shopOrders.map((o) => (
                <div
                  key={o.id}
                  className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100">{o.item_name}</p>
                    <p className="text-[11px] text-slate-400">
                      {o.notes || (o.created_at ? new Date(o.created_at).toLocaleDateString("uz-UZ") : "")}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {o.coins_spent > 0 && (
                      <span className="text-xs font-black text-amber-500">-{o.coins_spent} coin</span>
                    )}
                    <span
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold ${
                        o.status === "delivered"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : o.status === "cancelled"
                          ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                          : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {o.status === "delivered" ? "Tasdiqlangan" : o.status === "cancelled" ? "Bekor qilingan" : "Kutilmoqda"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
