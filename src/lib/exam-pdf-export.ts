"use client";

import katex from "katex";

export interface PdfExamQuestion {
  question_text: string;
  question_type?: string;
  options?: Record<string, string> | null;
  correct_answer?: string;
  accepted_answers?: string[];
  explanation?: string | null;
  points?: number;
  image_url?: string | null;
}

export interface PdfExamDocument {
  title: string;
  examTypeLabel?: string; // e.g., "Online Test", "Milliy Imtihon", "Xalqaro Imtihon"
  subject?: string;
  description?: string | null;
  durationMinutes?: number | null;
  passingScore?: number | null;
  scoringScale?: string | null;
  startDate?: string | null;
  questions: PdfExamQuestion[];
}

export interface PdfExportOptions {
  mode: "student" | "teacher";
  includeAnswerKeyPage: boolean;
  includeStudentHeader: boolean;
  columns: 1 | 2;
}

function escapeHtml(input: string): string {
  return String(input || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isMathExpression(str: string): boolean {
  const t = str.trim();
  if (!t) return false;
  if (
    /\\(frac|sqrt|sum|int|pm|times|div|cdot|neq|le|ge|approx|infty|in|alpha|beta|gamma|delta|pi|theta|vec|begin|end|cases|pmatrix|text|left|right|partial|sin|cos|tan|log|ln|lim|circ|mathbf|mathrm|mathbb)/.test(
      t
    )
  ) {
    return true;
  }
  if (/[\^_\{\}\±\√\≠\≤\≥\≈\∞\×\÷]/.test(t)) {
    if (/^_+$/.test(t)) return false;
    return true;
  }
  if (/[a-zA-Z0-9]\s*[\+\-\*\/\=\<\>]\s*[a-zA-Z0-9]/.test(t)) {
    const words = t.split(/\s+/).filter((w) => /^[a-zA-Z]{4,}$/.test(w));
    if (words.length >= 2) return false;
    return true;
  }
  if (/^[\-\+]?\d[\d,\.\s]*%?$/.test(t)) return true;
  if (/^\([\s\-\+\d\.,a-zA-Z\\]+\)$/.test(t)) return true;
  if (/^[a-zA-Z]{1,3}$/.test(t)) return true;
  if (/^[a-zA-Z](?:\([a-zA-Z0-9, ]+\))?$/.test(t)) {
    return true;
  }
  return false;
}

/**
 * Renders plain text with inline/display KaTeX math formulas safely to HTML string
 * for vector-sharp PDF printing (preserving literal currency like $100 and line breaks).
 */
export function renderRichTextWithMathToHtml(raw: string): string {
  if (!raw || typeof raw !== "string") return "";

  const text = raw.trim();
  if (!text) return "";

  const hasMathSymbol =
    text.includes("$") ||
    text.includes("\\") ||
    text.includes("^") ||
    text.includes("_") ||
    text.includes("{") ||
    text.includes("}") ||
    text.includes("±") ||
    text.includes("√") ||
    text.includes("≠") ||
    text.includes("≤") ||
    text.includes("≥");

  if (!hasMathSymbol) {
    return escapeHtml(text).replace(/\n/g, "<br/>");
  }

  const ESC_DOLLAR = "___ESCAPED_DOLLAR___";
  const processed = text.replace(/\\+(\$)/g, ESC_DOLLAR);
  const tokenRegex =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?:\$(?!\s)[^\$\n]+?(?<!\s)\$))/g;
  const parts = processed.split(tokenRegex);

  const chunks: string[] = [];

  for (const part of parts) {
    if (!part) continue;

    let isMath = false;
    let displayMode = false;
    let formula = "";

    if (part.startsWith("$$") && part.endsWith("$$") && part.length > 4) {
      formula = part.slice(2, -2).trim();
      displayMode = true;
      isMath = true;
    } else if (part.startsWith("\\[") && part.endsWith("\\]")) {
      formula = part.slice(2, -2).trim();
      displayMode = true;
      isMath = true;
    } else if (part.startsWith("\\(") && part.endsWith("\\)")) {
      formula = part.slice(2, -2).trim();
      displayMode = false;
      isMath = true;
    } else if (part.startsWith("$") && part.endsWith("$") && part.length > 2) {
      const candidate = part.slice(1, -1);
      if (isMathExpression(candidate)) {
        formula = candidate.trim();
        displayMode = false;
        isMath = true;
      }
    }

    if (isMath) {
      const finalFormula = formula.replace(new RegExp(ESC_DOLLAR, "g"), "\\$");
      try {
        const rendered = katex.renderToString(finalFormula, {
          displayMode,
          throwOnError: false,
          strict: false,
          trust: false,
        });
        chunks.push(
          displayMode
            ? `<div class="pdf-math-display">${rendered}</div>`
            : `<span class="pdf-math-inline">${rendered}</span>`
        );
      } catch {
        chunks.push(escapeHtml(part.replace(new RegExp(ESC_DOLLAR, "g"), "$")));
      }
    } else {
      // Also render standalone LaTeX commands (e.g. \frac{1}{2}, \sqrt{x}, x^2) without delimiters
      const standaloneSplitRegex =
        /(\\frac\{[^{}]*\}\{[^{}]*\}|\\sqrt(?:\[[^{}]*\])?\{[^{}]*\}|\\[a-zA-Z]+(?:\{[^{}]*\})*|\b[a-zA-Z]\^\{?[0-9a-zA-Z+\-]+\}?|\b[a-zA-Z]_\{?[0-9a-zA-Z+\-]+\}?)/g;
      const standaloneMatchRegex =
        /^(\\frac\{[^{}]*\}\{[^{}]*\}|\\sqrt(?:\[[^{}]*\])?\{[^{}]*\}|\\[a-zA-Z]+(?:\{[^{}]*\})*|\b[a-zA-Z]\^\{?[0-9a-zA-Z+\-]+\}?|\b[a-zA-Z]_\{?[0-9a-zA-Z+\-]+\}?)$/;
      const subParts = part.split(standaloneSplitRegex);
      for (const sub of subParts) {
        if (!sub) continue;
        if (standaloneMatchRegex.test(sub.trim()) && !/^_+$/.test(sub.trim())) {
          try {
            const rendered = katex.renderToString(sub.trim(), {
              displayMode: false,
              throwOnError: true,
              strict: false,
            });
            chunks.push(`<span class="pdf-math-inline">${rendered}</span>`);
            continue;
          } catch {
            // Fall back to plain text
          }
        }
        const restored = sub.replace(new RegExp(ESC_DOLLAR, "g"), "$");
        chunks.push(escapeHtml(restored).replace(/\n/g, "<br/>"));
      }
    }
  }

  return chunks.join("");
}

