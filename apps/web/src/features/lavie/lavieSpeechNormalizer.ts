/**
 * LAVIE-05B (FR-LAVIE-08 #2): turns a saved Lavie answer (Markdown with
 * artifact and citation tokens, fenced code and LaTeX) into plain sentences
 * a speech engine can read aloud. Pure functions, no DOM.
 *
 * - Markdown markers (`#`, `**`, `*`, `~~`, `>`, rules, table pipes) go; a
 *   link reads its label, never its URL.
 * - `[[artifact:…]]` and `[[cite:<id>#pN]]` become a short phrase ("xem nội
 *   dung đính kèm", "theo tài liệu lớp trang N"); raw UUIDs are never read.
 *   LAVIE-07B: `[[action:<id>]]` reads "Đề xuất hành động cần xác nhận".
 * - A fenced code block becomes "Đoạn mã Python." instead of being spelled.
 * - Common LaTeX (`\frac`, powers, `\sqrt`, `\pm`, `\leq`, Greek letters…)
 *   is read in words.
 * - `speechChunks` cuts the result at sentence boundaries into pieces of at
 *   most N UTF-8 bytes (4,000 for the server endpoint).
 */

export type LavieSpeechLocale = "vi" | "en";

interface Words {
  attachment: string;
  /** LAVIE-06B: what an AI-generated picture in the answer reads as. */
  generatedImage: string;
  /** LAVIE-07B: what a class action proposal card reads as (never its id). */
  actionProposal: string;
  citePage: (page: string) => string;
  code: string;
  codeIn: (language: string) => string;
  link: string;
  image: string;
  frac: (top: string, bottom: string) => string;
  sqrt: (value: string) => string;
  root: (degree: string, value: string) => string;
  squared: string;
  cubed: string;
  power: (exponent: string) => string;
  sub: (index: string) => string;
  degrees: string;
  factorial: string;
  negative: string;
  symbols: Record<string, string>;
  operators: Record<string, string>;
}

const greek = (vi: boolean): Record<string, string> => ({
  alpha: vi ? "anpha" : "alpha",
  beta: vi ? "bêta" : "beta",
  gamma: "gamma",
  Gamma: "gamma",
  delta: vi ? "đenta" : "delta",
  Delta: vi ? "đenta" : "delta",
  epsilon: vi ? "epxilon" : "epsilon",
  varepsilon: vi ? "epxilon" : "epsilon",
  theta: vi ? "têta" : "theta",
  lambda: vi ? "lamđa" : "lambda",
  mu: vi ? "muy" : "mu",
  pi: "pi",
  Pi: "pi",
  rho: vi ? "rô" : "rho",
  sigma: vi ? "xích ma" : "sigma",
  Sigma: vi ? "xích ma" : "sigma",
  tau: "tau",
  phi: "phi",
  varphi: "phi",
  omega: vi ? "ômêga" : "omega",
  Omega: vi ? "ômêga" : "omega",
});

