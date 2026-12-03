import type { LavieArtifactType } from "@tutorhub/api-client";
import {
  AppWindow,
  Atom,
  FileCode,
  FileText,
  ListChecks,
  Shapes,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { useI18n } from "../../app/i18n";

export const lavieArtifactIcons: Readonly<
  Record<LavieArtifactType, LucideIcon>
> = {
  html: AppWindow,
  react: Atom,
  svg: Shapes,
  mermaid: Workflow,
  markdown: FileText,
  code: FileCode,
  quiz: ListChecks,
};

const languageNames: Readonly<Record<string, string>> = {
  bash: "Bash",
  c: "C",
  cpp: "C++",
  csharp: "C#",
  css: "CSS",
  csv: "CSV",
  go: "Go",
  html: "HTML",
  java: "Java",
  javascript: "JavaScript",
  js: "JavaScript",
  json: "JSON",
  kotlin: "Kotlin",
  php: "PHP",
  py: "Python",
  python: "Python",
  python3: "Python",
  r: "R",
  ruby: "Ruby",
  rust: "Rust",
  sh: "Shell",
  sql: "SQL",
  sqlite: "SQL",
  swift: "Swift",
  ts: "TypeScript",
  tsv: "TSV",
  typescript: "TypeScript",
  yaml: "YAML",
};

export function lavieLanguageName(language: string | undefined) {
  const value = (language ?? "").trim();
  if (!value) return "";
  return languageNames[value.toLowerCase()] ?? value;
}

/** `HTML`, `React`, `SVG`, `Sơ đồ Mermaid`, `Tài liệu`, `Mã …`, `Bài trắc nghiệm`. */
export function useLavieArtifactTypeLabel() {
  const { t } = useI18n();
  return (type: LavieArtifactType, language?: string) => {
    switch (type) {
      case "html":
        return "HTML";
      case "react":
        return "React";
      case "svg":
        return "SVG";
      case "mermaid":
        return t("lavie.artifactTypeMermaid");
      case "markdown":
        return t("lavie.artifactTypeMarkdown");
      case "quiz":
        return t("lavie.artifactTypeQuiz");
      case "code": {
        const name = lavieLanguageName(language);
        return name
          ? t("lavie.artifactTypeCode", { language: name })
          : t("lavie.artifactTypeCodePlain");
      }
    }
  };
}
