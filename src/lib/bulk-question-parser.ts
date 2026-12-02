export interface ParsedBulkQuestion {
  id: string;
  question_text: string;
  options: { A: string; B: string; C: string; D: string };
  correct_answer: "A" | "B" | "C" | "D";
  explanation: string;
  points: number;
  answerDetected: boolean;
  warnings: string[];
}

export interface BulkParseResult {
  questions: ParsedBulkQuestion[];
  warnings: string[];
}

export const SAMPLE_BULK_TEXT = `1. Agar $2x + 5 = 17$ bo'lsa, $x$ ning qiymatini toping.
A) 4
B) 5
*C) 6
D) 7
Ball: 2
Izoh: $2x = 12 \Rightarrow x = 6$.

2. O'zbekiston Respublikasi Konstitutsiyasi qachon qabul qilingan?
A) 1991-yil 1-sentabr
B) 1992-yil 8-dekabr
C) 1993-yil 15-may
D) 1990-yil 20-iyun
Javob: B

3. $\\sqrt{144} + \\sqrt{81}$ ifodaning qiymatini hisoblang.
A) 19
B) 20
C) 21
D) 22
Javob: C`;

const OPTION_KEYS = ["A", "B", "C", "D"] as const;

/**
 * Extract trailing answer key block if present, e.g.:
 *   Kalit: 1-A, 2-B, 3-C
 *   Javoblar: 1.A 2.B 3.C
 */
function extractTrailingAnswerKey(text: string): {
  cleanedText: string;
  answerKeyMap: Map<number, string>;
} {
  const answerKeyMap = new Map<number, string>();
  const lines = text.split(/\r?\n/);

  let keyStartIdx = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    if (/^(kalit|kalitlar|javoblar|answers|keys|ответы)\s*[:\-]?/i.test(trimmed)) {
      keyStartIdx = i;
      break;
    }
    // Stop scanning backwards once we hit an option line
    if (/^[*+]?\(?[A-Da-d][).:\-]\s+/.test(trimmed)) {
      break;
    }
  }

  if (keyStartIdx === -1) {
    return { cleanedText: text, answerKeyMap };
  }

  const keyBlock = lines.slice(keyStartIdx).join(" ");
  const pairRegex = /(\d{1,3})\s*[-.):\s]\s*([A-Da-d])\b/g;
  let match: RegExpExecArray | null;
  while ((match = pairRegex.exec(keyBlock)) !== null) {
    const qNum = parseInt(match[1], 10);
    const ans = match[2].toUpperCase();
    if (!Number.isNaN(qNum)) {
      answerKeyMap.set(qNum, ans);
    }
  }

  if (answerKeyMap.size === 0) {
    return { cleanedText: text, answerKeyMap };
  }

  return {
    cleanedText: lines.slice(0, keyStartIdx).join("\n").trim(),
    answerKeyMap,
  };
}

/**
 * Split inline options like "A) 10  B) 20  C) 30  D) 40" onto separate lines.
 */
function expandInlineOptions(line: string): string[] {
  // Only split if line starts with option A and contains B) or B.
  if (!/^[*+]?\(?[Aa][).]\s+/.test(line.trim())) {
    return [line];
  }
  const parts = line.split(/\s+(?=[*+]?\(?[B-Db-d][).]\s+)/);
  return parts.length > 1 ? parts : [line];
}

function normalizePoints(val: number, allowDecimal: boolean, fallback: number): number {
  if (!Number.isFinite(val) || val <= 0) return fallback;
  return allowDecimal ? Math.round(val * 10) / 10 : Math.max(1, Math.round(val));
}

/**
 * Smart multi-format text parser for bulk importing test questions.
 */
