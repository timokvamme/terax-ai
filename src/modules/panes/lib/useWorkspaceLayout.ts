import { useCallback, useRef, useState } from "react";
import {
  findLeaf,
  hasLeaf,
  isLeaf,
  leafContaining,
  leafIds,
  leafInDirection,
  leaves,
  mapLeaves,
  removeLeaf as removeLeafNode,
  splitLeaf as splitLeafNode,
  type LayoutLeaf,
  type LayoutNode,
  type LeafId,
  type SplitDir,
} from "./layoutTree";

/** Browsers cap WebGL contexts; one xterm renderer per terminal tab.
 *  Cap leaves (and therefore concurrent active terminals) at this value. */
export const MAX_LEAVES = 8;

export type WorkspaceState = {
  tree: LayoutNode;
  focusedLeafId: LeafId;
  /** Shared id counter used for both leaves and tabs to avoid collisions. */
  nextId: number;
};

export type InitialLayout = {
  tree?: LayoutNode;
  focusedLeafId?: LeafId;
  /** Tab ids that should populate the initial single leaf. */
  initialTabIds?: number[];
  initialActiveTabId?: number | null;
  nextId?: number;
};

function initialState(init: InitialLayout | undefined): WorkspaceState {
  if (init?.tree && init.focusedLeafId !== undefined) {
    return {
      tree: init.tree,
      focusedLeafId: init.focusedLeafId,
      nextId: init.nextId ?? Math.max(1000, init.focusedLeafId + 1),
    };
  }
  const leafId = 1;
  const tabIds = init?.initialTabIds ?? [];
  const activeTabId =
    init?.initialActiveTabId ?? (tabIds.length > 0 ? tabIds[0] : null);
  const tree: LayoutNode = {
    kind: "leaf",
    id: leafId,
    tabIds,
    activeTabId,
  };
  return {
    tree,
    focusedLeafId: leafId,
    nextId: Math.max(2, ...(tabIds.length > 0 ? tabIds : [1])) + 1,
  };
}

