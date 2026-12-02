"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  ArrowRight,
  Plus,
  Trash2,
  CheckCircle2,
  BookOpen,
  HelpCircle,
  X,
  Lock,
  Image as ImageIcon,
  UploadCloud,
  Loader2,
  Calculator
} from "lucide-react";
import { getTestById, updateTest, uploadQuestionImage, type Subject, type TestType, type Question } from "@/lib/tests";
import MathRenderer from "@/components/MathRenderer";
import { InlineMathPanel } from "@/components/MathToolbar";
import BulkQuestionImportModal from "@/components/admin/BulkQuestionImportModal";
import { useLanguage } from "@/context/LanguageContext";
import { createClient } from "@/utils/supabase/client";

interface PageProps {
  params: Promise<{ id: string }>;
}

type Step = "basic" | "questions" | "preview";

interface UIQuestion extends Omit<Question, "test_id"> {
  id: string;
  isNew?: boolean;
}

const SUBJECT_OPTIONS: { value: Subject; label: string }[] = [
  { value: "math", label: "Matematika" },
  { value: "english", label: "Ingliz tili" },
  { value: "physics", label: "Fizika" },
  { value: "chemistry", label: "Kimyo" },
  { value: "biology", label: "Biologiya" },
  { value: "general", label: "Umumiy" }
];

const TEST_TYPES: { value: TestType; label: string }[] = [
  { value: "subject", label: "Fan Testi" },
  { value: "practice", label: "Mashq" },
  { value: "progress", label: "Baholash" },
  { value: "mock", label: "Namunaviy Imtihon" }
];

