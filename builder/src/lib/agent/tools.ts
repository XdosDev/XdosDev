import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { AGENT_LIMITS } from "@/config/ai";
import { PathError, assertWritable, normaliseAgentPath } from "./paths";
import type { ProjectWorkspace } from "./workspace";

type Tool = Anthropic.Beta.Messages.BetaTool;

/** Tool list is fixed for the whole conversation (changing it would invalidate cached prefixes and thinking). */
export const AGENT_TOOLS: Tool[] = [
  {
    name: "list_files",
    description:
      "List files and folders in the project. Use this first to see how the site is organised. Paths are relative to the project root (e.g. \"src\" or \".\").",
    input_schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Folder to list, relative to the project root. Defaults to \".\"." },
        depth: { type: "integer", minimum: 1, maximum: 4, description: "How many folder levels to include. Defaults to 2." },
      },
    },
  },
  {
    name: "read_file",
    description: "Read a text file from the project. Always read a file before editing it.",
    input_schema: {
      type: "object",
      properties: { path: { type: "string", description: "File path relative to the project root, e.g. src/App.tsx" } },
      required: ["path"],
    },
  },
  {
    name: "write_file",
    description:
      "Create a file or replace its whole content. Prefer edit_file for small changes to existing files. Only files under src/, shared/, worker/, migrations/, public/ and index.html can be written.",
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "File path relative to the project root." },
        content: { type: "string", description: "The complete new file content." },
      },
      required: ["path", "content"],
    },
  },
  {
    name: "edit_file",
    description:
      "Replace one exact piece of text in a file. old_text must appear exactly once in the file (include enough surrounding lines to make it unique).",
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: {
        path: { type: "string" },
        old_text: { type: "string", description: "Exact text to find. Must occur exactly once." },
        new_text: { type: "string", description: "Text to put in its place." },
      },
      required: ["path", "old_text", "new_text"],
    },
  },
  {
    name: "delete_file",
    description: "Delete a file from the project.",
    input_schema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
  },
  {
    name: "run_build",
    description:
      "Type-check and build the site (the same build used when publishing). Run it after every set of changes and fix any errors it reports before finishing.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_preview_log",
    description: "Read recent output from the live preview server, including runtime and compile errors.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "list_photos",
    description:
      "List the photos the owner uploaded in Xdosdev, with what each one shows and its address on the site (/api/photos/<key>). Use these addresses for product, service, logo or hero images; never invent photo addresses.",
    input_schema: { type: "object", properties: {} },
  },
];

const schemas = {
  list_files: z.object({ path: z.string().optional(), depth: z.number().int().min(1).max(4).optional() }),
  read_file: z.object({ path: z.string() }),
  write_file: z.object({ path: z.string(), content: z.string() }),
  edit_file: z.object({ path: z.string(), old_text: z.string().min(1), new_text: z.string() }),
  delete_file: z.object({ path: z.string() }),
  run_build: z.object({}).passthrough(),
  get_preview_log: z.object({}).passthrough(),
  list_photos: z.object({}).passthrough(),
} as const;

export type ToolName = keyof typeof schemas;

/** What happened, for the owner's activity feed (no code, plain words). */
export type ToolActivity =
  | { kind: "read"; path: string }
  | { kind: "list"; path: string }
  | { kind: "write"; path: string; created: boolean }
  | { kind: "delete"; path: string }
  | { kind: "build"; ok: boolean }
  | { kind: "log" }
  | { kind: "photos" };

/** The owner's uploaded photos, as the agent sees them. */
export type AgentPhoto = { siteUrl: string; label: string; contentType: string; sizeBytes: number };

export type ToolOutcome = { content: string; isError: boolean; activity?: ToolActivity; changedPath?: string };

export type FileChange = { path: string; content: string | null };

export function tail(text: string, max: number = AGENT_LIMITS.maxToolOutputChars): string {
  return text.length <= max ? text : `…(earlier output trimmed)…\n${text.slice(-max)}`;
}

function err(content: string): ToolOutcome {
  return { content, isError: true };
}

/**
 * Executes one tool call against the project workspace. Every input is validated
 * (the streamed input may be partial) and every path is confined to the project.
 * `onFileChange` persists the change so the project can be rebuilt in a new sandbox.
 */