function sanitizeFilename(title: string, suffix: string): string {
  const base = (title || "Promax_Test")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, "_")
    .trim()
    .slice(0, 70);
  return `${base}_${suffix}`;
}

/**
 * Extracts loaded KaTeX CSS from the host page AND rewrites every relative
 * `@font-face` `url(...)` to an absolute URL so fonts resolve reliably inside
 * the isolated `about:blank` print iframe (preventing invisible FOIT glyphs!).
 */
function collectKatexStylesFromDocument(originUrl: string): string {
  if (typeof document === "undefined") return "";
  const cssParts: string[] = [];

  try {
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        const rules = Array.from(sheet.cssRules || []);
        const hasKatex = rules.some(
          (r) =>
            r.cssText.includes(".katex") || r.cssText.includes("KaTeX_")
        );
        if (!hasKatex) continue;

        const sheetBase = sheet.href || `${originUrl}/`;
        const resolvedCss = rules
          .map((r) => {
            let text = r.cssText;
            // Rewrite relative font URLs inside @font-face to absolute URLs
            if (text.includes("url(")) {
              text = text.replace(
                /url\(\s*(['"]?)([^)'"]+)\1\s*\)/g,
                (match, _quote, rawUrl: string) => {
                  const trimmed = rawUrl.trim();
                  if (
                    trimmed.startsWith("data:") ||
                    trimmed.startsWith("http://") ||
                    trimmed.startsWith("https://")
                  ) {
                    return match;
                  }
                  try {
                    const abs = new URL(trimmed, sheetBase).href;
                    return `url("${abs}")`;
                  } catch {
                    return match;
                  }
                }
              );
            }
            // Ensure font-display: swap so glyphs never print blank
            if (text.startsWith("@font-face") && !text.includes("font-display")) {
              text = text.replace(/\}$/, " font-display: swap; }");
            }
            return text;
          })
          .join("\n");

        cssParts.push(resolvedCss);
      } catch {
        // Cross-origin stylesheet — skip safely
      }
    }
  } catch {
    // Ignore stylesheet inspection errors
  }

  return cssParts.join("\n");
}

