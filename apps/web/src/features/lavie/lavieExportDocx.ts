import {
  AlignmentType,
  Document,
  Footer,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "./lavieDocxRuntime";
import type { Token, Tokens } from "marked";
import { LAVIE_ATTRIBUTION } from "./lavieArtifactExport";
import { isLavieMathToken, lexLavieMarkdown } from "./lavieMarkdownSyntax";
import { quizAnswerText, type LavieQuiz } from "./lavieQuiz";

/**
 * LAVIE-03B: Word export (lazy chunk; `docx`, MIT). Markdown is walked as
 * tokens (never HTML); formulas stay as their TeX text. Every page footer
 * says "Tạo bởi Lavie AI".
 */
interface RunStyle {
  bold?: boolean;
  italics?: boolean;
  strike?: boolean;
  code?: boolean;
}

const headingLevels = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
  HeadingLevel.HEADING_5,
  HeadingLevel.HEADING_6,
] as const;

function run(text: string, style: RunStyle): TextRun {
  return new TextRun({
    text,
    ...(style.bold ? { bold: true } : {}),
    ...(style.italics ? { italics: true } : {}),
    ...(style.strike ? { strike: true } : {}),
    ...(style.code ? { font: "Consolas" } : {}),
  });
}

function inlineRuns(
  tokens: readonly Token[] | undefined,
  style: RunStyle = {},
): TextRun[] {
  const runs: TextRun[] = [];
  for (const token of tokens ?? []) {
    if (isLavieMathToken(token)) {
      runs.push(run(token.text, { ...style, code: true }));
      continue;
    }
    switch (token.type) {
      case "strong":
        runs.push(
          ...inlineRuns((token as Tokens.Strong).tokens, {
            ...style,
            bold: true,
          }),
        );
        break;
      case "em":
        runs.push(
          ...inlineRuns((token as Tokens.Em).tokens, {
            ...style,
            italics: true,
          }),
        );
        break;
      case "del":
        runs.push(
          ...inlineRuns((token as Tokens.Del).tokens, {
            ...style,
            strike: true,
          }),
        );
        break;
      case "codespan":
        runs.push(
          run((token as Tokens.Codespan).text, { ...style, code: true }),
        );
        break;
      case "br":
        runs.push(new TextRun({ text: "", break: 1 }));
        break;
      case "link": {
        const link = token as Tokens.Link;
        runs.push(...inlineRuns(link.tokens, style));
        break;
      }
      case "image":
        runs.push(run(`[${(token as Tokens.Image).text}]`, style));
        break;
      case "text": {
        const text = token as Tokens.Text;
        if (text.tokens?.length) runs.push(...inlineRuns(text.tokens, style));
        else runs.push(run(text.text, style));
        break;
      }
      default:
        if ("text" in token && typeof token.text === "string")
          runs.push(run(token.text, style));
        else runs.push(run(token.raw, style));
    }
  }
  return runs;
}

function blocks(
  tokens: readonly Token[],
  quote = false,
): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  const style: RunStyle = quote ? { italics: true } : {};
  for (const token of tokens) {
    if (isLavieMathToken(token)) {
      out.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [run(token.text, { code: true })],
        }),
      );
      continue;
    }
    switch (token.type) {
      case "heading": {
        const heading = token as Tokens.Heading;
        out.push(
          new Paragraph({
            heading: headingLevels[Math.min(6, Math.max(1, heading.depth)) - 1],
            children: inlineRuns(heading.tokens),
          }),
        );
        break;
      }
      case "paragraph":
        out.push(
          new Paragraph({
            children: inlineRuns((token as Tokens.Paragraph).tokens, style),
            ...(quote ? { indent: { left: 480 } } : {}),
          }),
        );
        break;
      case "list": {
        const list = token as Tokens.List;
        const start = typeof list.start === "number" ? list.start : 1;
        list.items.forEach((item, index) => {
          const marker = list.ordered ? `${start + index}. ` : "• ";
          const inline = item.tokens.flatMap((child) =>
            child.type === "text" || child.type === "paragraph"
              ? inlineRuns((child as Tokens.Text).tokens ?? [child], style)
              : [],
          );
          out.push(
            new Paragraph({
              indent: { left: 360 },
              children: [run(marker, style), ...inline],
            }),
          );
        });
        break;
      }
      case "code":
        for (const line of (token as Tokens.Code).text.split("\n"))
          out.push(
            new Paragraph({ children: [run(line || " ", { code: true })] }),
          );
        break;
      case "blockquote":
        out.push(...blocks((token as Tokens.Blockquote).tokens, true));
        break;
      case "table": {
        const table = token as Tokens.Table;
        const row = (cells: readonly Tokens.TableCell[], header: boolean) =>
          new TableRow({
            tableHeader: header,
            children: cells.map(
              (cell) =>
                new TableCell({
                  children: [
                    new Paragraph({
                      children: inlineRuns(cell.tokens, { bold: header }),
                    }),
                  ],
                }),
            ),
          });
        out.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              row(table.header, true),
              ...table.rows.map((cells) => row(cells, false)),
            ],
          }),
        );
        break;
      }
      case "hr":
        out.push(new Paragraph({ children: [run("———", {})] }));
        break;
      case "space":
        break;
      default:
        if (token.raw.trim())
          out.push(new Paragraph({ children: [run(token.raw.trim(), style)] }));
    }
  }
  return out;
}

function attributionFooter() {
  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({ text: LAVIE_ATTRIBUTION, italics: true, size: 18 }),
        ],
      }),
    ],
  });
}

function pack(title: string, children: (Paragraph | Table)[]) {
  const document = new Document({
    creator: "Lavie AI",
    title,
    description: LAVIE_ATTRIBUTION,
    sections: [
      {
        properties: {
          page: { size: { width: 11906, height: 16838 } }, // A4 in twips
        },
        footers: { default: attributionFooter() },
        children: [
          ...children,
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [new TextRun({ text: LAVIE_ATTRIBUTION, italics: true })],
          }),
        ],
      },
    ],
  });
  return Packer.toBlob(document);
}

export function markdownToDocx(title: string, markdown: string): Promise<Blob> {
  return pack(title, blocks(lexLavieMarkdown(markdown)));
}

export function quizToDocx(quiz: LavieQuiz): Promise<Blob> {
  const children: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [new TextRun(quiz.title)],
    }),
  ];
  if (quiz.description.trim())
    children.push(
      new Paragraph({ children: [new TextRun(quiz.description.trim())] }),
    );
  quiz.questions.forEach((question, index) => {
    children.push(
      new Paragraph({
        spacing: { before: 240 },
        children: [
          new TextRun({ text: `${index + 1}. ${question.prompt}`, bold: true }),
        ],
      }),
    );
    question.options.forEach((option, optionIndex) =>
      children.push(
        new Paragraph({
          indent: { left: 360 },
          children: [
            new TextRun(
              `${String.fromCharCode(65 + optionIndex)}. ${option.text}`,
            ),
          ],
        }),
      ),
    );
    if (question.kind === "short_answer")
      children.push(new Paragraph({ children: [new TextRun("………………………………")] }));
  });
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 360 },
      children: [new TextRun("Đáp án")],
    }),
  );
  quiz.questions.forEach((question, index) => {
    children.push(
      new Paragraph({
        children: [
          new TextRun({ text: `${index + 1}. `, bold: true }),
          new TextRun(quizAnswerText(question)),
          ...(question.explanation.trim()
            ? [
                new TextRun({
                  text: ` — ${question.explanation.trim()}`,
                  italics: true,
                }),
              ]
            : []),
        ],
      }),
    );
  });
  return pack(quiz.title, children);
}
