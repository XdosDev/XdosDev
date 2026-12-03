/**
 * What the agent's tools can do to one project's files. The only production
 * implementation runs inside the project's E2B sandbox (see e2b-workspace.ts):
 * nothing here touches the builder host's filesystem or shell.
 */
export type WorkspaceEntry = { path: string; type: "file" | "dir"; size: number };

export interface ProjectWorkspace {
  /** Lists entries under a directory (relative path, "." for the root), up to `depth` levels. */
  list(dir: string, depth: number): Promise<WorkspaceEntry[]>;
  /** Returns file text, or null if the file doesn't exist. */
  read(path: string): Promise<string | null>;
  write(path: string, content: string): Promise<void>;
  remove(path: string): Promise<void>;
  /** Runs the template's fixed build command and returns its result. */
  runBuild(): Promise<{ exitCode: number; output: string }>;
  /** Recent output of the live preview's dev server. */
  devServerLog(): Promise<string>;
}
