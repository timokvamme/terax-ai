import { LazyStore } from "@tauri-apps/plugin-store";

export type WorkspaceState = {
  projectRoots: string[];
};

export type WorkspaceFile = {
  workspaces: Record<string, WorkspaceState>;
  activeWorkspace: string;
};

const STORE_PATH = "terax-workspace.json";
const KEY_WORKSPACES = "workspaces";
const KEY_ACTIVE = "activeWorkspace";
export const DEFAULT_WORKSPACE = "default";

const store = new LazyStore(STORE_PATH, { defaults: {}, autoSave: 200 });

function canonical(path: string): string {
  return path.replace(/\\/g, "/").replace(/\/+$/, "");
}

function emptyWorkspaces(): Record<string, WorkspaceState> {
  return { [DEFAULT_WORKSPACE]: { projectRoots: [] } };
}

export async function loadWorkspaceFile(): Promise<WorkspaceFile> {
  const entries = await store.entries();
  let workspaces: Record<string, WorkspaceState> | undefined;
  let activeWorkspace: string | undefined;
  for (const [k, v] of entries) {
    if (k === KEY_WORKSPACES)
      workspaces = v as Record<string, WorkspaceState>;
    else if (k === KEY_ACTIVE) activeWorkspace = v as string;
  }
  const w = workspaces && Object.keys(workspaces).length > 0
    ? workspaces
    : emptyWorkspaces();
  const active = activeWorkspace && w[activeWorkspace]
    ? activeWorkspace
    : DEFAULT_WORKSPACE;
  if (!w[active]) w[active] = { projectRoots: [] };
  return { workspaces: w, activeWorkspace: active };
}

export async function saveProjectRoots(
  workspace: string,
  roots: string[],
): Promise<void> {
  const file = await loadWorkspaceFile();
  file.workspaces[workspace] = {
    ...(file.workspaces[workspace] ?? { projectRoots: [] }),
    projectRoots: roots.map(canonical),
  };
  await store.set(KEY_WORKSPACES, file.workspaces);
  await store.set(KEY_ACTIVE, file.activeWorkspace);
  await store.save();
}

export function canonicalRoot(path: string): string {
  return canonical(path);
}
