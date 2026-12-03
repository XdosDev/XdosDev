import { describe, expect, it } from "vitest";
import { toChatItems } from "@/lib/agent/display";
import { projectContextBlock } from "@/lib/agent/system-prompt";

const at = new Date("2026-12-03T10:00:00Z");

describe("toChatItems", () => {
  it("hides the project context block and thinking, pairs tool calls with results", () => {
    const items = toChatItems([
      {
        seq: 1,
        role: "user",
        createdAt: at,
        content: [
          { type: "text", text: projectContextBlock({ name: "Ada Fabrics", template: "SHOP", description: null, address: "ada.xdosdev.com" }) },
          { type: "text", text: "Add my products" },
        ],
      },
      {
        seq: 2,
        role: "assistant",
        createdAt: at,
        content: [
          { type: "thinking", thinking: "secret reasoning", signature: "x" },
          { type: "tool_use", id: "t1", name: "edit_file", input: { path: "src/App.tsx" } },
          { type: "tool_use", id: "t2", name: "run_build", input: {} },
        ],
      },
      {
        seq: 3,
        role: "user",
        createdAt: at,
        content: [
          { type: "tool_result", tool_use_id: "t1", content: "Edited" },
          { type: "tool_result", tool_use_id: "t2", content: "Build FAILED", is_error: true },
        ],
      },
      { seq: 4, role: "assistant", createdAt: at, content: [{ type: "tool_use", id: "t3", name: "run_build", input: {} }] },
      { seq: 5, role: "assistant", createdAt: at, content: [{ type: "text", text: "Your products are on the home page." }] },
    ]);

    expect(items.map((i) => (i.kind === "activity" ? `${i.label}:${i.status}` : `${i.kind}:${i.text}`))).toEqual([
      "user:Add my products",
      "Changed part of your site:done",
      "Found a problem — fixing it:problem",
      "Checking your site works:working",
      "assistant:Your products are on the home page.",
    ]);
    expect(JSON.stringify(items)).not.toContain("secret reasoning");
  });
});