const vietnamese: Words = {
  attachment: "xem nội dung đính kèm",
  generatedImage: "Hình minh họa do AI tạo",
  actionProposal: "Đề xuất hành động cần xác nhận",
  citePage: (page) => `theo tài liệu lớp trang ${page}`,
  code: "Đoạn mã.",
  codeIn: (language) => `Đoạn mã ${language}.`,
  link: "đường dẫn",
  image: "hình ảnh",
  frac: (top, bottom) => `${top} phần ${bottom}`,
  sqrt: (value) => `căn bậc hai của ${value}`,
  root: (degree, value) => `căn bậc ${degree} của ${value}`,
  squared: "bình phương",
  cubed: "lập phương",
  power: (exponent) => `mũ ${exponent}`,
  sub: (index) => index,
  degrees: "độ",
  factorial: "giai thừa",
  negative: "âm",
  symbols: {
    ...greek(true),
    pm: "cộng trừ",
    mp: "trừ cộng",
    times: "nhân",
    cdot: "nhân",
    div: "chia",
    leq: "nhỏ hơn hoặc bằng",
    le: "nhỏ hơn hoặc bằng",
    geq: "lớn hơn hoặc bằng",
    ge: "lớn hơn hoặc bằng",
    neq: "khác",
    ne: "khác",
    approx: "xấp xỉ",
    infty: "vô cùng",
    to: "tiến tới",
    rightarrow: "tiến tới",
    Rightarrow: "suy ra",
    implies: "suy ra",
    Leftrightarrow: "tương đương",
    iff: "tương đương",
    in: "thuộc",
    notin: "không thuộc",
    sum: "tổng",
    int: "tích phân",
    lim: "giới hạn",
    ln: "lôgarit tự nhiên",
    log: "lôgarit",
    sin: "sin",
    cos: "cos",
    tan: "tang",
    cot: "cô tang",
    circ: "độ",
    degree: "độ",
    "%": "phần trăm",
    angle: "góc",
    perp: "vuông góc với",
    parallel: "song song với",
  },
  operators: {
    "+": "cộng",
    "-": "trừ",
    "=": "bằng",
    "<": "nhỏ hơn",
    ">": "lớn hơn",
    "/": "chia",
    "*": "nhân",
    "±": "cộng trừ",
    "×": "nhân",
    "÷": "chia",
    "≤": "nhỏ hơn hoặc bằng",
    "≥": "lớn hơn hoặc bằng",
    "≠": "khác",
    "≈": "xấp xỉ",
    π: "pi",
    "∞": "vô cùng",
    "%": "phần trăm",
  },
};

const english: Words = {
  attachment: "see the attached content",
  generatedImage: "An AI-generated illustration",
  actionProposal: "Action proposal awaiting confirmation",
  citePage: (page) => `according to the class document, page ${page}`,
  code: "Code snippet.",
  codeIn: (language) => `Code snippet in ${language}.`,
  link: "a link",
  image: "an image",
  frac: (top, bottom) => `${top} over ${bottom}`,
  sqrt: (value) => `the square root of ${value}`,
  root: (degree, value) => `the root of degree ${degree} of ${value}`,
  squared: "squared",
  cubed: "cubed",
  power: (exponent) => `to the power of ${exponent}`,
  sub: (index) => `sub ${index}`,
  degrees: "degrees",
  factorial: "factorial",
  negative: "negative",
  symbols: {
    ...greek(false),
    pm: "plus or minus",
    mp: "minus or plus",
    times: "times",
    cdot: "times",
    div: "divided by",
    leq: "less than or equal to",
    le: "less than or equal to",
    geq: "greater than or equal to",
    ge: "greater than or equal to",
    neq: "not equal to",
    ne: "not equal to",
    approx: "approximately",
    infty: "infinity",
    to: "tends to",
    rightarrow: "tends to",
    Rightarrow: "implies",
    implies: "implies",
    Leftrightarrow: "if and only if",
    iff: "if and only if",
    in: "in",
    notin: "not in",
    sum: "the sum",
    int: "the integral",
    lim: "the limit",
    ln: "natural log",
    log: "log",
    sin: "sine",
    cos: "cosine",
    tan: "tangent",
    cot: "cotangent",
    circ: "degrees",
    degree: "degrees",
    "%": "percent",
    angle: "angle",
    perp: "perpendicular to",
    parallel: "parallel to",
  },
  operators: {
    "+": "plus",
    "-": "minus",
    "=": "equals",
    "<": "less than",
    ">": "greater than",
    "/": "divided by",
    "*": "times",
    "±": "plus or minus",
    "×": "times",
    "÷": "divided by",
    "≤": "less than or equal to",
    "≥": "greater than or equal to",
    "≠": "not equal to",
    "≈": "approximately",
    π: "pi",
    "∞": "infinity",
    "%": "percent",
  },
};

function wordsFor(locale: LavieSpeechLocale) {
  return locale === "en" ? english : vietnamese;
}

