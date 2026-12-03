"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { ChatPanel } from "./chat-panel";
import { PreviewPanel } from "./preview-panel";
import { useProject } from "@/components/projects/project-shell";

/** Build tab: chat with the AI on the left, live preview on the right (tabs on phones). */
export function ProjectWorkspace() {
  const { project } = useProject();
  const [mobileTab, setMobileTab] = useState<"chat" | "preview">("chat");
  // Bumped when an AI request finishes so the preview reloads with the new version.
  const [previewVersion, setPreviewVersion] = useState(0);
  const [aiWorking, setAiWorking] = useState(false);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1 lg:hidden" role="tablist" aria-label="Workspace view">
        {(["chat", "preview"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={mobileTab === t}
            onClick={() => setMobileTab(t)}
            className={cn("rounded px-3 py-2 text-sm font-medium", mobileTab === t ? "bg-background shadow-sm" : "text-muted-foreground")}
          >
            {t === "chat" ? "Chat" : "Preview"}
          </button>
        ))}
      </div>
      <div className="grid gap-4 lg:h-[calc(100vh-15rem)] lg:min-h-[560px] lg:grid-cols-[minmax(340px,2fr)_3fr]">
        <div className={cn("min-h-0", mobileTab !== "chat" && "hidden lg:block")}>
          <ChatPanel
            projectId={project.id}
            template={project.template}
            onRunFinished={() => setPreviewVersion((v) => v + 1)}
            onWorkingChange={setAiWorking}
          />
        </div>
        <div className={cn("min-h-0", mobileTab !== "preview" && "hidden lg:block")}>
          <PreviewPanel projectId={project.id} version={previewVersion} aiWorking={aiWorking} />
        </div>
      </div>
    </div>
  );
}