export default function EditTestPage({ params }: PageProps) {
  const { id: testId } = use(params);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useLanguage();
  const [currentStep, setCurrentStep] = useState<Step>("basic");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // ── STEP 1: BASIC INFO ──
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [subject, setSubject] = useState<Subject>("math");
  const [testType, setTestType] = useState<TestType>("subject");
  const [difficultyLevel, setDifficultyLevel] = useState<"easy" | "medium" | "hard">("medium");
  const [durationMinutes, setDurationMinutes] = useState<number | null>(60);
  const [passingScore, setPassingScore] = useState<string>("60");
  const [isPublished, setIsPublished] = useState(false);

  // ── STEP 2: QUESTIONS BUILDER ──
  const [questions, setQuestions] = useState<UIQuestion[]>([]);
  const [editingQuestion, setEditingQuestion] = useState<UIQuestion | null>(null);
  const [activeMathField, setActiveMathField] = useState<'question' | 'A' | 'B' | 'C' | 'D' | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  useEffect(() => {
    loadData();
  }, [testId]);

  const loadData = async () => {
    setLoading(true);
    const supabase = createClient();

    try {
      const { data: testData, error: testError } = await supabase
        .from("tests")
        .select("*")
        .eq("id", testId)
        .single();

      if (testError || !testData) {
        toast.error("Test topilmadi");
        router.push("/admin/tests");
        return;
      }

      setTitle(testData.title || "");
      setDescription(testData.description || "");
      setSubject(testData.subject || "math");
      setTestType(testData.test_type || "subject");
      setDifficultyLevel(testData.difficulty_level || "medium");
      setDurationMinutes(testData.duration_minutes ?? null);
      setPassingScore(String(testData.passing_score ?? 60));
      setIsPublished(testData.is_published || false);

      const { data: qs } = await supabase
        .from("questions")
        .select("*")
        .eq("test_id", testId)
        .order("order_index", { ascending: true });

      if (qs) {
        setQuestions(qs.map((q) => ({ ...q })));
      }
    } catch (err) {
      toast.error("Ma'lumot yuklashda xatolik");
    } finally {
      setLoading(false);
    }
  };

  const canGoToQuestions = () => {
    return title.trim().length > 0;
  };

  const canGoToPreview = () => {
    return canGoToQuestions() && questions.length > 0;
  };

  const handleStepClick = (targetStep: Step) => {
    if (targetStep === "basic") {
      setCurrentStep("basic");
      return;
    }
    if (targetStep === "questions") {
      if (!canGoToQuestions()) {
        toast.error("Avval 1-bosqichda test nomini kiriting!");
        return;
      }
      setCurrentStep("questions");
      return;
    }
    if (targetStep === "preview") {
      if (!canGoToQuestions()) {
        toast.error("Avval 1-bosqichda test nomini kiriting!");
        return;
      }
      if (questions.length === 0) {
        toast.error("Avval 2-bosqichda kamida 1 ta savol qo'shing!");
        return;
      }
      setCurrentStep("preview");
      return;
    }
  };

  const addQuestion = () => {
    const newQuestion: UIQuestion = {
      id: crypto.randomUUID(),
      isNew: true,
      question_text: "",
      question_type: "multiple_choice",
      options: { A: "", B: "", C: "", D: "" },
      correct_answer: "A",
      explanation: "",
      points: 1,
      order_index: questions.length,
      image_url: null
    };
    setEditingQuestion(newQuestion);
  };

  const saveQuestion = () => {
    if (!editingQuestion) return;
    if (!editingQuestion.question_text.trim()) return toast.error("Savol matnini kiriting!");
    if (!editingQuestion.points || editingQuestion.points < 1) {
      return toast.error("Savol bali kamida 1 bo'lishi kerak!");
    }
    const normalizedQuestion = {
      ...editingQuestion,
      points: Math.max(1, Math.round(Number(editingQuestion.points) || 1))
    };

    if (questions.find((q) => q.id === normalizedQuestion.id)) {
      setQuestions(questions.map((q) => (q.id === normalizedQuestion.id ? normalizedQuestion : q)));
    } else {
      setQuestions([...questions, normalizedQuestion]);
    }
    setEditingQuestion(null);
  };

  const deleteQuestion = (id: string) => {
    setQuestions(questions.filter((q) => q.id !== id));
  };

  const totalPoints = questions.reduce((sum, q) => sum + Math.max(1, Math.round(Number(q.points) || 1)), 0);
  const parsedPassingScore = passingScore.trim() === ""
    ? 60
    : Math.min(100, Math.max(0, Math.round(Number(passingScore) || 0)));

  const handleSaveTest = async (publish: boolean = false) => {
    if (!title.trim()) {
      toast.error("Test nomini kiriting!");
      setCurrentStep("basic");
      return;
    }
    if (questions.length === 0) {
      toast.error("Kamida bitta savol qo'shing!");
      setCurrentStep("questions");
      return;
    }

    setSaving(true);
    try {
      const ok = await updateTest(testId, {
        title: title.trim(),
        description: description.trim() || null,
        subject,
        test_type: testType,
        difficulty_level: difficultyLevel,
        duration_minutes: durationMinutes,
        passing_score: parsedPassingScore,
        is_published: publish,
        questions: questions.map((q, index) => ({
          ...(q.isNew ? {} : { id: q.id }),
          question_text: q.question_text,
          question_type: q.question_type,
          options: q.options || null,
          correct_answer: q.correct_answer,
          explanation: q.explanation || null,
          points: Math.max(1, Math.round(Number(q.points) || 1)),
          order_index: index + 1,
          image_url: q.image_url || null
        })) as any
      });

      if (!ok) {
        toast.error("Testni yangilashda xatolik yuz berdi");
        return;
      }

      queryClient.invalidateQueries({ queryKey: ["tests"] });
      queryClient.invalidateQueries({ queryKey: ["testDetail", testId] });
      queryClient.invalidateQueries({ queryKey: ["publishedTestsAll"] });
      toast.success("Test muvaffaqiyatli yangilandi!");
      router.push(`/admin/tests/${testId}`);
    } catch (error) {
      console.error("Error updating test:", error);
      toast.error("Xatolik yuz berdi");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32 text-slate-500">
        <div className="animate-spin w-8 h-8 border-2 border-brand-blue border-t-transparent rounded-full mr-3" />
        Yuklanmoqda...
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1400px] mx-auto space-y-4 pb-4">
      {/* ── Page Header (Sticky) ── */}
      <div className="sticky top-0 z-20 -mt-4 sm:-mt-6 lg:-mt-8 pt-4 sm:pt-6 lg:pt-8 pb-3 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200/60 dark:border-slate-800/60 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href={`/admin/tests/${testId}`}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
            title="Orqaga"
          >
            <ArrowLeft size={20} />
          </Link>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-slate-100 tracking-tight font-sans-pro">
              Testni Tahrirlash
            </h1>
            <p className="text-xs sm:text-sm font-medium text-slate-400 dark:text-slate-500 mt-0.5">
              Test parametrlari va savollarini tahrirlang
            </p>
          </div>
        </div>

        {/* ── Sequential Step Navigation Bar ── */}
        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800/60 p-1.5 rounded-2xl self-start md:self-auto">
          {/* Step 1 */}
          <button
            onClick={() => handleStepClick("basic")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              currentStep === "basic"
                ? "bg-white dark:bg-slate-900 text-brand-blue shadow-sm"
                : canGoToQuestions()
                ? "text-emerald-600 dark:text-emerald-400 hover:text-slate-800"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {canGoToQuestions() ? <CheckCircle2 size={14} className="text-emerald-500" /> : null}
            <span>1. Asosiy</span>
          </button>

          {/* Step 2 */}
          <button
            onClick={() => handleStepClick("questions")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              currentStep === "questions"
                ? "bg-white dark:bg-slate-900 text-brand-blue shadow-sm"
                : canGoToPreview()
                ? "text-emerald-600 dark:text-emerald-400 hover:text-slate-800"
                : !canGoToQuestions()
                ? "text-slate-400 opacity-60 cursor-not-allowed"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {!canGoToQuestions() ? (
              <Lock size={12} className="text-slate-400" />
            ) : questions.length > 0 ? (
              <CheckCircle2 size={14} className="text-emerald-500" />
            ) : null}
            <span>2. Savollar ({questions.length})</span>
          </button>

          {/* Step 3 */}
          <button
            onClick={() => handleStepClick("preview")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              currentStep === "preview"
                ? "bg-white dark:bg-slate-900 text-brand-blue shadow-sm"
                : !canGoToPreview()
                ? "text-slate-400 opacity-60 cursor-not-allowed"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {!canGoToPreview() ? <Lock size={12} className="text-slate-400" /> : null}
            <span>3. Ko'rish & Saqlash</span>
          </button>
        </div>
      </div>

      {/* ── Main Form Container ── */}
      <div className="max-w-4xl mx-auto">
        {/* STEP 1: Basic Info */}
        {currentStep === "basic" && (
          <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2.5">
                <BookOpen size={22} className="text-brand-blue" />
                <div>
                  <h2 className="text-lg font-extrabold text-slate-800 dark:text-slate-100">
                    1-Bosqich: Asosiy Ma'lumotlar
                  </h2>
                  <p className="text-xs text-slate-400 font-medium mt-0.5">
                    Test nomi va parametrlarini tahrirlang
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600">
                1 / 3 Bosqich
              </span>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Test Nomi *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Masalan: Matematika 1-Chorak Yakuniy Testi"
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-blue/30 outline-none text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Tavsif / Yo'riqnoma
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Test haqida qisqacha ma'lumot yoki yo'riqnoma..."
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-blue/30 outline-none text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 resize-none h-24"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Fan *
                  </label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value as Subject)}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-blue/30 outline-none text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100"
                  >
                    {SUBJECT_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Test Turi *
                  </label>
                  <select
                    value={testType}
                    onChange={(e) => setTestType(e.target.value as TestType)}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-blue/30 outline-none text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100"
                  >
                    {TEST_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Qiyinlik Darajasi
                  </label>
                  <select
                    value={difficultyLevel}
                    onChange={(e) => setDifficultyLevel(e.target.value as any)}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-blue/30 outline-none text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100"
                  >
                    <option value="easy">Oson</option>
                    <option value="medium">O'rta</option>
                    <option value="hard">Qiyin</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Vaqt Chegarasi (daqiqa)
                  </label>
                  <input
                    type="number"
                    value={durationMinutes || ""}
                    onChange={(e) =>
                      setDurationMinutes(e.target.value ? parseInt(e.target.value) : null)
                    }
                    placeholder="Masalan: 60"
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-blue/30 outline-none text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    O'tish Bali (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={passingScore}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "") {
                        setPassingScore("");
                      } else {
                        const n = parseInt(val, 10);
                        if (!Number.isNaN(n)) setPassingScore(String(Math.min(100, Math.max(0, n))));
                      }
                    }}
                    placeholder="Masalan: 70"
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-blue/30 outline-none text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800/50 flex items-center justify-between">
              <span className="text-xs text-slate-400 font-medium">
                Davom etish uchun test nomini to'ldiring
              </span>
              <button
                onClick={() => {
                  if (!canGoToQuestions()) return toast.error("Test nomini kiriting!");
                  setCurrentStep("questions");
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand-blue text-white rounded-xl text-xs sm:text-sm font-bold hover:bg-blue-600 transition-colors shadow-md shadow-brand-blue/10"
              >
                <span>2-Bosqich: Savollar</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Questions Editor */}
        {currentStep === "questions" && (
          <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 rounded-3xl p-5 sm:p-7 flex flex-col h-[calc(100vh-280px)] md:h-[calc(100vh-240px)] min-h-[460px] overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 shrink-0">
              <div className="flex items-center gap-2.5">
                <HelpCircle size={22} className="text-brand-blue" />
                <div>
                  <h2 className="text-lg font-extrabold text-slate-800 dark:text-slate-100">
                    2-Bosqich: Savollar Ro'yxati ({questions.length} ta • Jami {totalPoints} ball)
                  </h2>
                  <p className="text-xs text-slate-400 font-medium mt-0.5">
                    Test savollari va javob variantlarini tahrirlang
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-emerald-500/10 hover:bg-emerald-500 text-emerald-600 dark:text-emerald-400 hover:text-white border border-emerald-500/20 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <UploadCloud size={16} />
                  <span>Ommaviy yuklash</span>
                </button>
                <button
                  onClick={addQuestion}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-brand-blue text-white rounded-xl text-xs sm:text-sm font-bold hover:bg-blue-600 transition-colors shadow-sm cursor-pointer"
                >
                  <Plus size={16} />
                  <span>Yangi Savol Qo'shish</span>
                </button>
              </div>
            </div>

            {/* Questions List */}
            {questions.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-12 text-center text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 space-y-2 my-auto">
                <HelpCircle size={32} className="mx-auto mb-1 opacity-40 text-slate-400" />
                <p className="text-sm font-semibold">Hali savollar qo'shilmadi</p>
                <button
                  onClick={addQuestion}
                  className="mt-2 px-4 py-2 text-xs font-bold text-brand-blue hover:underline cursor-pointer"
                >
                  + Birinchi savolni qo'shish
                </button>
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto pr-1.5 space-y-3 custom-scrollbar overscroll-contain py-2">
                {questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="bg-slate-50/50 dark:bg-slate-800/30 border border-slate-100 dark:border-slate-800 p-4 rounded-2xl flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                        <span className="mr-1.5">{idx + 1}.</span>
                        <MathRenderer content={q.question_text || "Savol matni kiritilmagan"} />
                      </div>
                      {q.image_url && (
                        <div className="mt-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={q.image_url}
                            alt="Savol rasmi"
                            className="h-16 w-auto rounded-lg border border-slate-200 dark:border-slate-700 object-contain"
                          />
                        </div>
                      )}
                      <div className="flex items-center gap-3 mt-1.5 text-xs font-bold">
                        <span className="text-emerald-600 dark:text-emerald-400">
                          To'g'ri javob: {q.correct_answer || "Belgilanmagan"}
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-500">{q.points} ball</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => setEditingQuestion(q)}
                        className="px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        Tahrirlash
                      </button>
                      <button
                        onClick={() => deleteQuestion(q.id)}
                        className="p-1.5 text-slate-400 hover:text-red-500 transition-colors cursor-pointer"
                        title="O'chirish"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800/50 shrink-0 mt-auto">
              <button
                onClick={() => setCurrentStep("basic")}
                className="px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
              >
                ← 1-Bosqichga Qaytish
              </button>
              <button
                onClick={() => {
                  if (!canGoToPreview()) return toast.error("Kamida 1 ta savol qo'shing!");
                  setCurrentStep("preview");
                }}
                disabled={questions.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand-blue text-white rounded-xl text-xs sm:text-sm font-bold hover:bg-blue-600 transition-colors disabled:opacity-50 shadow-md shadow-brand-blue/10 cursor-pointer"
              >
                <span>3-Bosqich: Tasdiqlash</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Preview & Save */}
        {currentStep === "preview" && (
          <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 size={22} className="text-emerald-500" />
                <div>
                  <h2 className="text-lg font-extrabold text-slate-800 dark:text-slate-100">
                    3-Bosqich: Testni Yakunlash & Saqlash
                  </h2>
                  <p className="text-xs text-slate-400 font-medium mt-0.5">
                    Ma'lumotlarni ko'rib chiqing va saqlang
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600">
                Tayyor
              </span>
            </div>

            <div className="p-5 rounded-2xl bg-slate-50/50 dark:bg-slate-800/30 border border-slate-100 dark:border-slate-800 space-y-3">
              <p className="text-base font-extrabold text-slate-800 dark:text-slate-100">
                {title || "Sarlavhasiz Test"}
              </p>
              <p className="text-xs text-slate-500 font-medium">{description || "Tavsif berilmagan"}</p>
              <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-slate-500 pt-2 border-t border-slate-200/50 dark:border-slate-700/50">
                <span>Fan: {SUBJECT_OPTIONS.find((s) => s.value === subject)?.label || subject}</span>
                <span>Savollar: {questions.length} ta</span>
                <span>Jami ball: {totalPoints} ball</span>
                <span>Vaqt: {durationMinutes ? `${durationMinutes} daqiqa` : "Cheksiz"}</span>
                <span>O'tish bali: {parsedPassingScore}%</span>
                <span>Holat: {isPublished ? "Nashr qilingan" : "Qoralama"}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800/50">
              <button
                onClick={() => setCurrentStep("questions")}
                className="px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                ← 2-Bosqichga Qaytish
              </button>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => handleSaveTest(false)}
                  disabled={saving}
                  className="px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-xl disabled:opacity-50"
                >
                  Qoralama Sifatida Saqlash
                </button>
                <button
                  onClick={() => handleSaveTest(true)}
                  disabled={saving}
                  className="px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-emerald-500 hover:bg-emerald-600 rounded-xl disabled:opacity-50 shadow-md shadow-emerald-500/10"
                >
                  {saving ? "Saqlanmoqda..." : "Nashr Qilish & Saqlash"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Question Editor Modal - Root level with z-[100] so it overlays sticky headers & backdrop-blur cards */}
      {editingQuestion && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200/80 dark:border-slate-800 p-6 space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-base text-slate-800 dark:text-slate-100">
                Savolni Tahrirlash
              </h3>
              <button
                onClick={() => setEditingQuestion(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3.5 max-h-[70vh] overflow-y-auto custom-scrollbar pr-1">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                    Savol Matni *
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveMathField(activeMathField === "question" ? null : "question")
                    }
                    className={`px-2.5 py-1 rounded-lg font-black text-[11px] transition-all flex items-center gap-1 border cursor-pointer ${
                      activeMathField === "question"
                        ? "bg-brand-blue text-white border-brand-blue shadow-sm"
                        : "bg-brand-blue/10 hover:bg-brand-blue hover:text-white text-brand-blue dark:text-blue-300 border-brand-blue/20"
                    }`}
                  >
                    <Calculator size={13} />
                    <span>Formula ∑</span>
                  </button>
                </div>
                <textarea
                  value={editingQuestion.question_text}
                  onChange={(e) =>
                    setEditingQuestion({
                      ...editingQuestion,
                      question_text: e.target.value
                    })
                  }
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-medium outline-none resize-none h-24"
                  placeholder="Savol matnini kiriting (masalan: $x^2 + y^2 = z^2$)..."
                />

                {/* Inline Expandable Formula Panel */}
                <InlineMathPanel
                  isOpen={activeMathField === "question"}
                  onClose={() => setActiveMathField(null)}
                  title="Savol uchun formulalar"
                  onInsert={(formulaText) => {
                    const current = editingQuestion.question_text || "";
                    setEditingQuestion({
                      ...editingQuestion,
                      question_text: current ? `${current} ${formulaText}` : formulaText
                    });
                  }}
                />

                {editingQuestion.question_text && (
                  <div className="mt-2 p-3 bg-brand-blue/5 dark:bg-brand-blue/10 border border-brand-blue/20 rounded-xl space-y-1">
                    <span className="text-[10px] uppercase font-bold text-brand-blue tracking-wider block">
                      Savol Matni Ko'rinishi (Formula Live Preview):
                    </span>
                    <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                      <MathRenderer content={editingQuestion.question_text} />
                    </div>
                  </div>
                )}
              </div>

              {/* Image Upload Section */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <ImageIcon size={14} className="text-brand-blue" />
                    Savol Rasmi (Ixtiyoriy)
                  </label>
                  {editingQuestion.image_url && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditingQuestion({ ...editingQuestion, image_url: null })
                      }
                      className="text-[11px] font-bold text-red-500 hover:underline cursor-pointer"
                    >
                      Rasmni o'chirish
                    </button>
                  )}
                </div>

                {editingQuestion.image_url ? (
                  <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2 group max-h-48 flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={editingQuestion.image_url}
                      alt="Savol rasmi"
                      className="max-h-44 w-auto rounded-xl object-contain shadow-sm"
                    />
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center p-3.5 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl bg-slate-50/50 dark:bg-slate-800/30 hover:bg-slate-100/50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors text-center">
                    {uploadingImg ? (
                      <div className="flex items-center gap-2 text-xs font-bold text-brand-blue py-1.5">
                        <Loader2 size={16} className="animate-spin" />
                        <span>Rasm yuklanmoqda...</span>
                      </div>
                    ) : (
                      <>
                        <UploadCloud size={22} className="text-brand-blue mb-1" />
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          Savol uchun rasm yuklang
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium mt-0.5">
                          PNG, JPG, WEBP (Maks: 5MB)
                        </span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingImg}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingImg(true);
                        const url = await uploadQuestionImage(file);
                        setUploadingImg(false);
                        if (url) {
                          setEditingQuestion({ ...editingQuestion, image_url: url });
                          toast.success("Rasm yuklandi!");
                        } else {
                          toast.error("Rasm yuklashda xatolik yuz berdi");
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {/* Options A, B, C, D */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                  Javob Variantlari
                </label>
                {["A", "B", "C", "D"].map((optKey) => {
                  const optVal = editingQuestion.options?.[optKey] || "";
                  return (
                    <div key={optKey} className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-400 w-5 text-center">
                          {optKey}:
                        </span>
                        <input
                          type="text"
                          value={optVal}
                          onChange={(e) =>
                            setEditingQuestion({
                              ...editingQuestion,
                              options: {
                                ...editingQuestion.options,
                                [optKey]: e.target.value
                              }
                            })
                          }
                          className="flex-1 px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-medium outline-none"
                          placeholder={`Variant ${optKey}`}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setActiveMathField(
                              activeMathField === optKey ? null : (optKey as any)
                            )
                          }
                          className={`px-2.5 py-1.5 rounded-lg font-black text-[11px] transition-all flex items-center gap-1 border cursor-pointer shrink-0 ${
                            activeMathField === optKey
                              ? "bg-brand-blue text-white border-brand-blue shadow-sm"
                              : "bg-brand-blue/10 hover:bg-brand-blue hover:text-white text-brand-blue dark:text-blue-300 border-brand-blue/20"
                          }`}
                        >
                          <Calculator size={13} />
                          <span>∑</span>
                        </button>
                        <label className="flex items-center gap-1 cursor-pointer shrink-0">
                          <input
                            type="radio"
                            name="correct_opt"
                            checked={editingQuestion.correct_answer === optKey}
                            onChange={() =>
                              setEditingQuestion({
                                ...editingQuestion,
                                correct_answer: optKey
                              })
                            }
                            className="w-4 h-4 text-emerald-500 focus:ring-emerald-500"
                          />
                          <span className="text-[11px] font-bold text-slate-500">To'g'ri</span>
                        </label>
                      </div>

                      {/* Inline Expandable Formula Panel for Options */}
                      <InlineMathPanel
                        isOpen={activeMathField === optKey}
                        onClose={() => setActiveMathField(null)}
                        title={`Variant ${optKey} uchun formulalar`}
                        onInsert={(formulaText) => {
                          const prevVal = editingQuestion.options?.[optKey] || "";
                          setEditingQuestion({
                            ...editingQuestion,
                            options: {
                              ...editingQuestion.options,
                              [optKey]: prevVal ? `${prevVal} ${formulaText}` : formulaText
                            }
                          });
                        }}
                      />

                      {/* Live Option Formula Preview */}
                      {optVal &&
                        (optVal.includes("$") ||
                          optVal.includes("\\") ||
                          optVal.includes("^") ||
                          optVal.includes("_")) && (
                          <div className="ml-7 text-xs font-semibold text-slate-500 flex items-center gap-2 bg-slate-50 dark:bg-slate-800/40 px-3 py-1 rounded-lg border border-slate-200/50 dark:border-slate-700/50">
                            <span className="text-[10px] text-brand-blue uppercase font-bold">
                              Ko'rinishi:
                            </span>
                            <MathRenderer content={optVal} inline />
                          </div>
                        )}
                    </div>
                  );
                })}
              </div>

              {/* Points & Explanation */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                    Savol Bali
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={editingQuestion.points || ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditingQuestion({
                        ...editingQuestion,
                        points: val === "" ? 0 : Math.max(0, Math.floor(Number(val) || 0))
                      });
                    }}
                    placeholder="1"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium outline-none"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                    Tushuntirish / Izoh (Ixtiyoriy)
                  </label>
                  <input
                    type="text"
                    value={editingQuestion.explanation || ""}
                    onChange={(e) =>
                      setEditingQuestion({
                        ...editingQuestion,
                        explanation: e.target.value
                      })
                    }
                    placeholder="Nima uchun bu javob to'g'ri?"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => setEditingQuestion(null)}
                className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
              >
                Bekor qilish
              </button>
              <button
                onClick={saveQuestion}
                className="px-4 py-2.5 text-xs font-bold text-white bg-brand-blue hover:bg-blue-600 rounded-xl cursor-pointer"
              >
                Saqlash
              </button>
            </div>
          </div>
        </div>
      )}

      <BulkQuestionImportModal
        isOpen={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        existingCount={questions.length}
        allowDecimalPoints={false}
        defaultPoints={1}
        onImport={(imported, mode) => {
          const baseIdx = mode === "replace" ? 0 : questions.length;
          const mapped: UIQuestion[] = imported.map((q, i) => ({
            id: q.id,
            isNew: true,
            question_text: q.question_text,
            question_type: "multiple_choice",
            options: q.options,
            correct_answer: q.correct_answer,
            explanation: q.explanation,
            points: Math.max(1, Math.round(q.points)),
            order_index: baseIdx + i + 1,
            image_url: null,
          }));
          setQuestions((prev) => (mode === "replace" ? mapped : [...prev, ...mapped]));
          toast.success(`${mapped.length} ta savol muvaffaqiyatli qo'shildi!`);
        }}
      />
    </div>
  );
}
