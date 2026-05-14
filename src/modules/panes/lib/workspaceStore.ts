import { LazyStore } from "@tauri-apps/plugin-store";
import type { LayoutNode } from "./layoutTree";
import type { Tab } from "@/modules/tabs";

/**
 * Persisted shape — schema-from-the-start `workspaces: Record<name, ...>`
 * so a future named-workspace switch UI can plug in without a migration.
 */
export type PersistedWorkspace = {
  tree: LayoutNode;
  focusedLeafId: number;
  /** Tab objects keyed by id. Live PTYs aren't serialised — restore makes a
   *  fresh terminal session per saved terminal tab. */
  tabs: Tab[];
  nextId: number;
};

export type PersistedState = {
  workspaces: Record<string, PersistedWorkspace>;
  activeWorkspace: string;
};

const STORE_FILE = "terax-workspace.json";
const STORE_KEY = "state";
export const DEFAULT_WORKSPACE = "default";

let storeRef: LazyStore | null = null;
function store(): LazyStore {
  if (!storeRef) storeRef = new LazyStore(STORE_FILE);
  return storeRef;
}

export async function loadWorkspaceState(): Promise<PersistedState | null> {
  try {
    const v = await store().get<PersistedState>(STORE_KEY);
    return v ?? null;
  } catch {
    return null;
  }
}

export async function saveWorkspaceState(state: PersistedState): Promise<void> {
  try {
    await store().set(STORE_KEY, state);
    await store().save();
  } catch {
    // Persistence is best-effort; transient store failures shouldn't crash
    // the workspace.
  }
}
