"use client";

import { useState, useEffect } from "react";
import {
  X,
  FileText,
  FileSpreadsheet,
  UploadCloud,
  Download,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Plus
} from "lucide-react";
import toast from "react-hot-toast";
import MathRenderer from "@/components/MathRenderer";
import {
  parseBulkQuestionsText,
  parseBulkQuestionsExcel,
  downloadBulkQuestionsTemplate,
  SAMPLE_BULK_TEXT,
  type ParsedBulkQuestion
} from "@/lib/bulk-question-parser";

interface BulkQuestionImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (questions: ParsedBulkQuestion[], mode: "append" | "replace") => void;
  existingCount?: number;
  allowDecimalPoints?: boolean;
  defaultPoints?: number;
}

export default function BulkQuestionImportModal({
  isOpen,
  onClose,
  onImport,
  existingCount = 0,
  allowDecimalPoints = false,
  defaultPoints = 1,
}: BulkQuestionImportModalProps) {
  const [activeTab, setActiveTab] = useState<"text" | "excel">("text");
  const [rawText, setRawText] = useState("");
  const [ptsDefault, setPtsDefault] = useState<string>(String(defaultPoints));
  const [parsedQuestions, setParsedQuestions] = useState<ParsedBulkQuestion[]>([]);
  const [importMode, setImportMode] = useState<"append" | "replace">("append");
  const [parsingFile, setParsingFile] = useState(false);

  const numericDefaultPoints = (() => {
    const n = parseFloat(ptsDefault.replace(",", "."));
    if (Number.isNaN(n) || n <= 0) return defaultPoints;
    return allowDecimalPoints ? Math.round(n * 10) / 10 : Math.max(1, Math.round(n));
  })();

  // Auto-parse pasted text live
  useEffect(() => {
    if (activeTab !== "text") return;
    if (!rawText.trim()) {
      setParsedQuestions([]);
      return;
    }
    const timer = setTimeout(() => {
      const result = parseBulkQuestionsText(rawText, numericDefaultPoints, allowDecimalPoints);
      setParsedQuestions(result.questions);
    }, 180);
    return () => clearTimeout(timer);
  }, [rawText, numericDefaultPoints, allowDecimalPoints, activeTab]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setParsingFile(true);
    try {
      if (file.name.toLowerCase().endsWith(".txt")) {
        const text = await file.text();
        setRawText(text);
        setActiveTab("text");
        const res = parseBulkQuestionsText(text, numericDefaultPoints, allowDecimalPoints);
        setParsedQuestions(res.questions);
        if (res.questions.length > 0) {
          toast.success(`${res.questions.length} ta savol o'qildi!`);
        } else {
          toast.error("Fayldan savollar ajratib bo'lmadi");
        }
      } else {
        const res = await parseBulkQuestionsExcel(file, numericDefaultPoints, allowDecimalPoints);
        setParsedQuestions(res.questions);
        if (res.questions.length > 0) {
          toast.success(`${res.questions.length} ta savol Excel fayldan o'qildi!`);
        } else {
          toast.error(res.warnings[0] || "Excel faylda savollar topilmadi");
        }
      }
    } catch (err: any) {
      console.error("Bulk file parse error:", err);
      toast.error("Faylni o'qishda xatolik: " + (err?.message || ""));
    } finally {
      setParsingFile(false);
      e.target.value = "";
    }
  };

  const handleUpdateAnswer = (id: string, answer: "A" | "B" | "C" | "D") => {
    setParsedQuestions((prev) =>
      prev.map((q) =>
        q.id === id
          ? {
              ...q,
              correct_answer: answer,
              answerDetected: true,
              warnings: q.warnings.filter((w) => !w.includes("To'g'ri javob")),
            }
          : q
      )
    );
  };

  const handleRemoveParsed = (id: string) => {
    setParsedQuestions((prev) => prev.filter((q) => q.id !== id));
  };

  const handleConfirmImport = () => {
    if (parsedQuestions.length === 0) {
      toast.error("Avval kamida 1 ta savol kiriting yoki fayl yuklang!");
      return;
    }
    onImport(parsedQuestions, importMode);
    setRawText("");
    setParsedQuestions([]);
    onClose();
  };

  const warningCount = parsedQuestions.filter((q) => q.warnings.length > 0).length;
  const totalParsedPoints = Math.round(
    parsedQuestions.reduce((sum, q) => sum + (Number(q.points) || 1), 0) * 10
  ) / 10;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-5xl border border-slate-200/80 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-brand-blue/10 text-brand-blue flex items-center justify-center shrink-0">
              <Sparkles size={20} />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-800 dark:text-slate-100">
                Tezkor Ommaviy Savol Yuklash
              </h3>
              <p className="text-xs text-slate-400 font-medium">
                Word/Telegram matnidan nusxa ko'chiring yoki Excel (.xlsx) fayl yuklang — 30+ savol soniyalar ichida!
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body (2-column split on desktop) */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {/* LEFT: Input Side */}
          <div className="p-5 flex flex-col gap-4 overflow-y-auto custom-scrollbar">
            {/* Tabs + Default Points */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60">
                <button
                  type="button"
                  onClick={() => setActiveTab("text")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "text"
                      ? "bg-white dark:bg-slate-900 text-brand-blue shadow-sm"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  <FileText size={14} />
                  <span>Matndan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("excel")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "excel"
                      ? "bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  <FileSpreadsheet size={14} />
                  <span>Excel / CSV</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Default ball:
                </label>
                <input
                  type="number"
                  min={allowDecimalPoints ? "0.1" : "1"}
                  step={allowDecimalPoints ? "0.1" : "1"}
                  value={ptsDefault}
                  onChange={(e) => setPtsDefault(e.target.value)}
                  className="w-16 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 outline-none text-center"
                />
              </div>
            </div>

            {activeTab === "text" ? (
              <div className="flex-1 flex flex-col gap-2.5 min-h-[280px]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-400">
                    To'g'ri javobni <code className="text-emerald-600 font-black">*B)</code>, <code className="text-emerald-600 font-black">Javob: B</code> yoki oxirida <code className="text-emerald-600 font-black">Kalit: 1-A, 2-B</code> deb yozing
                  </span>
                  <button
                    type="button"
                    onClick={() => setRawText(SAMPLE_BULK_TEXT)}
                    className="text-[11px] font-extrabold text-brand-blue hover:underline shrink-0 cursor-pointer"
                  >
                    Namuna joylash
                  </button>
                </div>

                <textarea
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder={`1. Savol matni...\nA) Variant 1\n*B) To'g'ri variant\nC) Variant 3\nD) Variant 4\n\n2. Ikkinchi savol...\nA) ...\nB) ...\nC) ...\nD) ...\nJavob: C`}
                  className="flex-1 min-h-[260px] w-full p-4 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs sm:text-sm font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 resize-none"
                />
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-center gap-4 py-4">
                <label className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-3xl bg-slate-50/70 dark:bg-slate-800/40 hover:border-brand-blue/50 hover:bg-blue-50/30 dark:hover:bg-slate-800/70 transition-all cursor-pointer text-center gap-2">
                  <UploadCloud size={32} className="text-brand-blue" />
                  <span className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                    {parsingFile ? "Fayl o'qilmoqda..." : "Excel (.xlsx, .csv) yoki .txt fayl tanlang"}
                  </span>
                  <span className="text-xs text-slate-400 font-medium max-w-xs">
                    Ustunlar: Savol | A | B | C | D | Javob | Ball | Izoh
                  </span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv,.txt"
                    disabled={parsingFile}
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => downloadBulkQuestionsTemplate()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500 text-emerald-600 dark:text-emerald-400 hover:text-white border border-emerald-500/20 text-xs font-extrabold transition-all cursor-pointer"
                >
                  <Download size={15} />
                  <span>Tayyor Excel shablonni yuklab olish (.xlsx)</span>
                </button>
              </div>
            )}
          </div>

          {/* RIGHT: Live Preview Side */}
          <div className="p-5 flex flex-col gap-3 overflow-hidden bg-slate-50/40 dark:bg-slate-950/30">
            <div className="flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                  Oldindan ko'rish ({parsedQuestions.length} ta)
                </span>
                {parsedQuestions.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-brand-blue/10 text-brand-blue text-[11px] font-extrabold">
                    Jami {totalParsedPoints} ball
                  </span>
                )}
              </div>

              {warningCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[11px] font-bold">
                  <AlertTriangle size={12} />
                  {warningCount} ta ogohlantirish
                </span>
              )}
            </div>

            {parsedQuestions.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400">
                <FileText size={32} className="mb-2 opacity-40" />
                <p className="text-xs font-bold">Chap tomonga savollarni joylashtiring</p>
                <p className="text-[11px] mt-1 opacity-75">
                  Formula ($x^2$), variantlar va to'g'ri javoblar avtomatik aniqlanadi
                </p>
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-2.5 custom-scrollbar">
                {parsedQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className={`p-3.5 rounded-2xl border bg-white dark:bg-slate-900 space-y-2 ${
                      q.warnings.length > 0
                        ? "border-amber-400/60 dark:border-amber-600/50"
                        : "border-slate-200/70 dark:border-slate-800"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-snug flex-1 min-w-0">
                        <span className="text-brand-blue mr-1.5">{idx + 1}.</span>
                        <MathRenderer content={q.question_text} inline />
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-extrabold text-slate-600 dark:text-slate-300">
                          {q.points} ball
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveParsed(q.id)}
                          className="p-1 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                          title="Olib tashlash"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    {/* Interactive Answer Pills */}
                    <div className="grid grid-cols-2 gap-1.5">
                      {(["A", "B", "C", "D"] as const).map((key) => {
                        const isCorrect = q.correct_answer === key;
                        const text = q.options[key] || "";
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => handleUpdateAnswer(q.id, key)}
                            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] text-left border transition-all cursor-pointer ${
                              isCorrect
                                ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-bold"
                                : "bg-slate-50 dark:bg-slate-800/50 border-slate-200/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-300 hover:border-slate-300"
                            }`}
                            title="To'g'ri javob sifatida belgilash"
                          >
                            <span
                              className={`w-4 h-4 rounded-md text-[10px] font-black flex items-center justify-center shrink-0 ${
                                isCorrect
                                  ? "bg-emerald-500 text-white"
                                  : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                              }`}
                            >
                              {key}
                            </span>
                            <span className="truncate">
                              {text ? <MathRenderer content={text} inline /> : <em className="opacity-50">Bo'sh</em>}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {q.warnings.length > 0 && (
                      <div className="text-[10px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                        <AlertTriangle size={11} />
                        <span>{q.warnings.join(" • ")}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-white dark:bg-slate-900">
          {existingCount > 0 ? (
            <div className="flex items-center gap-2 text-xs font-bold">
              <button
                type="button"
                onClick={() => setImportMode("append")}
                className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer ${
                  importMode === "append"
                    ? "bg-brand-blue/10 border-brand-blue/30 text-brand-blue"
                    : "border-slate-200 dark:border-slate-700 text-slate-500"
                }`}
              >
                Mavjud {existingCount} taga qo'shish
              </button>
              <button
                type="button"
                onClick={() => setImportMode("replace")}
                className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer ${
                  importMode === "replace"
                    ? "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400"
                    : "border-slate-200 dark:border-slate-700 text-slate-500"
                }`}
              >
                Barchasini almashtirish
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
              <CheckCircle2 size={14} className="text-emerald-500" />
              <span>Variant ustiga bosib to'g'ri javobni darhol o'zgartirish mumkin</span>
            </div>
          )}

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              Bekor qilish
            </button>
            <button
              type="button"
              disabled={parsedQuestions.length === 0}
              onClick={handleConfirmImport}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-blue hover:bg-blue-600 text-white text-xs font-extrabold shadow-md shadow-brand-blue/20 disabled:opacity-50 transition-all cursor-pointer active:scale-95"
            >
              <Plus size={15} />
              <span>
                {parsedQuestions.length > 0
                  ? `${parsedQuestions.length} ta savolni qo'shish`
                  : "Savollarni qo'shish"}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