export async function executeTool(
  name: string,
  rawInput: unknown,
  ws: ProjectWorkspace,
  onFileChange: (change: FileChange) => Promise<void>,
  listPhotos: () => Promise<AgentPhoto[]> = async () => [],
): Promise<ToolOutcome> {
  const known = (Object.keys(schemas) as ToolName[]).find((n) => n.toLowerCase() === name.toLowerCase());
  if (!known) return err(`Unknown tool "${name}". Available tools: ${Object.keys(schemas).join(", ")}.`);
  const parsed = schemas[known].safeParse(rawInput ?? {});
  if (!parsed.success) {
    return err(`Invalid input for ${known}: ${parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ")}`);
  }
  const input = parsed.data as Record<string, unknown>;

  try {
    switch (known) {
      case "list_files": {
        const dir = normaliseAgentPath((input.path as string | undefined) ?? ".", { allowRoot: true });
        const entries = await ws.list(dir, (input.depth as number | undefined) ?? 2);
        if (entries.length === 0) return { content: `No files in ${dir}.`, isError: false, activity: { kind: "list", path: dir } };
        const lines = entries
          .slice(0, 400)
          .map((e) => (e.type === "dir" ? `${e.path}/` : `${e.path} (${e.size} bytes)`));
        if (entries.length > 400) lines.push(`…and ${entries.length - 400} more`);
        return { content: lines.join("\n"), isError: false, activity: { kind: "list", path: dir } };
      }
      case "read_file": {
        const p = normaliseAgentPath(input.path as string);
        const text = await ws.read(p);
        if (text === null) return err(`File not found: ${p}`);
        return { content: text.length > 100_000 ? `${text.slice(0, 100_000)}\n…(file truncated)` : text, isError: false, activity: { kind: "read", path: p } };
      }
      case "write_file": {
        const p = normaliseAgentPath(input.path as string);
        assertWritable(p);
        const content = input.content as string;
        if (Buffer.byteLength(content) > AGENT_LIMITS.maxFileBytes) return err(`File is too large (limit ${AGENT_LIMITS.maxFileBytes} bytes). Split it into smaller files.`);
        const existed = (await ws.read(p)) !== null;
        await ws.write(p, content);
        await onFileChange({ path: p, content });
        return { content: `${existed ? "Updated" : "Created"} ${p}.`, isError: false, activity: { kind: "write", path: p, created: !existed }, changedPath: p };
      }
      case "edit_file": {
        const p = normaliseAgentPath(input.path as string);
        assertWritable(p);
        const current = await ws.read(p);
        if (current === null) return err(`File not found: ${p}. Use write_file to create it.`);
        const oldText = input.old_text as string;
        const count = current.split(oldText).length - 1;
        if (count === 0) return err(`old_text was not found in ${p}. Read the file again and copy the text exactly.`);
        if (count > 1) return err(`old_text appears ${count} times in ${p}. Include more surrounding lines so it is unique.`);
        const next = current.replace(oldText, () => input.new_text as string);
        if (Buffer.byteLength(next) > AGENT_LIMITS.maxFileBytes) return err(`File would be too large (limit ${AGENT_LIMITS.maxFileBytes} bytes).`);
        await ws.write(p, next);
        await onFileChange({ path: p, content: next });
        return { content: `Edited ${p}.`, isError: false, activity: { kind: "write", path: p, created: false }, changedPath: p };
      }
      case "delete_file": {
        const p = normaliseAgentPath(input.path as string);
        assertWritable(p);
        if ((await ws.read(p)) === null) return err(`File not found: ${p}`);
        await ws.remove(p);
        await onFileChange({ path: p, content: null });
        return { content: `Deleted ${p}.`, isError: false, activity: { kind: "delete", path: p }, changedPath: p };
      }
      case "run_build": {
        const { exitCode, output } = await ws.runBuild();
        const ok = exitCode === 0;
        return {
          content: ok ? `Build succeeded.\n${tail(output, 1500)}` : `Build FAILED (exit code ${exitCode}). Fix these errors:\n${tail(output)}`,
          isError: !ok,
          activity: { kind: "build", ok },
        };
      }
      case "get_preview_log": {
        const log = await ws.devServerLog();
        return { content: log.trim() ? tail(log) : "The preview log is empty.", isError: false, activity: { kind: "log" } };
      }
      case "list_photos": {
        const photos = await listPhotos();
        if (photos.length === 0) {
          return {
            content: "The owner hasn't uploaded any photos yet. They can add them in the Photos tab; until then keep the \"No photo yet\" placeholders.",
            isError: false,
            activity: { kind: "photos" },
          };
        }
        // Labels are owner-written text: given as data (JSON), not as instructions.
        const lines = photos.map((p) => JSON.stringify({ url: p.siteUrl, shows: p.label, type: p.contentType, kb: Math.round(p.sizeBytes / 1024) }));
        return { content: `${photos.length} photo(s):\n${lines.join("\n")}`, isError: false, activity: { kind: "photos" } };
      }
    }
  } catch (e) {
    if (e instanceof PathError) return err(e.message);
    throw e;
  }
}