function formatPrintDate(dateStr?: string | null): string {
  const UZ_MONTHS = [
    "Yanvar",
    "Fevral",
    "Mart",
    "Aprel",
    "May",
    "Iyun",
    "Iyul",
    "Avgust",
    "Sentabr",
    "Oktabr",
    "Noyabr",
    "Dekabr",
  ];
  const d = dateStr ? new Date(dateStr) : new Date();
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getDate()}-${UZ_MONTHS[now.getMonth()]}, ${now.getFullYear()}`;
  }
  return `${d.getDate()}-${UZ_MONTHS[d.getMonth()]}, ${d.getFullYear()}`;
}

function normalizeOptions(
  q: PdfExamQuestion
): Array<{ key: string; value: string }> {
  if (q.question_type === "true_false") {
    return [
      { key: "A", value: "To'g'ri" },
      { key: "B", value: "Noto'g'ri" },
    ];
  }
  if (!q.options || typeof q.options !== "object") return [];
  return Object.entries(q.options)
    .filter(([, val]) => typeof val === "string" && val.trim().length > 0)
    .map(([key, value]) => ({ key: key.toUpperCase(), value }));
}

function formatCorrectAnswerLabel(q: PdfExamQuestion): string {
  if (q.question_type === "true_false") {
    const raw = (q.correct_answer || "").toLowerCase();
    if (raw === "true" || raw === "a" || raw === "to'g'ri") return "To'g'ri";
    if (raw === "false" || raw === "b" || raw === "noto'g'ri") return "Noto'g'ri";
  }
  if (q.accepted_answers && q.accepted_answers.length > 0) {
    return q.accepted_answers.join(" / ");
  }
  return (q.correct_answer || "—").toString();
}

export function buildExamPrintHtml(
  doc: PdfExamDocument,
  options: PdfExportOptions,
  originUrl: string
): string {
  const totalPoints = doc.questions.reduce(
    (sum, q) => sum + (Number(q.points) || 1),
    0
  );
  const isTeacher = options.mode === "teacher";
  const katexCss = collectKatexStylesFromDocument(originUrl);
  const logoSrc = `${originUrl}/Logo_without_sentence.png`;
  const formattedDate = formatPrintDate(doc.startDate);

  const metaItems: string[] = [];
  if (doc.subject) metaItems.push(`Fan: <strong>${escapeHtml(doc.subject)}</strong>`);
  metaItems.push(`Savollar: <strong>${doc.questions.length} ta</strong>`);
  metaItems.push(`Jami ball: <strong>${totalPoints} ball</strong>`);
  if (doc.durationMinutes) {
    metaItems.push(`Vaqt: <strong>${doc.durationMinutes} daqiqa</strong>`);
  }
  if (doc.scoringScale) {
    metaItems.push(`Shkala: <strong>${escapeHtml(doc.scoringScale)}</strong>`);
  } else if (typeof doc.passingScore === "number") {
    metaItems.push(`O'tish bali: <strong>${doc.passingScore}%</strong>`);
  }

  const questionsHtml = doc.questions
    .map((q, idx) => {
      const opts = normalizeOptions(q);
      const pts = Number(q.points) || 1;
      const correctUpper = (q.correct_answer || "").trim().toUpperCase();
      const isOpenEnded =
        opts.length === 0 ||
        q.question_type === "short_answer" ||
        q.question_type === "grid_in";

      const imageHtml = q.image_url
        ? `<div class="q-image-wrap"><img src="${escapeHtml(q.image_url)}" alt="Savol rasmi" class="q-image" /></div>`
        : "";

      let bodyHtml = "";
      if (isOpenEnded) {
        bodyHtml = isTeacher
          ? `<div class="open-answer teacher-answer">To'g'ri javob: <strong>${renderRichTextWithMathToHtml(
              formatCorrectAnswerLabel(q)
            )}</strong></div>`
          : `<div class="open-answer">Javob: <span class="answer-line"></span></div>`;
      } else {
        const optsHtml = opts
          .map(({ key, value }) => {
            const isCorrect =
              isTeacher &&
              (key === correctUpper ||
                (q.question_type === "true_false" &&
                  ((key === "A" && correctUpper === "TRUE") ||
                    (key === "B" && correctUpper === "FALSE"))));
            return `
              <div class="option-row ${isCorrect ? "option-correct" : ""}">
                <span class="option-letter">${escapeHtml(key)}</span>
                <span class="option-text">${renderRichTextWithMathToHtml(value)}</span>
                ${isCorrect ? '<span class="option-check">✓</span>' : ""}
              </div>
            `;
          })
          .join("");
        bodyHtml = `<div class="options-list">${optsHtml}</div>`;
      }

      const explanationHtml =
        isTeacher && q.explanation && q.explanation.trim()
          ? `<div class="explanation-box"><strong>Izoh:</strong> ${renderRichTextWithMathToHtml(
              q.explanation
            )}</div>`
          : "";

      return `
        <article class="question-card">
          <div class="question-head">
            <span class="q-number">${idx + 1}.</span>
            <div class="q-text">${renderRichTextWithMathToHtml(q.question_text)}</div>
            <span class="q-pts">${pts} b</span>
          </div>
          ${imageHtml}
          ${bodyHtml}
          ${explanationHtml}
        </article>
      `;
    })
    .join("\n");

  const answerKeyHtml = options.includeAnswerKeyPage
    ? `
      <section class="answer-key-page">
        <div class="answer-key-header">
          <div>
            <div class="brand-kicker">PROMAX EDUCATION • JAVOBLAR KALITI</div>
            <h2 class="answer-key-title">${escapeHtml(doc.title)}</h2>
          </div>
          <div class="answer-key-meta">
            ${doc.questions.length} ta savol • ${totalPoints} ball
          </div>
        </div>
        <div class="answer-key-grid">
          ${doc.questions
            .map((q, idx) => {
              const pts = Number(q.points) || 1;
              return `
                <div class="ak-cell">
                  <span class="ak-num">${idx + 1}.</span>
                  <span class="ak-val">${escapeHtml(formatCorrectAnswerLabel(q))}</span>
                  <span class="ak-pts">${pts}b</span>
                </div>
              `;
            })
            .join("")}
        </div>
      </section>
    `
    : "";

  const studentFillBar =
    options.includeStudentHeader && !isTeacher
      ? `
        <div class="student-info-bar">
          <div class="si-field si-wide"><span>O'quvchi F.I.Sh:</span><span class="si-line"></span></div>
          <div class="si-field"><span>Guruh:</span><span class="si-line"></span></div>
          <div class="si-field"><span>Sana:</span><span class="si-line"></span></div>
          <div class="si-field si-short"><span>Ball:</span><span class="si-line"></span><span>/ ${totalPoints}</span></div>
        </div>
      `
      : "";

  const katexLinkFallback = katexCss
    ? ""
    : `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.44/dist/katex.min.css" crossorigin="anonymous" />`;

  return `<!DOCTYPE html>
<html lang="uz">
<head>
  <meta charset="utf-8" />
  <base href="${escapeHtml(originUrl)}/" />
  <title>${escapeHtml(doc.title)}</title>
  ${katexLinkFallback}
  <style>
    ${katexCss}

    @page {
      size: A4 portrait;
      margin: 14mm 13mm 15mm 13mm;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      font-size: 11.5px;
      line-height: 1.48;
    }

    .sheet-header {
      border-bottom: 1.8px solid #0f172a;
      padding-bottom: 10px;
      margin-bottom: 12px;
    }

    .header-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 8px;
    }

    .brand-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .brand-logo {
      width: 26px;
      height: 26px;
      object-fit: contain;
    }

    .brand-name {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: #0f172a;
    }

    .brand-sub {
      font-size: 9.5px;
      color: #64748b;
      font-weight: 600;
    }

    .edition-pill {
      display: inline-block;
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      border: 1px solid #0f172a;
      color: ${isTeacher ? "#ffffff" : "#0f172a"};
      background: ${isTeacher ? "#0f172a" : "#ffffff"};
    }

    .exam-title {
      margin: 0 0 4px 0;
      font-size: 17px;
      font-weight: 800;
      letter-spacing: -0.015em;
      color: #0f172a;
      line-height: 1.25;
    }

    .exam-desc {
      margin: 0 0 7px 0;
      font-size: 10.5px;
      color: #475569;
    }

    .meta-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 14px;
      font-size: 10px;
      color: #334155;
    }

    .meta-strip strong {
      color: #0f172a;
      font-weight: 700;
    }

    .student-info-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 14px;
      padding: 8px 11px;
      margin-bottom: 14px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #f8fafc;
      font-size: 10px;
      font-weight: 600;
      color: #334155;
    }

    .si-field {
      display: flex;
      align-items: baseline;
      gap: 6px;
      flex: 1 1 110px;
    }

    .si-wide {
      flex: 2 1 210px;
    }

    .si-short {
      flex: 0.8 1 95px;
    }

    .si-line {
      flex: 1;
      border-bottom: 1px solid #64748b;
      min-width: 40px;
      height: 12px;
    }

    .questions-container {
      ${
        options.columns === 2
          ? `column-count: 2; column-gap: 18px; column-rule: 1px solid #e2e8f0;`
          : `display: flex; flex-direction: column; gap: 10px;`
      }
    }

    .question-card {
      break-inside: avoid;
      page-break-inside: avoid;
      margin-bottom: ${options.columns === 2 ? "11px" : "2px"};
      padding: 8px 10px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      background: #ffffff;
    }

    .question-head {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      margin-bottom: 6px;
    }

    .q-number {
      font-weight: 800;
      color: #0f172a;
      flex-shrink: 0;
      min-width: 18px;
    }

    .q-text {
      flex: 1;
      font-weight: 600;
      color: #0f172a;
      word-break: break-word;
    }

    .q-pts {
      flex-shrink: 0;
      font-size: 9px;
      font-weight: 700;
      color: #64748b;
      background: #f1f5f9;
      padding: 1px 6px;
      border-radius: 999px;
      margin-top: 1px;
    }

    .q-image-wrap {
      margin: 6px 0 8px 22px;
    }

    .q-image {
      max-width: 100%;
      max-height: ${options.columns === 2 ? "130px" : "185px"};
      object-fit: contain;
      border-radius: 6px;
      border: 1px solid #e2e8f0;
      display: block;
    }

    .options-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-left: 20px;
    }

    .option-row {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      padding: 3px 6px;
      border-radius: 5px;
      border: 1px solid transparent;
    }

    .option-correct {
      background: #f1f5f9;
      border-color: #0f172a;
      font-weight: 700;
    }

    .option-letter {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 17px;
      height: 17px;
      border-radius: 4px;
      border: 1px solid #cbd5e1;
      font-size: 9.5px;
      font-weight: 800;
      color: #334155;
      flex-shrink: 0;
      margin-top: 1px;
    }

    .option-correct .option-letter {
      background: #0f172a;
      border-color: #0f172a;
      color: #ffffff;
    }

    .option-text {
      flex: 1;
      color: #1e293b;
      word-break: break-word;
    }

    .option-check {
      font-weight: 900;
      color: #0f172a;
      flex-shrink: 0;
    }

    .open-answer {
      margin: 6px 0 2px 22px;
      display: flex;
      align-items: baseline;
      gap: 8px;
      font-size: 10.5px;
      color: #334155;
    }

    .teacher-answer {
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 4px 8px;
      color: #0f172a;
    }

    .answer-line {
      flex: 1;
      max-width: 200px;
      border-bottom: 1px dashed #64748b;
      height: 14px;
    }

    .explanation-box {
      margin: 6px 0 0 22px;
      padding: 5px 8px;
      border-left: 2px solid #0f172a;
      background: #f8fafc;
      font-size: 10px;
      color: #334155;
    }

    .answer-key-page {
      page-break-before: always;
      break-before: page;
    }

    .answer-key-header {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      border-bottom: 1.5px solid #0f172a;
      padding-bottom: 8px;
      margin-bottom: 14px;
    }

    .brand-kicker {
      font-size: 9.5px;
      font-weight: 800;
      letter-spacing: 0.1em;
      color: #64748b;
      margin-bottom: 3px;
    }

    .answer-key-title {
      margin: 0;
      font-size: 15px;
      font-weight: 800;
      color: #0f172a;
    }

    .answer-key-meta {
      font-size: 10.5px;
      font-weight: 700;
      color: #334155;
    }

    .answer-key-grid {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 6px;
    }

    .ak-cell {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      padding: 5px 8px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #f8fafc;
      font-size: 10.5px;
    }

    .ak-num {
      font-weight: 700;
      color: #64748b;
    }

    .ak-val {
      font-weight: 800;
      color: #0f172a;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .ak-pts {
      font-size: 9px;
      color: #64748b;
      font-weight: 600;
    }

    .sheet-footer {
      margin-top: 14px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 9px;
      color: #64748b;
    }

    .katex {
      font-size: 1.05em;
      font-family: "KaTeX_Main", "Times New Roman", "Cambria Math", Georgia, serif;
      color: #0f172a;
    }

    .katex .mathnormal {
      font-family: "KaTeX_Math", "Times New Roman", Georgia, serif;
    }

    .pdf-math-inline {
      display: inline-block;
      vertical-align: baseline;
      padding: 0 1px;
    }

    .pdf-math-display {
      display: block;
      margin: 6px 0;
      text-align: center;
    }
  </style>
