import type { components } from "./generated/schema";

type Schemas = components["schemas"];
type EventData = {
  "run.started": Schemas["LavieEventStarted"];
  "reasoning.status": Schemas["LavieEventReasoning"];
  "text.delta": Schemas["LavieEventText"];
  "artifact.started": Schemas["LavieEventArtifactStarted"];
  "artifact.delta": Schemas["LavieEventArtifactDelta"];
  "artifact.completed": Schemas["LavieEventArtifactCompleted"];
  "thread.updated": Schemas["LavieEventUpdated"];
  "run.completed": Schemas["LavieEventCompleted"];
  "run.error": Schemas["LavieEventError"];
};

export type LavieStreamEvent = {
  [Name in keyof EventData]: { event: Name; data: EventData[Name] };
}[keyof EventData];

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function count(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function mode(value: unknown) {
  return value === "tutor" || value === "solve" || value === "deep";
}

function alias(value: unknown) {
  return value === "fast" || value === "standard" || value === "deep";
}

function optionalText(value: unknown) {
  return value == null || typeof value === "string";
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const attachmentKinds = new Set<string>([
  "image",
  "pdf",
  "pdf_page_image",
  "document",
  "spreadsheet",
  "code",
  "text",
]);
const attachmentStatuses = new Set<string>([
  "pending",
  "ready",
  "attached",
  "rejected",
  "expired",
]);
const attachmentKeys = new Set<string>([
  "id",
  "kind",
  "display_name",
  "media_type",
  "size_bytes",
  "width_px",
  "height_px",
  "page_count",
  "status",
  "version",
]);

function attachment(value: unknown): value is Schemas["LavieAttachment"] {
  return (
    record(value) &&
    Object.keys(value).every((key) => attachmentKeys.has(key)) &&
    typeof value.id === "string" &&
    uuid.test(value.id) &&
    typeof value.kind === "string" &&
    attachmentKinds.has(value.kind) &&
    typeof value.status === "string" &&
    attachmentStatuses.has(value.status) &&
    typeof value.display_name === "string" &&
    value.display_name.length > 0 &&
    [...value.display_name].length <= 255 &&
    typeof value.media_type === "string" &&
    value.media_type.length >= 3 &&
    value.media_type.length <= 127 &&
    count(value.size_bytes) &&
    value.size_bytes >= 1 &&
    value.size_bytes <= (value.kind === "pdf" ? 26214400 : 10485760) &&
    count(value.version) &&
    value.version >= 1 &&
    [value.width_px, value.height_px].every(
      (n) => n === undefined || (count(n) && n >= 1 && n <= 4096),
    ) &&
    (value.page_count === undefined ||
      (count(value.page_count) &&
        value.page_count >= 1 &&
        value.page_count <= 50))
  );
}

function quote(value: unknown): value is Schemas["LavieMessageQuote"] {
  return (
    record(value) &&
    Object.keys(value).length === 4 &&
    typeof value.conversation_id === "string" &&
    uuid.test(value.conversation_id) &&
    typeof value.message_id === "string" &&
    uuid.test(value.message_id) &&
    (value.kind === "text" || value.kind === "code") &&
    typeof value.excerpt === "string" &&
    new TextEncoder().encode(value.excerpt).length <= 16384
  );
}

const artifactTypes = new Set<string>([
  "html",
  "react",
  "svg",
  "mermaid",
  "markdown",
  "code",
  "quiz",
]);
const artifactStartKeys = [
  "artifact_id",
  "key",
  "type",
  "title",
  "version",
  "language",
];
const artifactCompletionKeys = [
  "artifact_id",
  "key",
  "version",
  "bytes",
  "sha256",
  "valid",
];
const artifactSummaryKeys = [
  ...artifactStartKeys,
  "message_id",
  "message_offset",
  "created_at",
  "bytes",
  "sha256",
  "valid",
];

function onlyKeys(data: Record<string, unknown>, keys: readonly string[]) {
  return Object.keys(data).every((key) => keys.includes(key));
}

function artifactIdentity(data: Record<string, unknown>) {
  return (
    typeof data.artifact_id === "string" &&
    uuid.test(data.artifact_id) &&
    typeof data.key === "string" &&
    /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(data.key) &&
    count(data.version) &&
    data.version >= 1 &&
    data.version <= 2147483647
  );
}

function artifactMetadata(data: Record<string, unknown>) {
  return (
    artifactIdentity(data) &&
    typeof data.type === "string" &&
    artifactTypes.has(data.type) &&
    typeof data.title === "string" &&
    data.title.length > 0 &&
    [...data.title].length <= 120 &&
    !/\p{Cc}/u.test(data.title) &&
    (data.language === undefined
      ? data.type !== "code"
      : typeof data.language === "string" &&
        /^[a-z0-9_+.#-]{1,32}$/.test(data.language))
  );
}

function artifactIntegrity(data: Record<string, unknown>) {
  return (
    count(data.bytes) &&
    data.bytes <= 262144 &&
    typeof data.sha256 === "string" &&
    /^[a-f0-9]{64}$/.test(data.sha256) &&
    typeof data.valid === "boolean"
  );
}

function artifactSummary(
  value: unknown,
): value is Schemas["LavieArtifactVersionSummary"] {
  return (
    record(value) &&
    onlyKeys(value, artifactSummaryKeys) &&
    artifactMetadata(value) &&
    artifactIntegrity(value) &&
    typeof value.message_id === "string" &&
    uuid.test(value.message_id) &&
    (value.message_offset === undefined ||
      (count(value.message_offset) && value.message_offset <= 65535)) &&
    typeof value.created_at === "string" &&
    Number.isFinite(Date.parse(value.created_at))
  );
}

function citation(value: unknown): value is Schemas["LavieMessageCitation"] {
  return (
    record(value) &&
    onlyKeys(value, ["file_id", "display_name", "page", "message_offset"]) &&
    typeof value.file_id === "string" &&
    uuid.test(value.file_id) &&
    typeof value.display_name === "string" &&
    value.display_name.length > 0 &&
    count(value.page) &&
    value.page >= 1 &&
    value.page <= 300 &&
    (value.message_offset === undefined ||
      (count(value.message_offset) && value.message_offset <= 65535))
  );
}

// Only terminal assistant messages carry server-verified source references.
// Offsets refer to UTF-8 bytes and may follow multibyte Vietnamese text.
function messageCitations(value: Record<string, unknown>, content: string) {
  if (value.citations === undefined) return true;
  if (!Array.isArray(value.citations)) return false;
  if (!value.citations.length) return true;
  if (
    value.role !== "assistant" ||
    (value.status !== "complete" && value.status !== "interrupted")
  )
    return false;
  const bytes = new TextEncoder().encode(content);
  const decoder = new TextDecoder();
  return value.citations.every((entry: unknown) => {
    if (!citation(entry)) return false;
    if (entry.message_offset === undefined) return true;
    const start = entry.message_offset;
    const prefix = "[[cite:";
    const suffix = `#p${entry.page}]]`;
    const idEnd = prefix.length + entry.file_id.length;
    const token = decoder.decode(
      bytes.subarray(start, start + idEnd + suffix.length),
    );
    return (
      token.startsWith(prefix) &&
      token.slice(prefix.length, idEnd).toLowerCase() ===
        entry.file_id.toLowerCase() &&
      token.slice(idEnd) === suffix
    );
  });
}

function message(value: unknown): value is Schemas["LavieMessage"] {
  return (
    record(value) &&
    typeof value.id === "string" &&
    (typeof value.parent_message_id === "string" ||
      value.parent_message_id === null) &&
    (value.role === "assistant" || value.role === "user") &&
    (value.status === "complete" ||
      value.status === "streaming" ||
      value.status === "interrupted" ||
      value.status === "blocked" ||
      value.status === "failed") &&
    mode(value.mode) &&
    alias(value.model_alias) &&
    typeof value.content === "string" &&
    typeof value.created_at === "string" &&
    Array.isArray(value.sibling_ids) &&
    value.sibling_ids.every((id: unknown) => typeof id === "string") &&
    optionalText(value.reasoning_summary) &&
    optionalText(value.feedback_reason) &&
    (value.attachments === undefined ||
      (Array.isArray(value.attachments) &&
        value.attachments.length <= 12 &&
        value.attachments.every(attachment))) &&
    (value.quote === undefined || quote(value.quote)) &&
    messageCitations(value, value.content) &&
    (value.artifacts === undefined ||
      (Array.isArray(value.artifacts) &&
        value.artifacts.length <= 4 &&
        value.artifacts.every(artifactSummary))) &&
    (value.feedback_rating == null ||
      value.feedback_rating === -1 ||
      value.feedback_rating === 1)
  );
}

function usage(value: unknown): value is Schemas["LavieRunUsage"] {
  return (
    record(value) &&
    count(value.input_tokens) &&
    count(value.cached_input_tokens) &&
    count(value.output_tokens) &&
    count(value.reasoning_tokens) &&
    count(value.cost_micros_usd)
  );
}

const knownNames: ReadonlySet<string> = new Set<keyof EventData>([
  "run.started",
  "reasoning.status",
  "text.delta",
  "artifact.started",
  "artifact.delta",
  "artifact.completed",
  "thread.updated",
  "run.completed",
  "run.error",
]);

function parseEvent(
  name: string,
  payload: string,
): LavieStreamEvent | undefined {
  if (!knownNames.has(name)) return;
  let data: unknown;
  try {
    data = JSON.parse(payload);
  } catch {
    // A parser diagnostic must never include prompt or response contents.
    throw new Error("Invalid Lavie event JSON.");
  }
  if (record(data)) {
    switch (name) {
      case "run.started":
        if (
          typeof data.run_id === "string" &&
          typeof data.thread_id === "string" &&
          typeof data.thread_created === "boolean" &&
          typeof data.assistant_message_id === "string" &&
          mode(data.mode) &&
          alias(data.model_alias) &&
          message(data.user_message) &&
          data.user_message.role === "user"
        )
          return { event: name, data: data as EventData[typeof name] };
        break;
      case "reasoning.status":
        if (
          (data.state === "thinking" || data.state === "done") &&
          count(data.elapsed_ms) &&
          (data.summary_delta === undefined ||
            typeof data.summary_delta === "string")
        )
          return { event: name, data: data as EventData[typeof name] };
        break;
      case "text.delta":
        if (count(data.seq) && typeof data.text === "string")
          return { event: name, data: { seq: data.seq, text: data.text } };
        break;
      case "artifact.started":
        if (onlyKeys(data, artifactStartKeys) && artifactMetadata(data))
          return { event: name, data: data as EventData[typeof name] };
        break;
      case "artifact.delta":
        if (
          onlyKeys(data, ["artifact_id", "seq", "text"]) &&
          typeof data.artifact_id === "string" &&
          uuid.test(data.artifact_id) &&
          count(data.seq) &&
          typeof data.text === "string"
        )
          return {
            event: name,
            data: {
              artifact_id: data.artifact_id,
              seq: data.seq,
              text: data.text,
            },
          };
        break;
      case "artifact.completed":
        if (
          onlyKeys(data, artifactCompletionKeys) &&
          artifactIdentity(data) &&
          artifactIntegrity(data)
        )
          return { event: name, data: data as EventData[typeof name] };
        break;
      case "thread.updated":
        if (
          typeof data.thread_id === "string" &&
          typeof data.title === "string"
        )
          return {
            event: name,
            data: { thread_id: data.thread_id, title: data.title },
          };
        break;
      case "run.completed":
        if (
          (data.status === "complete" ||
            data.status === "interrupted" ||
            data.status === "blocked") &&
          typeof data.finish_reason === "string" &&
          usage(data.usage) &&
          message(data.assistant_message) &&
          data.assistant_message.role === "assistant" &&
          data.assistant_message.status === data.status
        )
          return { event: name, data: data as EventData[typeof name] };
        break;
      case "run.error":
        if (
          typeof data.type === "string" &&
          typeof data.title === "string" &&
          typeof data.code === "string" &&
          typeof data.retryable === "boolean" &&
          (data.retry_after_s === undefined || count(data.retry_after_s))
        )
          return { event: name, data: data as EventData[typeof name] };
        break;
    }
  }
  throw new Error("Invalid Lavie event payload.");
}

// Covers the JSON-escaped maximum stored message and reasoning summary.
const maxFrameLength = 1024 * 1024;

/** Reads lavie.v1 until a terminal frame. A transport EOF alone interrupts the run. */
export async function* readLavieStream(
  stream: ReadableStream<Uint8Array>,
): AsyncGenerator<LavieStreamEvent> {
  const reader = stream.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let partial = "";
  let skipLF = false;
  let name = "";
  let data: string[] = [];
  let frameLength = 0;
  let reachedEOF = false;
  try {
    while (!reachedEOF) {
      const { done, value } = await reader.read();
      reachedEOF = done;
      const chunk = decoder.decode(value, { stream: !done });
      if (!chunk) continue;
      let start = skipLF && chunk[0] === "\n" ? 1 : 0;
      skipLF = false;
      for (let i = start; i < chunk.length; i++) {
        const char = chunk[i];
        if (char !== "\n" && char !== "\r") continue;
        const line = partial + chunk.slice(start, i);
        partial = "";
        if (char === "\r") {
          if (chunk[i + 1] === "\n") i++;
          else if (i + 1 === chunk.length) skipLF = true;
        }
        start = i + 1;
        frameLength += line.length + 1;
        if (frameLength > maxFrameLength)
          throw new Error("Lavie event exceeds its size limit.");
        if (line === "") {
          const event = data.length
            ? parseEvent(name, data.join("\n"))
            : undefined;
          name = "";
          data = [];
          frameLength = 0;
          if (event) {
            yield event;
            if (event.event === "run.completed" || event.event === "run.error")
              return;
          }
        } else if (!line.startsWith(":")) {
          const colon = line.indexOf(":");
          const field = colon < 0 ? line : line.slice(0, colon);
          const fieldValue =
            colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
          if (field === "event") name = fieldValue;
          else if (field === "data") data.push(fieldValue);
        }
      }
      partial += chunk.slice(start);
      if (frameLength + partial.length > maxFrameLength)
        throw new Error("Lavie event exceeds its size limit.");
    }
    throw new Error("Lavie stream ended before a terminal event.");
  } finally {
    try {
      if (!reachedEOF) await reader.cancel();
    } finally {
      reader.releaseLock();
    }
  }
}