export function parseBulkQuestionsText(
  rawText: string,
  defaultPoints: number = 1,
  allowDecimalPoints: boolean = false
): BulkParseResult {
  const globalWarnings: string[] = [];
  const trimmedAll = rawText.trim();
  if (!trimmedAll) {
    return { questions: [], warnings: [] };
  }

  const { cleanedText, answerKeyMap } = extractTrailingAnswerKey(trimmedAll);

  // Split into lines and expand inline A) ... B) ... C) ... D) ... lines
  const rawLines = cleanedText.split(/\r?\n/);
  const lines: string[] = [];
  for (const l of rawLines) {
    for (const expanded of expandInlineOptions(l)) {
      lines.push(expanded);
    }
  }

  interface DraftBlock {
    number: number | null;
    questionLines: string[];
    options: Record<string, string>;
    correctAnswer: string | null;
    explanationLines: string[];
    points: number | null;
    hasStartedOptions: boolean;
  }

  const blocks: DraftBlock[] = [];
  let current: DraftBlock | null = null;

  const flushCurrent = (block: DraftBlock | null): null => {
    if (block && (block.questionLines.length > 0 || Object.keys(block.options).length > 0)) {
      blocks.push(block);
    }
    return null;
  };

  const makeBlock = (qNum: number | null, firstLineText: string): DraftBlock => ({
    number: qNum,
    questionLines: firstLineText ? [firstLineText] : [],
    options: {},
    correctAnswer: null,
    explanationLines: [],
    points: null,
    hasStartedOptions: false,
  });

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      // Blank line after options usually separates questions
      if (current && current.hasStartedOptions) {
        current = flushCurrent(current);
      }
      continue;
    }

    // 1. Check explicit Answer line: "Javob: B", "To'g'ri javob: C", "Answer: A", "Ответ: D"
    const ansMatch = line.match(
      /^(?:to['’`]?g['’`]?ri\s+javob|javob|answer|correct(?:\s+answer)?|ответ|правильный\s+ответ)\s*[:=\-]\s*\(?([A-Da-d])\)?/i
    );
    if (ansMatch && current) {
      current.correctAnswer = ansMatch[1].toUpperCase();
      continue;
    }

    // 2. Check explicit Points line: "Ball: 3" or "Points: 2.5"
    const ptsMatch = line.match(/^(?:ball|ballar|points?|score|балл(?:ы)?)\s*[:=\-]\s*(\d+(?:[.,]\d+)?)/i);
    if (ptsMatch && current) {
      const parsed = parseFloat(ptsMatch[1].replace(",", "."));
      if (!Number.isNaN(parsed) && parsed > 0) {
        current.points = parsed;
      }
      continue;
    }

    // 3. Check explicit Explanation line: "Izoh: ...", "Yechim: ...", "Tushuntirish: ..."
    const expMatch = line.match(/^(?:izoh|yechim|tushuntirish|explanation|solution|пояснение)\s*[:=\-]\s*(.+)$/i);
    if (expMatch && current) {
      current.explanationLines.push(expMatch[1].trim());
      continue;
    }

    // 4. Check Option line: "A) ...", "*B) ...", "+C. ...", "(D) ..."
    const optMatch = line.match(/^([*+])?\s*\(?([A-Da-d])\)?[).:\-]\s*(.+)$/);
    if (optMatch && current) {
      const prefixMark = optMatch[1];
      const optKey = optMatch[2].toUpperCase();
      let optText = optMatch[3].trim();

      let isMarkedCorrect = Boolean(prefixMark);
      if (!isMarkedCorrect && /^[*+]\s*/.test(optText)) {
        isMarkedCorrect = true;
        optText = optText.replace(/^[*+]\s*/, "").trim();
      }
      if (!isMarkedCorrect && /\s*\(\s*(?:to['’`]?g['’`]?ri|correct|\*)\s*\)\s*$/i.test(optText)) {
        isMarkedCorrect = true;
        optText = optText.replace(/\s*\(\s*(?:to['’`]?g['’`]?ri|correct|\*)\s*\)\s*$/i, "").trim();
      }

      current.options[optKey] = optText;
      current.hasStartedOptions = true;
      if (isMarkedCorrect) {
        current.correctAnswer = optKey;
      }
      continue;
    }

    // 5. Check New Numbered Question: "1. ...", "1) ...", "Q1: ...", "Savol 1: ..."
    const qNumMatch = line.match(/^(?:(?:savol|question|q)\s*)?(\d{1,3})\s*[).:\-]\s+(.+)$/i);
    if (qNumMatch) {
      const qNum = parseInt(qNumMatch[1], 10);
      let qText = qNumMatch[2].trim();

      // Check inline points tag like "[3 ball]" or "(2.5 ball)" at the end of question text
      let inlinePts: number | null = null;
      const inlinePtsMatch = qText.match(/[\[(]\s*(\d+(?:[.,]\d+)?)\s*(?:ball|pts?|points?)\s*[\])]\s*$/i);
      if (inlinePtsMatch) {
        inlinePts = parseFloat(inlinePtsMatch[1].replace(",", "."));
        qText = qText.replace(inlinePtsMatch[0], "").trim();
      }

      flushCurrent(current);
      current = makeBlock(qNum, qText);
      if (inlinePts !== null) {
        current.points = inlinePts;
      }
      continue;
    }

    // 6. Otherwise: if no current block or previous block already finished options, start a new unnumbered block
    if (!current || current.hasStartedOptions) {
      flushCurrent(current);
      current = makeBlock(null, line);
    } else {
      current.questionLines.push(line);
    }
  }

  flushCurrent(current);

  const questions: ParsedBulkQuestion[] = blocks.map((b, idx) => {
    const qNum = b.number ?? idx + 1;
    const keyAnswer = answerKeyMap.get(qNum) || answerKeyMap.get(idx + 1) || null;
    const detectedAnswer = b.correctAnswer || keyAnswer;

    const normalizedOptions = {
      A: b.options.A || "",
      B: b.options.B || "",
      C: b.options.C || "",
      D: b.options.D || "",
    };

    const filledCount = OPTION_KEYS.filter((k) => normalizedOptions[k].trim().length > 0).length;
    const itemWarnings: string[] = [];

    if (filledCount < 2) {
      itemWarnings.push("Kamida 2 ta javob varianti topilmadi");
    }
    if (!detectedAnswer) {
      itemWarnings.push("To'g'ri javob belgilanmagan (A qo'yildi)");
    }

    const pts = normalizePoints(
      b.points ?? defaultPoints,
      allowDecimalPoints,
      normalizePoints(defaultPoints, allowDecimalPoints, 1)
    );

    return {
      id: typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `bulk_${Date.now()}_${idx}`,
      question_text: b.questionLines.join("\n").trim(),
      options: normalizedOptions,
      correct_answer: ((detectedAnswer && ["A", "B", "C", "D"].includes(detectedAnswer) ? detectedAnswer : "A") as "A" | "B" | "C" | "D"),
      explanation: b.explanationLines.join(" ").trim(),
      points: pts,
      answerDetected: Boolean(detectedAnswer),
      warnings: itemWarnings,
    };
  }).filter((q) => q.question_text.length > 0);

  if (questions.length === 0) {
    globalWarnings.push("Matndan birorta ham savol ajratib bo'lmadi. Formatni tekshiring.");
  }

  return { questions, warnings: globalWarnings };
}

/**
 * Parse an Excel (.xlsx / .xls) or CSV file into bulk questions.
 */
export async function parseBulkQuestionsExcel(
  file: File,
  defaultPoints: number = 1,
  allowDecimalPoints: boolean = false
): Promise<BulkParseResult> {
  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return { questions: [], warnings: ["Excel fayl bo'sh"] };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
  if (rows.length === 0) {
    return { questions: [], warnings: ["Jadvalda ma'lumot topilmadi"] };
  }

  // Auto-detect header row
  const firstRowLower = rows[0].map((c) => String(c || "").trim().toLowerCase());
  const hasHeader = firstRowLower.some((c) =>
    ["savol", "question", "вопрос", "javob", "answer", "a", "variant a"].includes(c)
  );

  const findCol = (candidates: string[], fallbackIdx: number) => {
    if (!hasHeader) return fallbackIdx;
    const idx = firstRowLower.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));
    return idx >= 0 ? idx : fallbackIdx;
  };

  const colQuestion = findCol(["savol", "question", "вопрос"], 0);
  const colA = findCol(["variant a", "option a", "a"], 1);
  const colB = findCol(["variant b", "option b", "b"], 2);
  const colC = findCol(["variant c", "option c", "c"], 3);
  const colD = findCol(["variant d", "option d", "d"], 4);
  const colAns = findCol(["javob", "to'g'ri", "correct", "answer", "ответ"], 5);
  const colPts = findCol(["ball", "points", "score", "балл"], 6);
  const colExp = findCol(["izoh", "yechim", "explanation", "пояснение"], 7);

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const questions: ParsedBulkQuestion[] = [];

  dataRows.forEach((row, idx) => {
    const qText = String(row[colQuestion] ?? "").trim();
    if (!qText) return;

    const options = {
      A: String(row[colA] ?? "").trim(),
      B: String(row[colB] ?? "").trim(),
      C: String(row[colC] ?? "").trim(),
      D: String(row[colD] ?? "").trim(),
    };

    const rawAns = String(row[colAns] ?? "").trim().toUpperCase().replace(/[^A-D]/g, "");
    const ansValid = OPTION_KEYS.includes(rawAns as any);
    const rawPts = parseFloat(String(row[colPts] ?? "").replace(",", "."));
    const pts = normalizePoints(
      !Number.isNaN(rawPts) && rawPts > 0 ? rawPts : defaultPoints,
      allowDecimalPoints,
      normalizePoints(defaultPoints, allowDecimalPoints, 1)
    );
    const explanation = String(row[colExp] ?? "").trim();

    const itemWarnings: string[] = [];
    const filledCount = OPTION_KEYS.filter((k) => options[k].length > 0).length;
    if (filledCount < 2) itemWarnings.push("Kamida 2 ta javob varianti topilmadi");
    if (!ansValid) itemWarnings.push("To'g'ri javob belgilanmagan (A qo'yildi)");

    questions.push({
      id: typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `excel_${Date.now()}_${idx}`,
      question_text: qText,
      options,
      correct_answer: (ansValid ? rawAns : "A") as "A" | "B" | "C" | "D",
      explanation,
      points: pts,
      answerDetected: ansValid,
      warnings: itemWarnings,
    });
  });

  return {
    questions,
    warnings: questions.length === 0 ? ["Fayldan birorta savol topilmadi"] : [],
  };
}

/**
 * Download a ready-to-fill Excel (.xlsx) template for bulk question upload.
 */
export async function downloadBulkQuestionsTemplate(): Promise<void> {
  const XLSX = await import("xlsx");
  const data = [
    ["Savol", "A", "B", "C", "D", "Javob", "Ball", "Izoh"],
    [
      "Agar $2x + 5 = 17$ bo'lsa, $x$ ning qiymatini toping.",
      "4",
      "5",
      "6",
      "7",
      "C",
      1,
      "$2x = 12 \\Rightarrow x = 6$",
    ],
    [
      "O'zbekiston poytaxti qaysi shahar?",
      "Samarqand",
      "Toshkent",
      "Buxoro",
      "Xiva",
      "B",
      1,
      "",
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet(data);
  ws["!cols"] = [
    { wch: 48 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 10 },
    { wch: 8 },
    { wch: 30 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Savollar");
  XLSX.writeFile(wb, "Promax_Savollar_Shablon.xlsx");
}
