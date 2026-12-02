import type { components } from "./generated/schema";

type Schemas = components["schemas"];
type EventData = {
  "run.started": Schemas["LavieEventStarted"];
  "reasoning.status": Schemas["LavieEventReasoning"];
  "text.delta": Schemas["LavieEventText"];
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
          message(data.user_message)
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
          message(data.assistant_message)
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