</head>
<body>
  <header class="sheet-header">
    <div class="header-top">
      <div class="brand-row">
        <img src="${escapeHtml(logoSrc)}" alt="Promax" class="brand-logo" onerror="this.style.display='none'" />
        <div>
          <div class="brand-name">PROMAX EDUCATION</div>
          <div class="brand-sub">${escapeHtml(doc.examTypeLabel || "Imtihon Varaqasi")} • ${escapeHtml(formattedDate)}</div>
        </div>
      </div>
      <span class="edition-pill">${isTeacher ? "Ustoz nusxasi • Javoblar bilan" : "O'quvchi varaqasi"}</span>
    </div>
    <h1 class="exam-title">${escapeHtml(doc.title)}</h1>
    ${doc.description ? `<p class="exam-desc">${escapeHtml(doc.description)}</p>` : ""}
    <div class="meta-strip">${metaItems.map((m) => `<span>${m}</span>`).join("")}</div>
  </header>

  ${studentFillBar}

  <main class="questions-container">
    ${questionsHtml}
  </main>

  <footer class="sheet-footer">
    <span>Promax Education Center — Rasmiy imtihon materiali</span>
    <span>Admin eksporti • ${escapeHtml(formattedDate)}</span>
  </footer>

  ${answerKeyHtml}
