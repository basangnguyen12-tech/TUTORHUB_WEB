import type { CodeFileLanguage } from "../classroom-tools/codeLanguages";

/**
 * MSG-TEAMS-CODE-ZALO-MENU-01: the Microsoft Teams code block language list.
 * `fence` is the tag written after the opening backticks (Plain Text writes
 * none); `aliases` are other tags read back as the same language; and
 * `highlight` names the chat tokenizer (`chatCodeHighlight.ts`) when one
 * exists. Only a type is imported from the classroom tools, so this table
 * adds no classroom code to the Messages bundle.
 */
export interface ChatCodeLanguage {
  readonly aliases: readonly string[];
  readonly fence: string;
  readonly highlight: CodeFileLanguage | null;
  readonly id: string;
  readonly label: string;
}

export const CHAT_CODE_LANGUAGES: readonly ChatCodeLanguage[] = [
  {
    aliases: ["text", "txt", "plain", "plaintext"],
    fence: "",
    highlight: null,
    id: "plaintext",
    label: "Plain Text",
  },
  {
    aliases: ["sh", "shell", "zsh", "console"],
    fence: "bash",
    highlight: null,
    id: "bash",
    label: "Bash",
  },
  { aliases: ["h"], fence: "c", highlight: "c", id: "c", label: "C" },
  {
    aliases: ["c++", "cc", "cxx", "hpp"],
    fence: "cpp",
    highlight: "cpp",
    id: "cpp",
    label: "C++",
  },
  {
    aliases: ["cs", "c#"],
    fence: "csharp",
    highlight: null,
    id: "csharp",
    label: "C#",
  },
  { aliases: [], fence: "css", highlight: "css", id: "css", label: "CSS" },
  { aliases: [], fence: "dart", highlight: null, id: "dart", label: "Dart" },
  {
    aliases: ["docker"],
    fence: "dockerfile",
    highlight: null,
    id: "dockerfile",
    label: "DockerFile",
  },
  {
    aliases: ["bat", "batch", "cmd"],
    fence: "dos",
    highlight: null,
    id: "dos",
    label: "DOS",
  },
  {
    aliases: ["golang"],
    fence: "go",
    highlight: null,
    id: "go",
    label: "Go",
  },
  {
    aliases: ["gql"],
    fence: "graphql",
    highlight: null,
    id: "graphql",
    label: "GraphQL",
  },
  {
    aliases: ["htm"],
    fence: "html",
    highlight: "html",
    id: "html",
    label: "HTML",
  },
  { aliases: [], fence: "java", highlight: "java", id: "java", label: "Java" },
  {
    aliases: ["js", "jsx", "mjs", "cjs", "node"],
    fence: "javascript",
    highlight: "javascript",
    id: "javascript",
    label: "JavaScript",
  },
  { aliases: [], fence: "json", highlight: null, id: "json", label: "JSON" },
  {
    aliases: ["kt", "kts"],
    fence: "kotlin",
    highlight: null,
    id: "kotlin",
    label: "Kotlin",
  },
  {
    aliases: ["md"],
    fence: "markdown",
    highlight: null,
    id: "markdown",
    label: "Markdown",
  },
  { aliases: [], fence: "php", highlight: null, id: "php", label: "PHP" },
  {
    aliases: ["py", "python3"],
    fence: "python",
    highlight: "python",
    id: "python",
    label: "Python",
  },
  {
    aliases: ["rb"],
    fence: "ruby",
    highlight: null,
    id: "ruby",
    label: "Ruby",
  },
  {
    aliases: ["rs"],
    fence: "rust",
    highlight: null,
    id: "rust",
    label: "Rust",
  },
  {
    aliases: ["sqlite", "mysql", "postgresql", "postgres"],
    fence: "sql",
    highlight: "sql",
    id: "sql",
    label: "SQL",
  },
  { aliases: [], fence: "swift", highlight: null, id: "swift", label: "Swift" },
  {
    aliases: ["ts", "tsx"],
    fence: "typescript",
    highlight: "typescript",
    id: "typescript",
    label: "TypeScript",
  },
  {
    aliases: ["svg", "xsd", "xsl"],
    fence: "xml",
    highlight: null,
    id: "xml",
    label: "XML",
  },
  {
    aliases: ["yml"],
    fence: "yaml",
    highlight: null,
    id: "yaml",
    label: "YAML",
  },
];

export const PLAIN_TEXT_CODE_LANGUAGE =
  CHAT_CODE_LANGUAGES[0] as ChatCodeLanguage;

const byTag = new Map<string, ChatCodeLanguage>();
for (const language of CHAT_CODE_LANGUAGES) {
  byTag.set(language.fence, language);
  byTag.set(language.id, language);
  for (const alias of language.aliases) byTag.set(alias, language);
}

/** A fence tag as the markup allows it (same shape as `codeFence.ts`). */
const fenceTagPattern = /^[A-Za-z0-9_+#.-]{0,32}$/u;

export function isChatCodeFenceTag(tag: string): boolean {
  return fenceTagPattern.test(tag);
}

/** The Teams language of a fence tag, or `null` for an unknown tag. */
export function chatCodeLanguageForTag(tag: string): ChatCodeLanguage | null {
  return byTag.get(tag.trim().toLowerCase()) ?? null;
}

/** What a code card calls its language: the Teams label or the raw tag. */
export function chatCodeLanguageLabel(tag: string): string {
  return chatCodeLanguageForTag(tag)?.label ?? tag.trim();
}