const languageNames: Record<string, string> = {
  py: "Python",
  python: "Python",
  js: "JavaScript",
  javascript: "JavaScript",
  jsx: "JavaScript",
  ts: "TypeScript",
  typescript: "TypeScript",
  tsx: "TypeScript",
  html: "HTML",
  css: "CSS",
  c: "C",
  cpp: "C++",
  "c++": "C++",
  cs: "C#",
  csharp: "C#",
  java: "Java",
  go: "Go",
  rust: "Rust",
  sql: "SQL",
  bash: "Bash",
  sh: "Shell",
  shell: "Shell",
  json: "JSON",
  yaml: "YAML",
  mermaid: "Mermaid",
  php: "PHP",
  ruby: "Ruby",
  kotlin: "Kotlin",
  swift: "Swift",
  pascal: "Pascal",
};

function languageName(info: string) {
  const id = info.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  if (!id) return "";
  return (
    languageNames[id] ??
    (/^[a-z][a-z0-9+#-]{0,19}$/.test(id)
      ? id.charAt(0).toUpperCase() + id.slice(1)
      : "")
  );
}

// ---------- LaTeX ----------

interface Cursor {
  source: string;
  index: number;
}

function skipSpaces(cursor: Cursor) {
  while (/\s/.test(cursor.source.charAt(cursor.index))) cursor.index += 1;
}

/** The raw text of a `{…}` group starting at the cursor (balanced). */
function readGroup(cursor: Cursor) {
  const { source } = cursor;
  let depth = 0;
  const start = cursor.index + 1;
  for (let index = cursor.index; index < source.length; index += 1) {
    const char = source.charAt(index);
    if (char === "\\") {
      index += 1;
      continue;
    }
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        cursor.index = index + 1;
        return source.slice(start, index);
      }
    }
  }
  cursor.index = source.length;
  return source.slice(start);
}

/** One argument: a group, a command or a single character. */
function readArgument(cursor: Cursor) {
  skipSpaces(cursor);
  const char = cursor.source.charAt(cursor.index);
  if (char === "{") return readGroup(cursor);
  if (char === "\\") {
    const match = /^\\(?:[A-Za-z]+|.)/.exec(cursor.source.slice(cursor.index));
    const command = match?.[0] ?? "\\";
    cursor.index += command.length;
    return command;
  }
  cursor.index += char ? 1 : 0;
  return char;
}

const ignoredCommands = new Set([
  "left",
  "right",
  "big",
  "Big",
  "bigg",
  "Bigg",
  "displaystyle",
  "limits",
  "nolimits",
]);
const textCommands = new Set([
  "text",
  "mathrm",
  "mathbf",
  "mathit",
  "mathsf",
  "mathtt",
  "boldsymbol",
  "operatorname",
  "textbf",
  "textit",
  "vec",
  "overline",
  "hat",
  "bar",
]);
const spacingCommands = new Set([",", ";", ":", "!", " ", "quad", "qquad"]);

