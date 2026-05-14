/**
 * Workspace pane tree — the top-level split layout for the window.
 * Each leaf owns its own list of tab ids and an active tab id; the
 * tab-object registry (`useTabs`) is keyed by those ids.
 *
 * Distinct from the legacy `modules/terminal/lib/panes.ts` tree which
 * carried per-leaf `cwd` for per-tab terminal splits. The new tree
 * carries tab assignment because the *workspace* is the split, not
 * the terminal tab.
 */

export type LeafId = number;
export type SplitDir = "row" | "col";

export type LayoutLeaf = {
  kind: "leaf";
  id: LeafId;
  tabIds: number[];
  activeTabId: number | null;
};

export type LayoutSplit = {
  kind: "split";
  id: LeafId;
  dir: SplitDir;
  children: LayoutNode[];
};

export type LayoutNode = LayoutLeaf | LayoutSplit;

export function isLeaf(n: LayoutNode): n is LayoutLeaf {
  return n.kind === "leaf";
}

export function leafIds(n: LayoutNode): LeafId[] {
  if (isLeaf(n)) return [n.id];
  return n.children.flatMap(leafIds);
}

export function leaves(n: LayoutNode): LayoutLeaf[] {
  if (isLeaf(n)) return [n];
  return n.children.flatMap(leaves);
}

export function findLeaf(n: LayoutNode, id: LeafId): LayoutLeaf | null {
  if (isLeaf(n)) return n.id === id ? n : null;
  for (const c of n.children) {
    const r = findLeaf(c, id);
    if (r) return r;
  }
  return null;
}

export function leafContaining(n: LayoutNode, tabId: number): LayoutLeaf | null {
  if (isLeaf(n)) return n.tabIds.includes(tabId) ? n : null;
  for (const c of n.children) {
    const r = leafContaining(c, tabId);
    if (r) return r;
  }
  return null;
}

export function mapLeaves(
  n: LayoutNode,
  fn: (leaf: LayoutLeaf) => LayoutLeaf,
): LayoutNode {
  if (isLeaf(n)) return fn(n);
  return { ...n, children: n.children.map((c) => mapLeaves(c, fn)) };
}

/**
 * Split `targetLeafId` along `dir`. The new leaf is empty (no tabs).
 * Returns the updated tree + the new leaf id. If the parent split already
 * runs in `dir`, the new leaf is appended in place to keep the tree shallow.
 */
export function splitLeaf(
  tree: LayoutNode,
  targetId: LeafId,
  newSplitId: LeafId,
  newLeafId: LeafId,
  dir: SplitDir,
): LayoutNode {
  if (tree.kind === "split" && tree.dir === dir) {
    const idx = tree.children.findIndex(
      (c) => c.kind === "leaf" && c.id === targetId,
    );
    if (idx >= 0) {
      const empty: LayoutLeaf = {
        kind: "leaf",
        id: newLeafId,
        tabIds: [],
        activeTabId: null,
      };
      return {
        ...tree,
        children: [
          ...tree.children.slice(0, idx + 1),
          empty,
          ...tree.children.slice(idx + 1),
        ],
      };
    }
  }
  if (isLeaf(tree)) {
    if (tree.id !== targetId) return tree;
    const empty: LayoutLeaf = {
      kind: "leaf",
      id: newLeafId,
      tabIds: [],
      activeTabId: null,
    };
    return {
      kind: "split",
      id: newSplitId,
      dir,
      children: [tree, empty],
    };
  }
  return {
    ...tree,
    children: tree.children.map((c) =>
      splitLeaf(c, targetId, newSplitId, newLeafId, dir),
    ),
  };
}

/**
 * Remove an empty leaf, collapsing single-child splits. Returns `null`
 * when the entire subtree would be gone. Callers MUST refuse to remove
 * leaves that still hold tabs (move tabs first).
 */
export function removeLeaf(
  tree: LayoutNode,
  targetId: LeafId,
): LayoutNode | null {
  if (isLeaf(tree)) return tree.id === targetId ? null : tree;
  const newChildren: LayoutNode[] = [];
  for (const c of tree.children) {
    const r = removeLeaf(c, targetId);
    if (r !== null) newChildren.push(r);
  }
  if (newChildren.length === 0) return null;
  if (newChildren.length === 1) return newChildren[0];
  return { ...tree, children: newChildren };
}

export function hasLeaf(tree: LayoutNode, id: LeafId): boolean {
  return leafIds(tree).includes(id);
}

export function nextLeafId(
  tree: LayoutNode,
  currentId: LeafId,
  delta: 1 | -1,
): LeafId {
  const ids = leafIds(tree);
  if (ids.length === 0) return currentId;
  const idx = ids.indexOf(currentId);
  if (idx < 0) return ids[0];
  return ids[(idx + delta + ids.length) % ids.length];
}

/**
 * Neighbor leaf for focus-direction nav. Walks ancestors until finding a
 * split in the requested direction with a sibling toward `dir`. Returns
 * the boundary leaf of that sibling subtree (closest to `currentId`).
 *
 * dir mapping:
 *   - "left"/"right" → row split (horizontal layout)
 *   - "up"/"down"    → col split (vertical layout)
 */
export function leafInDirection(
  tree: LayoutNode,
  currentId: LeafId,
  dir: "left" | "right" | "up" | "down",
): LeafId | null {
  const wantDir: SplitDir = dir === "left" || dir === "right" ? "row" : "col";
  const wantPrev = dir === "left" || dir === "up";
  const path = pathTo(tree, currentId);
  if (!path) return null;
  for (let i = path.length - 2; i >= 0; i--) {
    const ancestor = path[i] as LayoutSplit;
    if (ancestor.dir !== wantDir) continue;
    const childIdx = ancestor.children.indexOf(path[i + 1]);
    const sibIdx = wantPrev ? childIdx - 1 : childIdx + 1;
    if (sibIdx < 0 || sibIdx >= ancestor.children.length) continue;
    const sib = ancestor.children[sibIdx];
    // Pick the boundary leaf — first if entering from the wantPrev side,
    // last otherwise, so focus lands on the visually closest leaf.
    const ids = leafIds(sib);
    return wantPrev ? ids[ids.length - 1] : ids[0];
  }
  return null;
}

function pathTo(tree: LayoutNode, id: LeafId): LayoutNode[] | null {
  if (isLeaf(tree)) return tree.id === id ? [tree] : null;
  for (const c of tree.children) {
    const r = pathTo(c, id);
    if (r) return [tree, ...r];
  }
  return null;
}

export const FIRST_LEAF_ID = (n: LayoutNode): LeafId => leafIds(n)[0];
export const LAST_LEAF_ID = (n: LayoutNode): LeafId => {
  const ids = leafIds(n);
  return ids[ids.length - 1];
};
