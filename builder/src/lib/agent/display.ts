import { PROJECT_CONTEXT_MARKER } from "./system-prompt";

/** What the owner sees in the chat. Derived from the stored API conversation; never contains thinking. */
export type ChatItem =
  | { id: string; kind: "user"; text: string; at: string }
  | { id: string; kind: "assistant"; text: string; at: string }
  | { id: string; kind: "activity"; label: string; detail: string | null; status: "working" | "done" | "problem"; at: string };

type Row = { seq: number; role: string; content: unknown; createdAt: Date };
type Block = { type: string; [k: string]: unknown };

function activityLabel(name: string, input: Record<string, unknown>, ok: boolean | null): { label: string; detail: string | null } {
  const path = typeof input.path === "string" ? input.path : null;
  switch (name) {
    case "list_files":
      return { label: "Looked through your site", detail: null };
    case "read_file":
      return { label: "Read part of your site", detail: path };
    case "write_file":
    case "edit_file":
      return { label: ok === false ? "Tried to change part of your site" : "Changed part of your site", detail: path };
    case "delete_file":
      return { label: "Removed part of your site", detail: path };
    case "run_build":
      return {
        label: ok === null ? "Checking your site works" : ok ? "Checked your site works" : "Found a problem — fixing it",
        detail: null,
      };
    case "get_preview_log":
      return { label: "Checked the preview for errors", detail: null };
    case "list_photos":
      return { label: "Looked at your photos", detail: null };
    default:
      return { label: "Worked on your site", detail: null };
  }
}

export function toChatItems(rows: Row[]): ChatItem[] {
  const results = new Map<string, boolean>(); // tool_use_id → ok
  for (const r of rows) {
    if (r.role !== "user" || !Array.isArray(r.content)) continue;
    for (const b of r.content as Block[]) {
      if (b.type === "tool_result" && typeof b.tool_use_id === "string") results.set(b.tool_use_id, b.is_error !== true);
    }
  }

  const items: ChatItem[] = [];
  for (const r of rows) {
    const at = r.createdAt.toISOString();
    const blocks: Block[] = typeof r.content === "string" ? [{ type: "text", text: r.content }] : Array.isArray(r.content) ? (r.content as Block[]) : [];
    blocks.forEach((b, i) => {
      const id = `${r.seq}:${i}`;
      if (b.type === "text" && typeof b.text === "string") {
        const text = b.text.trim();
        if (!text || text.startsWith(PROJECT_CONTEXT_MARKER)) return;
        items.push({ id, kind: r.role === "user" ? "user" : "assistant", text, at });
      } else if (b.type === "tool_use" && typeof b.name === "string") {
        const ok = typeof b.id === "string" && results.has(b.id) ? results.get(b.id)! : null;
        const { label, detail } = activityLabel(b.name, (b.input ?? {}) as Record<string, unknown>, ok);
        items.push({ id, kind: "activity", label, detail, status: ok === null ? "working" : ok ? "done" : "problem", at });
      }
    });
  }
  return items;
}