function joinWords(parts: readonly string[]) {
  return parts
    .filter((part) => part.trim().length > 0)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/** LaTeX math (without its delimiters) read in words. */
export function mathToSpeech(source: string, locale: LavieSpeechLocale) {
  const words = wordsFor(locale);
  const cursor: Cursor = { source, index: 0 };
  const parts: string[] = [];
  // Whether the next "-" starts an expression (read "negative").
  let expectOperand = true;
  const push = (text: string, operand: boolean) => {
    parts.push(text);
    expectOperand = !operand;
  };
  while (cursor.index < source.length) {
    const char = source.charAt(cursor.index);
    if (/\s/.test(char)) {
      cursor.index += 1;
      continue;
    }
    if (char === "\\") {
      const match = /^\\([A-Za-z]+|.)/.exec(source.slice(cursor.index));
      const name = match?.[1] ?? "";
      cursor.index += (match?.[0] ?? "\\").length;
      if (!name || spacingCommands.has(name)) continue;
      if (ignoredCommands.has(name)) {
        // `\left(` / `\right.`: the delimiter is not read either.
        if (name === "left" || name === "right") {
          skipSpaces(cursor);
          const next = source.charAt(cursor.index);
          if (next === "\\") readArgument(cursor);
          else cursor.index += 1;
        }
        continue;
      }
      if (name === "frac" || name === "dfrac" || name === "tfrac") {
        const top = mathToSpeech(readArgument(cursor), locale);
        const bottom = mathToSpeech(readArgument(cursor), locale);
        push(words.frac(top, bottom), true);
        continue;
      }
      if (name === "sqrt") {
        skipSpaces(cursor);
        let degree = "";
        if (source.charAt(cursor.index) === "[") {
          const close = source.indexOf("]", cursor.index);
          const end = close < 0 ? source.length : close;
          degree = mathToSpeech(source.slice(cursor.index + 1, end), locale);
          cursor.index = end + 1;
        }
        const value = mathToSpeech(readArgument(cursor), locale);
        push(
          degree && degree !== "2"
            ? words.root(degree, value)
            : words.sqrt(value),
          true,
        );
        continue;
      }
      if (textCommands.has(name)) {
        const argument = readArgument(cursor);
        push(
          name === "text" || name === "textbf" || name === "textit"
            ? argument.replace(/[{}]/g, "").trim()
            : mathToSpeech(argument, locale),
          true,
        );
        continue;
      }
      const symbol = words.symbols[name];
      if (symbol) {
        const operand =
          /^(?:alpha|beta|gamma|Gamma|delta|Delta|epsilon|varepsilon|theta|lambda|mu|pi|Pi|rho|sigma|Sigma|tau|phi|varphi|omega|Omega|infty|circ|degree|%)$/.test(
            name,
          );
        push(symbol, operand);
        continue;
      }
      // An unknown command reads as its name (`\cdots` → "cdots" is
      // rare; the name is still better than a backslash).
      if (/^[A-Za-z]+$/.test(name)) push(name, true);
      continue;
    }
    if (char === "^") {
      cursor.index += 1;
      const exponent = readArgument(cursor).trim();
      if (exponent === "2") parts.push(words.squared);
      else if (exponent === "3") parts.push(words.cubed);
      else if (exponent === "\\circ" || exponent === "\\degree")
        parts.push(words.degrees);
      else parts.push(words.power(mathToSpeech(exponent, locale)));
      expectOperand = false;
      continue;
    }
    if (char === "_") {
      cursor.index += 1;
      parts.push(words.sub(mathToSpeech(readArgument(cursor), locale)));
      expectOperand = false;
      continue;
    }
    if (char === "{") {
      push(mathToSpeech(readGroup(cursor), locale), true);
      continue;
    }
    if (char === "}" || char === "(" || char === ")" || char === "[") {
      cursor.index += 1;
      if (char === "(" || char === "[") expectOperand = true;
      continue;
    }
    if (char === "]" || char === "|" || char === "&") {
      cursor.index += 1;
      continue;
    }
    if (char === "!") {
      cursor.index += 1;
      parts.push(words.factorial);
      expectOperand = false;
      continue;
    }
    if (char === "-" && expectOperand) {
      cursor.index += 1;
      parts.push(words.negative);
      continue;
    }
    if (char === "<" && source.charAt(cursor.index + 1) === "=") {
      cursor.index += 2;
      push(words.symbols.leq ?? "", false);
      continue;
    }
    if (char === ">" && source.charAt(cursor.index + 1) === "=") {
      cursor.index += 2;
      push(words.symbols.geq ?? "", false);
      continue;
    }
    const operator = words.operators[char];
    if (operator) {
      cursor.index += 1;
      push(operator, char === "π" || char === "∞" || char === "%");
      continue;
    }
    if (char === "²" || char === "³") {
      cursor.index += 1;
      parts.push(char === "²" ? words.squared : words.cubed);
      expectOperand = false;
      continue;
    }
    if (char === "," || char === ";") {
      cursor.index += 1;
      parts.push(char);
      expectOperand = true;
      continue;
    }
    const number = /^\d+(?:[.,]\d+)*/.exec(source.slice(cursor.index));
    if (number) {
      cursor.index += number[0].length;
      push(number[0], true);
      continue;
    }
    // Letters next to each other are a product: "2xy" reads "2 x y".
    if (/[A-Za-z]/.test(char)) {
      cursor.index += 1;
      push(char, true);
      continue;
    }
    cursor.index += 1;
    push(char, true);
  }
  return joinWords(parts).replace(/\s+([,;])/g, "$1");
}

// ---------- Markdown ----------

const uuidPattern =
  "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
const citeToken = new RegExp(
  `\\[\\[cite:${uuidPattern}#p(\\d{1,3})\\]\\]`,
  "g",
);
const artifactToken = /\[\[artifact:[^\]\s]{1,80}@\d{1,6}\]\]/g;
const imageToken = new RegExp(`\\[\\[image:${uuidPattern}\\]\\]`, "g");
const actionToken = new RegExp(`\\[\\[action:${uuidPattern}\\]\\]`, "g");
const anyToken = /\[\[(?:cite|artifact|image|action):[^\]]{0,120}\]\]/g;
const bareUUID = new RegExp(`\\b${uuidPattern}\\b`, "g");
const privateUse = /[-]/g;
const unicodeOperators = /[±×÷≤≥≠≈∞π√²³→⇒°]/;

