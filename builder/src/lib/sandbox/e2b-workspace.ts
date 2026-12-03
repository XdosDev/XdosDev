import "server-only";
import { CommandExitError, FileType, NotFoundError, type Sandbox } from "e2b";
import { SANDBOX } from "@/config/ai";
import { isHiddenPath } from "@/lib/agent/paths";
import type { ProjectWorkspace, WorkspaceEntry } from "@/lib/agent/workspace";

const abs = (rel: string) => (rel === "." ? SANDBOX.appDir : `${SANDBOX.appDir}/${rel}`);

/** The agent's file and build tools, executed inside the project's own E2B sandbox. */
export class E2BWorkspace implements ProjectWorkspace {
  constructor(private readonly sandbox: Sandbox) {}

  async list(dir: string, depth: number): Promise<WorkspaceEntry[]> {
    let entries;
    try {
      entries = await this.sandbox.files.list(abs(dir), { depth });
    } catch (e) {
      if (e instanceof NotFoundError) return [];
      throw e;
    }
    return entries
      .map((e) => ({
        path: e.path.startsWith(`${SANDBOX.appDir}/`) ? e.path.slice(SANDBOX.appDir.length + 1) : e.path,
        type: e.type === FileType.DIR ? ("dir" as const) : ("file" as const),
        size: e.size,
      }))
      .filter((e) => !e.path.startsWith("/") && !isHiddenPath(e.path))
      .sort((a, b) => a.path.localeCompare(b.path));
  }

  async read(path: string): Promise<string | null> {
    try {
      return await this.sandbox.files.read(abs(path));
    } catch (e) {
      if (e instanceof NotFoundError) return null;
      throw e;
    }
  }

  async write(path: string, content: string): Promise<void> {
    await this.sandbox.files.write(abs(path), content);
  }

  async remove(path: string): Promise<void> {
    await this.sandbox.files.remove(abs(path));
  }

  async runBuild(): Promise<{ exitCode: number; output: string }> {
    try {
      // Apply new migrations to the preview's local D1 first, so products or tables the agent
      // added in migrations/ show up in the running preview (and bad SQL fails the build).
      const r = await this.sandbox.commands.run(SANDBOX.buildCommand, { cwd: SANDBOX.appDir, timeoutMs: SANDBOX.buildTimeoutMs });
      return { exitCode: r.exitCode, output: `${r.stdout}\n${r.stderr}` };
    } catch (e) {
      // Non-zero exit is reported as CommandExitError — that's a failed build, not a sandbox failure.
      if (e instanceof CommandExitError) return { exitCode: e.exitCode, output: `${e.stdout}\n${e.stderr}` };
      throw e;
    }
  }

  async devServerLog(): Promise<string> {
    try {
      return await this.sandbox.files.read(SANDBOX.devLogPath);
    } catch (e) {
      if (e instanceof NotFoundError) return "";
      throw e;
    }
  }
}
