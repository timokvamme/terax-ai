import { useCallback, useRef, useState } from "react";

/**
 * Tab-object registry.
 *
 * Owns tab *objects* keyed by id. Tab → leaf assignment (which leaf displays
 * which tabs, which one is active, focused leaf) is owned by
 * `useWorkspaceLayout` in `@/modules/panes`. This file is intentionally
 * decoupled from the pane tree.
 *
 * Each TerminalTab `id` doubles as the PTY session id — `useTerminalSession`
 * keys spawn/dispose off the tab id.
 */

export type TerminalTab = {
  id: number;
  kind: "terminal";
  title: string;
  cwd?: string;
};

export type EditorTab = {
  id: number;
  kind: "editor";
  title: string;
  path: string;
  dirty: boolean;
  /**
   * True while the tab is in the transient "preview" state — opened by a
   * single-click in the explorer and not yet pinned by the user. A preview
   * tab is replaced by the next single-click rather than accumulating.
   */
  preview: boolean;
};

export type PreviewTab = {
  id: number;
  kind: "preview";
  title: string;
  url: string;
};

export type AiDiffStatus = "pending" | "approved" | "rejected";

export type AiDiffTab = {
  id: number;
  kind: "ai-diff";
  title: string;
  path: string;
  /** "" for newly created files. */
  originalContent: string;
  proposedContent: string;
  /** Tool-call approval id used to resolve the AI SDK approval. */
  approvalId: string;
  status: AiDiffStatus;
  isNewFile: boolean;
};

export type Tab = TerminalTab | EditorTab | PreviewTab | AiDiffTab;

export type TabPatch = Partial<{
  title: string;
  cwd: string;
  path: string;
  dirty: boolean;
  url: string;
}>;

function basename(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : path;
}

function titleFromUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.host || url;
  } catch {
    return url || "preview";
  }
}

export type UseTabsInit = {
  /** Initial terminal tabs the registry should hold. */
  initial?: Tab[];
  /** Id reservation source — must be unique across the workspace. */
  reserveId: () => number;
};