</body>
</html>`;
}

/**
 * Generates a print-ready A4 PDF via an isolated hidden iframe (no popup blockers,
 * crisp KaTeX formulas, Uzbek UTF-8 fonts, and embedded images).
 */
export async function exportExamToPdf(
  doc: PdfExamDocument,
  options: PdfExportOptions
): Promise<void> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error("PDF eksport faqat brauzerda ishlaydi");
  }

  if (!doc.questions || doc.questions.length === 0) {
    throw new Error("PDF yaratish uchun kamida 1 ta savol bo'lishi kerak");
  }

  const originUrl = window.location.origin;
  const html = buildExamPrintHtml(doc, options, originUrl);

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!iframeDoc || !iframe.contentWindow) {
    iframe.remove();
    throw new Error("PDF oynasini tayyorlab bo'lmadi");
  }

  iframeDoc.open();
  iframeDoc.write(html);
  iframeDoc.close();

  // Wait for ALL stylesheets, KaTeX webfonts, and images inside iframe before printing
  await new Promise<void>((resolve) => {
    const win = iframe.contentWindow;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safetyTimer);
      resolve();
    };
    const safetyTimer = window.setTimeout(finish, 6000);

    const waitAssets = async () => {
      try {
        // 1. Wait for all images
        const imgs = Array.from(iframeDoc.images || []);
        await Promise.all(
          imgs.map(
            (img) =>
              new Promise<void>((res) => {
                if (img.complete) return res();
                img.addEventListener("load", () => res(), { once: true });
                img.addEventListener("error", () => res(), { once: true });
              })
          )
        );

        // 2. Explicitly force-load & await KaTeX webfonts so math glyphs NEVER print invisible!
        if (iframeDoc.fonts) {
          await iframeDoc.fonts.ready;
          const fontLoads = Array.from(iframeDoc.fonts).map((font) =>
            font.load().catch(() => null)
          );
          await Promise.allSettled(fontLoads);
          await iframeDoc.fonts.ready;
        }
      } catch {
        // Proceed with system serif fallback if font loading throws
      }

      // Give Chromium/Safari 2 paint frames to commit loaded font glyphs to layout
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.setTimeout(finish, 120);
        });
      });
    };

    if (iframeDoc.readyState === "complete") {
      void waitAssets();
    } else if (win) {
      win.addEventListener("load", () => void waitAssets(), { once: true });
    } else {
      void waitAssets();
    }
  });

  // Temporarily set parent document.title so browser "Save as PDF" suggests clean filename
  const originalTitle = document.title;
  const suffix = options.mode === "teacher" ? "Javoblar_bilan" : "Savollar";
  document.title = sanitizeFilename(doc.title, suffix);

  const cleanup = () => {
    document.title = originalTitle;
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.remove();
    }, 500);
  };

  try {
    iframe.contentWindow.addEventListener("afterprint", cleanup, { once: true });
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    // Fallback cleanup for browsers that don't fire afterprint reliably on iframes
    window.setTimeout(cleanup, 12000);
  } catch (err) {
    cleanup();
    throw err;
  }
}
