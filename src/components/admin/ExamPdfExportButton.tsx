"use client";

import { useState } from "react";
import {
  FileDown,
  X,
  Check,
  Loader2,
  Columns2,
  AlignJustify,
  GraduationCap,
  ShieldCheck,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  exportExamToPdf,
  type PdfExamDocument,
  type PdfExportOptions,
} from "@/lib/exam-pdf-export";
import { soundFx } from "@/lib/sound-effects";

interface ExamPdfExportButtonProps {
  /** Direct preloaded exam document (used on detail pages) */
  document?: PdfExamDocument | null;
  /** Lazy loader when clicked from list cards */
  loadDocument?: () => Promise<PdfExamDocument | null>;
  variant?: "button" | "icon";
  label?: string;
  className?: string;
}

export default function ExamPdfExportButton({
  document: preloadedDoc,
  loadDocument,
  variant = "button",
  label = "PDF yuklab olish",
  className = "",
}: ExamPdfExportButtonProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [resolvedDoc, setResolvedDoc] = useState<PdfExamDocument | null>(
    preloadedDoc || null
  );

  const [mode, setMode] = useState<"student" | "teacher">("student");
  const [columns, setColumns] = useState<1 | 2>(1);
  const [includeStudentHeader, setIncludeStudentHeader] = useState(true);
  const [includeAnswerKeyPage, setIncludeAnswerKeyPage] = useState(true);

  const handleOpen = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();

    if (preloadedDoc) {
      if (!preloadedDoc.questions || preloadedDoc.questions.length === 0) {
        toast.error("PDF yuklash uchun kamida 1 ta savol qo'shilishi kerak");
        return;
      }
      setResolvedDoc(preloadedDoc);
      soundFx.playModalOpen();
      setModalOpen(true);
      return;
    }

    if (loadDocument) {
      setLoadingDoc(true);
      try {
        const fetched = await loadDocument();
        if (!fetched || !fetched.questions || fetched.questions.length === 0) {
          toast.error("Bu test/musobaqada hali savollar mavjud emas");
          return;
        }
        setResolvedDoc(fetched);
        soundFx.playModalOpen();
        setModalOpen(true);
      } catch (err) {
        console.error("Failed to load exam for PDF:", err);
        toast.error("Savollarni yuklab bo'lmadi");
      } finally {
        setLoadingDoc(false);
      }
    }
  };

  const handleExport = async () => {
    const activeDoc = preloadedDoc || resolvedDoc;
    if (!activeDoc || activeDoc.questions.length === 0) {
      toast.error("Savollar topilmadi");
      return;
    }

    setExporting(true);
    try {
      const options: PdfExportOptions = {
        mode,
        columns,
        includeStudentHeader: mode === "student" ? includeStudentHeader : false,
        includeAnswerKeyPage,
      };
      await exportExamToPdf(activeDoc, options);
      soundFx.playSuccess();
      setModalOpen(false);
    } catch (err: unknown) {
      console.error("PDF export error:", err);
      const msg =
        err instanceof Error ? err.message : "PDF yaratishda xatolik yuz berdi";
      toast.error(msg);
    } finally {
      setExporting(false);
    }
  };

  const activeDoc = preloadedDoc || resolvedDoc;
  const totalQuestions = activeDoc?.questions?.length || 0;
  const totalPoints = (activeDoc?.questions || []).reduce(
    (sum, q) => sum + (Number(q.points) || 1),
    0
  );

  return (
    <>
      {variant === "icon" ? (
        <button
          type="button"
          data-no-sound="true"
          onClick={handleOpen}
          disabled={loadingDoc}
          title={label}
          className={`p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50 ${className}`}
        >
          {loadingDoc ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <FileDown size={15} />
          )}
        </button>
      ) : (
        <button
          type="button"
          data-no-sound="true"
          onClick={handleOpen}
          disabled={loadingDoc}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all active:scale-95 cursor-pointer disabled:opacity-50 ${className}`}
        >
          {loadingDoc ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <FileDown size={15} />
          )}
          <span>{label}</span>
        </button>
      )}

      {modalOpen && activeDoc && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !exporting) {
              setModalOpen(false);
            }
          }}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
        >
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-md border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                  Admin PDF Eksport • A4
                </p>
                <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  {activeDoc.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5">
              {/* Summary Strip */}
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/60 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                <span>{activeDoc.examTypeLabel || "Imtihon varaqasi"}</span>
                <span className="text-slate-900 dark:text-white">
                  {totalQuestions} ta savol • {totalPoints} ball
                </span>
              </div>

              {/* Mode Selector */}
              <div className="space-y-2">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Nusxa turi
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-no-sound="true"
                    onClick={() => {
                      soundFx.playTap();
                      setMode("student");
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      mode === "student"
                        ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white"
                        : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400"
                    }`}
                  >
                    <GraduationCap size={16} className="mb-1.5" />
                    <div className="text-xs font-bold">O&apos;quvchilar uchun</div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        mode === "student"
                          ? "text-white/75 dark:text-slate-600"
                          : "text-slate-400"
                      }`}
                    >
                      Javoblarsiz toza varaqa
                    </div>
                  </button>

                  <button
                    type="button"
                    data-no-sound="true"
                    onClick={() => {
                      soundFx.playTap();
                      setMode("teacher");
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      mode === "teacher"
                        ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white"
                        : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400"
                    }`}
                  >
                    <ShieldCheck size={16} className="mb-1.5" />
                    <div className="text-xs font-bold">Ustoz uchun</div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        mode === "teacher"
                          ? "text-white/75 dark:text-slate-600"
                          : "text-slate-400"
                      }`}
                    >
                      Javoblar va izohlar bilan
                    </div>
                  </button>
                </div>
              </div>

              {/* Column Layout Selector */}
              <div className="space-y-2">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Sahifa ko&apos;rinishi
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-no-sound="true"
                    onClick={() => {
                      soundFx.playTap();
                      setColumns(1);
                    }}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border text-xs font-semibold transition-all cursor-pointer ${
                      columns === 1
                        ? "bg-slate-100 dark:bg-slate-800 border-slate-900 dark:border-white text-slate-900 dark:text-white"
                        : "border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <AlignJustify size={15} />
                    <span>1 ustun (keng)</span>
                  </button>

                  <button
                    type="button"
                    data-no-sound="true"
                    onClick={() => {
                      soundFx.playTap();
                      setColumns(2);
                    }}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border text-xs font-semibold transition-all cursor-pointer ${
                      columns === 2
                        ? "bg-slate-100 dark:bg-slate-800 border-slate-900 dark:border-white text-slate-900 dark:text-white"
                        : "border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <Columns2 size={15} />
                    <span>2 ustun (kitobcha)</span>
                  </button>
                </div>
              </div>

              {/* Checkboxes */}
              <div className="space-y-2.5 pt-1">
                {mode === "student" && (
                  <button
                    type="button"
                    data-no-sound="true"
                    onClick={() => {
                      soundFx.playTap();
                      setIncludeStudentHeader((v) => !v);
                    }}
                    className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 text-left">
                      O&apos;quvchi F.I.Sh / Guruh / Sana qatori
                    </span>
                    <span
                      className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors shrink-0 ${
                        includeStudentHeader
                          ? "bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900"
                          : "border-slate-300 dark:border-slate-600"
                      }`}
                    >
                      {includeStudentHeader && <Check size={12} strokeWidth={3} />}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  data-no-sound="true"
                  onClick={() => {
                    soundFx.playTap();
                    setIncludeAnswerKeyPage((v) => !v);
                  }}
                  className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 text-left">
                    Oxirgi sahifada alohida Javoblar kaliti
                  </span>
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors shrink-0 ${
                      includeAnswerKeyPage
                        ? "bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900"
                        : "border-slate-300 dark:border-slate-600"
                    }`}
                  >
                    {includeAnswerKeyPage && <Check size={12} strokeWidth={3} />}
                  </span>
                </button>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-slate-50/80 dark:bg-slate-900/80 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <span className="text-[11px] font-medium text-slate-400">
                Save as PDF / Chop etish
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Bekor qilish
                </button>
                <button
                  type="button"
                  data-no-sound="true"
                  onClick={handleExport}
                  disabled={exporting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  {exporting ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <FileDown size={14} />
                  )}
                  <span>{exporting ? "Tayyorlanmoqda..." : "PDF yaratish"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