function endSentence(text: string) {
  const trimmed = text.trim();
  if (!trimmed) return "";
  return /[.!?…:;,]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

/** Plain-text symbols that read badly in any voice. */
function readUnicodeMath(text: string, words: Words) {
  if (!unicodeOperators.test(text)) return text;
  return text
    .replace(
      /√\s*\(([^()]*)\)/g,
      (_, value: string) => ` ${words.sqrt(value.trim())} `,
    )
    .replace(
      /√\s*([\p{L}\p{N}]+)/gu,
      (_, value: string) => ` ${words.sqrt(value)} `,
    )
    .replace(/²/g, ` ${words.squared}`)
    .replace(/³/g, ` ${words.cubed}`)
    .replace(/°/g, ` ${words.degrees}`)
    .replace(/[±×÷≤≥≠≈∞π]/g, (char) => ` ${words.operators[char] ?? char} `)
    .replace(/[→]/g, ` ${words.symbols.to ?? ""} `)
    .replace(/[⇒]/g, ` ${words.symbols.Rightarrow ?? ""} `);
}

function readInline(text: string, locale: LavieSpeechLocale, words: Words) {
  let out = text;
  // Math first: its `*`, `_` and `^` must not be taken for Markdown.
  out = out.replace(
    /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g,
    (_, a, b) => ` ${mathToSpeech(String(a ?? b ?? ""), locale)} `,
  );
  out = out.replace(
    /\\\((.+?)\\\)/g,
    (_, math: string) => ` ${mathToSpeech(math, locale)} `,
  );
  out = out.replace(
    /(^|[^\\$\w])\$(?!\s)([^$\n]+?)(?<![\s\\])\$(?![\d$])/g,
    (_, before: string, math: string) =>
      `${before} ${mathToSpeech(math, locale)} `,
  );
  // Images read their description, links their label, URLs a short word.
  out = out.replace(/!\[([^\]]*)\]\([^)]*\)/g, (_, alt: string) =>
    alt.trim() ? alt : words.image,
  );
  out = out.replace(/\[([^\]]+)\]\((?:[^()]|\([^)]*\))*\)/g, "$1");
  out = out.replace(/<(?:https?|mailto):[^>\s]+>/gi, words.link);
  out = out.replace(/\bhttps?:\/\/[^\s<>)\]]+/gi, words.link);
  // HTML tags (raw HTML is shown as text in Lavie; it is not read).
  out = out.replace(/<\/?[A-Za-z][^>]{0,200}>/g, " ");
  // Inline code: its text, without the backticks.
  out = out.replace(/`+([^`]+)`+/g, "$1");
  // Emphasis and strike-through markers.
  out = out
    .replace(/(\*\*|__)(?=\S)([\s\S]+?)(?<=\S)\1/g, "$2")
    .replace(/~~(?=\S)([\s\S]+?)(?<=\S)~~/g, "$1")
    .replace(/(^|[^\w*])\*(?=\S)([^*\n]+?)(?<=\S)\*(?!\w)/g, "$1$2")
    .replace(/(^|[^\w])_(?=\S)([^_\n]+?)(?<=\S)_(?!\w)/g, "$1$2");
  out = readUnicodeMath(out, words);
  // Stray Markdown characters that would otherwise be spelled out.
  out = out.replace(/[*#~|>`]+/g, " ").replace(/(^|\s)_+(?=\s|$)/g, " ");
  return out.replace(/\s+/g, " ").trim();
}