export function useTabs({ initial, reserveId }: UseTabsInit) {
  const [tabs, setTabs] = useState<Tab[]>(() => initial ?? []);
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;

  /** Replace whole tab list — used by persistence restore. */
  const replaceTabs = useCallback((next: Tab[]) => {
    setTabs(next);
  }, []);

  /** Create a new terminal tab. Returns the new tab id. */
  const newTerminalTab = useCallback(
    (cwd?: string): number => {
      const id = reserveId();
      setTabs((curr) => [
        ...curr,
        { id, kind: "terminal", title: "shell", cwd },
      ]);
      return id;
    },
    [reserveId],
  );

  /**
   * Open a file in an editor tab.
   *
   * `pin = true` → persistent open; if a preview slot held the path it is
   * promoted. `pin = false` → VSCode-style preview slot reuse.
   * Returns { tabId, created } so callers can decide whether to insert
   * the tab into a leaf.
   */
  const openFileTab = useCallback(
    (
      path: string,
      pin = true,
    ): { tabId: number; created: boolean } => {
      const curr = tabsRef.current;
      if (pin) {
        const existing = curr.find(
          (t) => t.kind === "editor" && t.path === path,
        );
        if (existing) {
          if ((existing as EditorTab).preview) {
            setTabs((c) =>
              c.map((t) =>
                t.id === existing.id ? { ...t, preview: false } : t,
              ),
            );
          }
          return { tabId: existing.id, created: false };
        }
        const id = reserveId();
        setTabs((c) => [
          ...c,
          {
            id,
            kind: "editor",
            title: basename(path),
            path,
            dirty: false,
            preview: false,
          },
        ]);
        return { tabId: id, created: true };
      }
      // Preview path: persistent tab for this path takes priority.
      const persistent = curr.find(
        (t) =>
          t.kind === "editor" && t.path === path && !(t as EditorTab).preview,
      );
      if (persistent) return { tabId: persistent.id, created: false };
      const existingPreview = curr.find(
        (t) =>
          t.kind === "editor" && t.path === path && (t as EditorTab).preview,
      );
      if (existingPreview) {
        return { tabId: existingPreview.id, created: false };
      }
      const previewIdx = curr.findIndex(
        (t) => t.kind === "editor" && (t as EditorTab).preview,
      );
      const id = reserveId();
      const tab: EditorTab = {
        id,
        kind: "editor",
        title: basename(path),
        path,
        dirty: false,
        preview: true,
      };
      if (previewIdx === -1) {
        setTabs((c) => [...c, tab]);
        return { tabId: id, created: true };
      }
      // Replacing a preview slot — reuse its id space but its tab object
      // changes. Note: replaces the *object* in-place; the leaf already
      // contains its id so we don't return `created: true` for it.
      const replacedOldId = (curr[previewIdx] as EditorTab).id;
      setTabs((c) => {
        const next = [...c];
        next[previewIdx] = tab;
        return next;
      });
      return { tabId: id, created: replacedOldId !== id };
    },
    [reserveId],
  );

  /**
   * Promote a preview tab to persistent. Called on double-click of the tab
   * title. Dirty edits also auto-promote (see `updateTab`).
   */
  const pinTab = useCallback((id: number) => {
    setTabs((curr) =>
      curr.map((t) =>
        t.id === id && t.kind === "editor" ? { ...t, preview: false } : t,
      ),
    );
  }, []);

  const openAiDiffTab = useCallback(
    (input: {
      path: string;
      originalContent: string;
      proposedContent: string;
      approvalId: string;
      isNewFile: boolean;
    }): { tabId: number; created: boolean } => {
      const existing = tabsRef.current.find(
        (t) => t.kind === "ai-diff" && t.approvalId === input.approvalId,
      );
      if (existing) return { tabId: existing.id, created: false };
      const id = reserveId();
      const title = `${basename(input.path)} (AI diff)`;
      setTabs((c) => [
        ...c,
        {
          id,
          kind: "ai-diff",
          title,
          path: input.path,
          originalContent: input.originalContent,
          proposedContent: input.proposedContent,
          approvalId: input.approvalId,
          status: "pending",
          isNewFile: input.isNewFile,
        },
      ]);
      return { tabId: id, created: true };
    },
    [reserveId],
  );

  const setAiDiffStatus = useCallback(
    (approvalId: string, status: AiDiffStatus) => {
      setTabs((curr) =>
        curr.map((t) =>
          t.kind === "ai-diff" && t.approvalId === approvalId
            ? { ...t, status }
            : t,
        ),
      );
    },
    [],
  );

  const newPreviewTab = useCallback(
    (url: string): number => {
      const id = reserveId();
      setTabs((c) => [
        ...c,
        { id, kind: "preview", title: titleFromUrl(url), url },
      ]);
      return id;
    },
    [reserveId],
  );

  /** Remove a tab from the registry. Does not touch the layout — callers must
   *  invoke `useWorkspaceLayout.removeTab` to detach it from its leaf. */
  const removeTab = useCallback((id: number) => {
    setTabs((curr) => curr.filter((t) => t.id !== id));
  }, []);

  const updateTab = useCallback((id: number, patch: TabPatch) => {
    setTabs((t) =>
      t.map((x) => {
        if (x.id !== id) return x;
        if (x.kind === "terminal") {
          return {
            ...x,
            ...(patch.title !== undefined && { title: patch.title }),
            ...(patch.cwd !== undefined && { cwd: patch.cwd }),
          };
        }
        if (x.kind === "preview") {
          return {
            ...x,
            ...(patch.title !== undefined && { title: patch.title }),
            ...(patch.url !== undefined && {
              url: patch.url,
              title: patch.title ?? titleFromUrl(patch.url),
            }),
          };
        }
        if (x.kind === "ai-diff") return x;
        // editor — auto-promote from preview on first dirty edit.
        const autoPin =
          patch.dirty === true && (x as EditorTab).preview
            ? { preview: false }
            : {};
        return {
          ...x,
          ...autoPin,
          ...(patch.title !== undefined && { title: patch.title }),
          ...(patch.dirty !== undefined && { dirty: patch.dirty }),
          ...(patch.path !== undefined && { path: patch.path }),
        };
      }),
    );
  }, []);

  return {
    tabs,
    tabsRef,
    replaceTabs,
    newTerminalTab,
    openFileTab,
    pinTab,
    newPreviewTab,
    openAiDiffTab,
    setAiDiffStatus,
    removeTab,
    updateTab,
  };
}