export function useWorkspaceLayout(init?: InitialLayout) {
  const [state, setState] = useState<WorkspaceState>(() => initialState(init));
  const stateRef = useRef(state);
  stateRef.current = state;

  /**
   * Pull-and-bump id from the workspace counter. Uses a functional update so
   * concurrent callers in the same render don't collide.
   */
  const nextId = useCallback((): number => {
    const id = stateRef.current.nextId;
    // Bump synchronously via ref + queue the state update so re-renders see it.
    stateRef.current = { ...stateRef.current, nextId: id + 1 };
    setState((s) => ({ ...s, nextId: Math.max(s.nextId, id + 1) }));
    return id;
  }, []);

  /** Replace whole state — used by persistence restore. */
  const replaceState = useCallback((s: WorkspaceState) => {
    setState(s);
  }, []);

  const focusLeaf = useCallback((leafId: LeafId) => {
    setState((s) => {
      if (s.focusedLeafId === leafId) return s;
      if (!hasLeaf(s.tree, leafId)) return s;
      return { ...s, focusedLeafId: leafId };
    });
  }, []);

  const setActiveTab = useCallback((leafId: LeafId, tabId: number) => {
    setState((s) => {
      const leaf = findLeaf(s.tree, leafId);
      if (!leaf) return s;
      if (!leaf.tabIds.includes(tabId)) return s;
      if (leaf.activeTabId === tabId) return s;
      return {
        ...s,
        focusedLeafId: leafId,
        tree: mapLeaves(s.tree, (l) =>
          l.id === leafId ? { ...l, activeTabId: tabId } : l,
        ),
      };
    });
  }, []);

  /** Append a tab to the focused leaf and select it. */
  const appendTabToFocused = useCallback((tabId: number) => {
    setState((s) => {
      const leafId = s.focusedLeafId;
      return {
        ...s,
        tree: mapLeaves(s.tree, (l) =>
          l.id === leafId
            ? { ...l, tabIds: [...l.tabIds, tabId], activeTabId: tabId }
            : l,
        ),
      };
    });
  }, []);

  /** Append a tab to a specific leaf and select it. */
  const appendTabToLeaf = useCallback((leafId: LeafId, tabId: number) => {
    setState((s) => ({
      ...s,
      focusedLeafId: leafId,
      tree: mapLeaves(s.tree, (l) =>
        l.id === leafId
          ? { ...l, tabIds: [...l.tabIds, tabId], activeTabId: tabId }
          : l,
      ),
    }));
  }, []);

  /**
   * Remove a tab from whichever leaf owns it. Picks the next active tab
   * by sibling rules. If the leaf empties out and isn't the sole leaf,
   * collapses it.
   */
  const removeTab = useCallback((tabId: number) => {
    setState((s) => {
      const owner = leafContaining(s.tree, tabId);
      if (!owner) return s;
      const idx = owner.tabIds.indexOf(tabId);
      const remaining = owner.tabIds.filter((id) => id !== tabId);
      const wasActive = owner.activeTabId === tabId;
      const nextActive = wasActive
        ? (remaining[Math.min(idx, remaining.length - 1)] ?? null)
        : owner.activeTabId;
      if (remaining.length > 0) {
        return {
          ...s,
          tree: mapLeaves(s.tree, (l) =>
            l.id === owner.id
              ? { ...l, tabIds: remaining, activeTabId: nextActive }
              : l,
          ),
        };
      }
      // Empty leaf — keep it if it's the only leaf, otherwise collapse.
      const allLeaves = leaves(s.tree);
      if (allLeaves.length === 1) {
        return {
          ...s,
          tree: mapLeaves(s.tree, (l) =>
            l.id === owner.id ? { ...l, tabIds: [], activeTabId: null } : l,
          ),
        };
      }
      const newTree = removeLeafNode(s.tree, owner.id);
      if (!newTree) return s;
      const newFocus =
        s.focusedLeafId === owner.id
          ? leafIds(newTree)[0]
          : s.focusedLeafId;
      return { ...s, tree: newTree, focusedLeafId: newFocus };
    });
  }, []);

  /**
   * Move a tab to a different leaf. If the source leaf empties out and is
   * not the sole leaf, collapse it.
   */
  const moveTab = useCallback((tabId: number, destLeafId: LeafId) => {
    setState((s) => {
      const src = leafContaining(s.tree, tabId);
      if (!src) return s;
      if (src.id === destLeafId) return s;
      if (!hasLeaf(s.tree, destLeafId)) return s;
      const srcRemaining = src.tabIds.filter((id) => id !== tabId);
      const srcNextActive =
        src.activeTabId === tabId
          ? (srcRemaining[0] ?? null)
          : src.activeTabId;
      let newTree: LayoutNode = mapLeaves(s.tree, (l) => {
        if (l.id === src.id) {
          return { ...l, tabIds: srcRemaining, activeTabId: srcNextActive };
        }
        if (l.id === destLeafId) {
          return {
            ...l,
            tabIds: [...l.tabIds, tabId],
            activeTabId: tabId,
          };
        }
        return l;
      });
      if (srcRemaining.length === 0 && leaves(newTree).length > 1) {
        const collapsed = removeLeafNode(newTree, src.id);
        if (collapsed) newTree = collapsed;
      }
      return { ...s, tree: newTree, focusedLeafId: destLeafId };
    });
  }, []);

  /** Split the focused leaf. Returns the new (empty) leaf id, or null
   *  when the workspace cap is reached. */
  const splitFocusedLeaf = useCallback(
    (dir: SplitDir): LeafId | null => {
      let newLeafId: LeafId | null = null;
      setState((s) => {
        if (leaves(s.tree).length >= MAX_LEAVES) return s;
        const splitId = s.nextId;
        const leafId = s.nextId + 1;
        newLeafId = leafId;
        const tree = splitLeafNode(
          s.tree,
          s.focusedLeafId,
          splitId,
          leafId,
          dir,
        );
        return {
          ...s,
          tree,
          focusedLeafId: leafId,
          nextId: s.nextId + 2,
        };
      });
      return newLeafId;
    },
    [],
  );

  const focusInDirection = useCallback(
    (dir: "left" | "right" | "up" | "down") => {
      setState((s) => {
        const next = leafInDirection(s.tree, s.focusedLeafId, dir);
        if (next === null || next === s.focusedLeafId) return s;
        return { ...s, focusedLeafId: next };
      });
    },
    [],
  );

  const focusNextLeaf = useCallback((delta: 1 | -1) => {
    setState((s) => {
      const ids = leafIds(s.tree);
      if (ids.length === 0) return s;
      const idx = ids.indexOf(s.focusedLeafId);
      if (idx < 0) return s;
      const nextIdx = (idx + delta + ids.length) % ids.length;
      return { ...s, focusedLeafId: ids[nextIdx] };
    });
  }, []);

  const allLeafIds = leafIds(state.tree);
  const topLeftLeafId: LeafId | null = allLeafIds[0] ?? null;
  const topRightLeafId: LeafId | null =
    allLeafIds[allLeafIds.length - 1] ?? null;

  const focusedLeaf: LayoutLeaf | null = findLeaf(
    state.tree,
    state.focusedLeafId,
  );

  return {
    state,
    tree: state.tree,
    focusedLeafId: state.focusedLeafId,
    focusedLeaf,
    topLeftLeafId,
    topRightLeafId,
    nextId,
    replaceState,
    focusLeaf,
    setActiveTab,
    appendTabToFocused,
    appendTabToLeaf,
    removeTab,
    moveTab,
    splitFocusedLeaf,
    focusInDirection,
    focusNextLeaf,
  };
}

export { isLeaf };