function tableRow(line: string) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim())
    .filter(Boolean);
}

const tableSeparator = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/;

/**
 * A Lavie answer as plain sentences for speech, in the reading language.
 * Empty when nothing is left to read.
 */
export function normalizeForSpeech(
  source: string,
  locale: LavieSpeechLocale,
): string {
  const words = wordsFor(locale);
  let text = source.replace(/\r\n?/g, "\n").replace(privateUse, "");
  // Raw artifact blocks (never saved this way, but never read either).
  text = text.replace(
    /<lavie-artifact\b[^>]*>[\s\S]*?(?:<\/lavie-artifact>|$)/gi,
    `\n${words.attachment}.\n`,
  );
  text = text.replace(
    citeToken,
    (_, page: string) => ` (${words.citePage(String(Number(page)))}) `,
  );
  text = text.replace(artifactToken, `\n${words.attachment}.\n`);
  text = text.replace(imageToken, `\n${words.generatedImage}.\n`);
  text = text.replace(actionToken, `\n${words.actionProposal}.\n`);
  text = text.replace(anyToken, " ");
  text = text.replace(bareUUID, " ");

  const sentences: string[] = [];
  const lines = text.split("\n");
  let fence: { marker: string; language: string } | null = null;
  let display: { close: string; body: string[] } | null = null;
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length === 0) return;
    const spoken = readInline(paragraph.join(" "), locale, words);
    paragraph = [];
    const sentence = endSentence(spoken);
    if (sentence) sentences.push(sentence);
  };

  for (const raw of lines) {
    const line = raw.replace(/\t/g, "    ");
    if (fence) {
      if (line.trim().startsWith(fence.marker)) fence = null;
      continue;
    }
    if (display) {
      const end = line.indexOf(display.close);
      if (end >= 0) {
        display.body.push(line.slice(0, end));
        const math = mathToSpeech(display.body.join(" "), locale);
        if (math) sentences.push(endSentence(math));
        display = null;
        const rest = line.slice(end + 2).trim();
        if (rest) paragraph.push(rest);
      } else {
        display.body.push(line);
      }
      continue;
    }
    const opening = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if (opening) {
      flush();
      const language = languageName(opening[2] ?? "");
      sentences.push(language ? words.codeIn(language) : words.code);
      fence = { marker: (opening[1] ?? "```").slice(0, 3), language };
      continue;
    }
    const trimmed = line.trim();
    // Display math: $$…$$ or \[…\], on one line or several.
    const displayOpen = /^(\$\$|\\\[)/.exec(trimmed);
    if (displayOpen) {
      flush();
      const close = displayOpen[1] === "$$" ? "$$" : "\\]";
      const after = trimmed.slice(2);
      const end = after.indexOf(close);
      if (end >= 0) {
        const math = mathToSpeech(after.slice(0, end), locale);
        if (math) sentences.push(endSentence(math));
        const rest = after.slice(end + 2).trim();
        if (rest) paragraph.push(rest);
      } else {
        display = { close, body: [after] };
      }
      continue;
    }
    if (!trimmed) {
      flush();
      continue;
    }
    // Horizontal rules.
    if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) {
      flush();
      continue;
    }
    // Tables: the separator goes, each row reads its cells.
    if (
      trimmed.startsWith("|") ||
      (trimmed.includes("|") && tableSeparator.test(trimmed))
    ) {
      flush();
      if (tableSeparator.test(trimmed)) continue;
      const cells = tableRow(trimmed).map((cell) =>
        readInline(cell, locale, words),
      );
      const row = cells.filter(Boolean).join(", ");
      if (row) sentences.push(endSentence(row));
      continue;
    }
    // Headings and list items are sentences of their own.
    const heading = /^#{1,6}\s+(.*?)\s*#*$/.exec(trimmed);
    if (heading) {
      flush();
      const spoken = readInline(heading[1] ?? "", locale, words);
      if (spoken) sentences.push(endSentence(spoken));
      continue;
    }
    const quote = /^(?:>\s?)+(.*)$/.exec(trimmed);
    const content = quote ? (quote[1] ?? "") : trimmed;
    const item = /^(?:[-*+]|\d{1,3}[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/.exec(
      content,
    );
    if (item) {
      flush();
      const ordered = /^\d{1,3}[.)]/.exec(content);
      const spoken = readInline(item[1] ?? "", locale, words);
      if (spoken)
        sentences.push(
          endSentence(
            ordered ? `${ordered[0].replace(")", ".")} ${spoken}` : spoken,
          ),
        );
      continue;
    }
    paragraph.push(content);
  }
  flush();
  return sentences
    .join(" ")
    .replace(/\(\s*\)/g, " ")
    .replace(/\s+([,.;:!?…])/g, "$1")
    .replace(/([.!?…])\1+/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------- Chunks ----------

const encoder = new TextEncoder();

export function utf8Length(text: string) {
  return encoder.encode(text).length;
}

/** The longest prefix of `text` within `maxBytes` UTF-8 bytes (whole code points). */
export function truncateUtf8(text: string, maxBytes: number) {
  if (utf8Length(text) <= maxBytes) return text;
  let bytes = 0;
  let out = "";
  for (const char of text) {
    const size = utf8Length(char);
    if (bytes + size > maxBytes) break;
    bytes += size;
    out += char;
  }
  return out;
}

function splitLong(sentence: string, maxBytes: number) {
  const pieces: string[] = [];
  let current = "";
  for (const word of sentence.split(/\s+/)) {
    if (!word) continue;
    const candidate = current ? `${current} ${word}` : word;
    if (utf8Length(candidate) <= maxBytes) {
      current = candidate;
      continue;
    }
    if (current) pieces.push(current);
    let rest = word;
    while (utf8Length(rest) > maxBytes) {
      const head = truncateUtf8(rest, maxBytes);
      pieces.push(head);
      rest = rest.slice(head.length);
    }
    current = rest;
  }
  if (current) pieces.push(current);
  return pieces;
}

/**
 * `text` cut at sentence boundaries into pieces of at most `maxBytes` UTF-8
 * bytes each. A sentence longer than that is cut between words.
 */
export function speechChunks(text: string, maxBytes = 4000): string[] {
  const limit = Math.max(16, Math.floor(maxBytes));
  const sentences = text
    .split(/(?<=[.!?…;:])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (utf8Length(candidate) <= limit) {
      current = candidate;
      continue;
    }
    if (current) chunks.push(current);
    if (utf8Length(sentence) <= limit) {
      current = sentence;
      continue;
    }
    const pieces = splitLong(sentence, limit);
    current = pieces.pop() ?? "";
    chunks.push(...pieces);
  }
  if (current) chunks.push(current);
  return chunks;
}
