import type { ProjectWorkspace, WorkspaceEntry } from "@/lib/agent/workspace";

/** In-memory ProjectWorkspace for tests: no sandbox, no host filesystem. */
export class MemoryWorkspace implements ProjectWorkspace {
  files = new Map<string, string>();
  builds = 0;
  constructor(
    initial: Record<string, string> = {},
    public buildResult: { exitCode: number; output: string } = { exitCode: 0, output: "built in 1.2s" },
  ) {
    for (const [k, v] of Object.entries(initial)) this.files.set(k, v);
  }
  async list(dir: string): Promise<WorkspaceEntry[]> {
    const prefix = dir === "." ? "" : `${dir}/`;
    return [...this.files.entries()]
      .filter(([p]) => p.startsWith(prefix))
      .map(([p, c]) => ({ path: p, type: "file" as const, size: c.length }));
  }
  async read(p: string) {
    return this.files.get(p) ?? null;
  }
  async write(p: string, content: string) {
    this.files.set(p, content);
  }
  async remove(p: string) {
    this.files.delete(p);
  }
  async runBuild() {
    this.builds++;
    return this.buildResult;
  }
  async devServerLog() {
    return "VITE ready";
  }
}
