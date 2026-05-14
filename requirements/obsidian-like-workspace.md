# Requirement: Obsidian-like workspace in Terax

**Goal in one line:** make Terax feel like Obsidian for navigating code —
(A) a persistent file viewer over *all* the user's projects, and (B) a
recursive split-pane layout where each pane is top-level and owns its own tab
strip at the window's top edge — Obsidian's pane model.

**Origin:** the user spent a long session retrofitting this into Obsidian (a
self-contained, non-indexing project file tree with per-workspace views, plus
Obsidian's native pane model). Rather than fight Obsidian's vault constraints,
bring the *capability* into Terax — which is already a Tauri terminal/editor
with a file explorer and tabs, and is architecturally better suited to it.

**Key finding from reading the code:** the single hardest problem on the
Obsidian side — "to display a file Obsidian must index it, so showing 10
project roots means walking ~111k files and a 30-minute startup" — **does not
exist in Terax.** `src-tauri/.../fs/tree.rs::fs_read_dir` already lists
*immediate children only*, one directory per `invoke()`, expand-on-demand. The
frontend tree is lazy by construction. There is no global index to bloat. The
expensive part of the Obsidian work is free here.

---

## Feature A — multi-project file viewer

### Current state

- `modules/explorer/FileExplorer.tsx` (~362 LOC) renders a **single** file tree.
- Root comes from `modules/tabs/lib/useWorkspaceCwd.ts`: `explorerRoot` is
  *derived from the active tab's cwd* — it follows whichever terminal is
  focused, falling back to the last terminal cwd, then `home`.
- Backend: `fs::tree::fs_read_dir` (lazy, immediate children, dot-files
  filtered, dirs-first sort), plus `fs::search::*` / `fs::grep::*` for fuzzy
  find and content search.
- Icons via `iconResolver.ts` (Material/Catppuccin); keyboard nav, inline
  rename, context actions already present.

So today the explorer shows **one folder, and it changes under you** every time
you switch to a terminal in a different directory.

### Gap (what "Obsidian-like" means here)

Obsidian shows your whole vault as one persistent, stable tree. The user wants
Terax to show **all configured project roots** (`C:\code\projects\*` and
wherever else) as a persistent multi-root tree that:

- does **not** change when you switch tabs — it is pinned, not derived;
- shows **multiple roots** in one tree (multi-root workspace);
- stays lazy — expand a folder, *then* it reads (already true of the backend);
- is scoped per "workspace" — the user explicitly wants different workspaces to
  show different project sets, the same ask they had in Obsidian's
  project-explorer.

### What's needed

1. **Decouple explorer root from active-tab cwd.** `useWorkspaceCwd` keeps its
   `inheritedCwdForNewTab` job (new terminals still inherit cwd sensibly) but
   loses ownership of `explorerRoot`. The explorer gets its own source of
   truth: a list of pinned project roots.
2. **Multi-root tree.** `FileExplorer` renders N top-level root nodes instead
   of one. `FileTreeNode` is already recursive and lazy — mostly a matter of
   mapping over a roots array and giving each a collapsible header.
3. **Persisted project list.** New store file via `tauri-plugin-store`
   (pattern already used for settings and AI sessions) — e.g.
   `terax-workspace.json` holding `{ projectRoots: string[] }`. Survives
   restart.
4. **Add/remove roots UI.** Folder picker via `tauri-plugin-dialog` (already
   wired). Context action on a root to remove it; a "+" in the explorer header
   to add one.
5. **Active-tab affordance, not hijack.** When you focus a terminal, instead of
   *replacing* the tree, the explorer highlights / scrolls to that path within
   the multi-root tree if it falls under a known root. Keeps the "where am I"
   cue without the disruptive reroot.
6. **Open-from-tree.** Clicking a file opens it in an editor tab — that path
   already exists. Clicking a folder can optionally spawn a terminal there.

### Architecture fit

Low risk, mostly additive. Backend needs **nothing new** — `fs_read_dir` is
sufficient. The work is frontend: a small `modules/workspace/` (or an extension
of `modules/explorer/`) owning the roots list + store, and a refactor of
`FileExplorer` from one-root to N-roots. `useWorkspaceCwd` shrinks rather than
grows.

### Open questions

- `.gitignore` / `node_modules` handling: `fs_read_dir` currently filters only
  dot-prefixed entries — `node_modules` *will* show. Decide: leave it visible
  (it's lazy, so cheap), add a static skip-list, or wire the `ignore` crate
  (already a dependency, used by `fs::search`) into the tree command. Suggest:
  static skip-list for `node_modules`, `target`, `dist`, `__pycache__` with a
  "show all" toggle — cheapest, matches Obsidian-side intent.

---

## Feature B — recursive panes with per-pane tab bars

> **Correction:** an earlier draft of this section assumed Terax had a flat tab
> list and no panes. Reading the code corrected that — see *Current state*. The
> work is **inverting and hoisting** an existing model, not building one from
> scratch.

This is the "tabs at the top, like Obsidian" requirement. Terax's tab bar is
*already* at the top of the window — but it is **one global bar**, and Terax's
split model nests the **opposite way** from Obsidian. The ask is to invert it.

### Current state

Terax has two *separate* layout mechanisms:

- **Tabs** — `modules/tabs/lib/useTabs.ts` owns a single global tab list and
  one `activeId`. Exactly one `TabBar`, rendered inside `Header` (`h-10`,
  `data-tauri-drag-region`) at the top of the window, sharing that line with
  the sidebar toggle, split dropdown, shortcuts button, `SearchInline`,
  settings button, and `WindowControls`.
- **Per-tab pane tree** — every tab carries a recursive `paneTree` of split
  leaves. `App.tsx` already has `splitActivePaneInActiveTab`,
  `MAX_PANES_PER_TAB`, `leafIds(paneTree)`, `activeLeafId`; `TerminalStack`
  renders a tab's `paneTree` as multiple terminal leaves. Splitting *already
  works* — but it splits **inside one tab**, under the single global tab bar.

Nesting today: **Tab → paneTree → leaves.** One tab bar for the whole window.
The four content stacks (`TerminalStack` / `EditorStack` / `PreviewStack` /
`AiDiffStack`) are window-global, absolutely-positioned, visibility-toggled by
the single `activeId`.

### Gap

Obsidian inverts this: the **split tree is top-level**, and **each leaf pane
owns its own tab strip** at the window's top edge. Splitting yields two panes
side by side, each with its own tabs + `+`, both tab strips flush with the
window chrome (the user's image 3: `[Tab][+]` … `[Tab][+] [⌄][□]`).

Target nesting: **PaneTree → leaf { tabs, activeTab, tabBar }.**

### What's needed

1. **Hoist the pane tree to workspace level.** The existing per-tab `paneTree`
   type + split logic is the seed — promote it from "a field on a tab" to "the
   one workspace layout." `MAX_PANES_PER_TAB` becomes a workspace-level cap (or
   is dropped).
2. **Leaf owns its tabs.** `leaf = { id, tabIds: number[], activeTabId }`. A
   separate **tab-object registry** holds the actual terminal/editor/preview/
   ai-diff state, keyed by id. `useTabs` splits into: a registry (owns tab
   *objects*) + `useWorkspaceLayout` (owns the pane tree, per-leaf tab
   assignment, focused leaf). Registry-vs-layout separation was the one right
   idea in the earlier draft.
3. **`LeafTabBar`.** Adapt `TabBar` to render for **one leaf** — its `tabIds`,
   its `activeTabId`, its own `+` menu. Today `TabBar` takes the global list;
   it becomes leaf-scoped. Its `data-tauri-drag-region` pattern (drag on the
   empty strip, never on triggers) carries over and now matters per pane.
4. **`LeafContent`.** Each leaf renders the per-kind stacks for *its* tabIds
   only. The four `*Stack` components go from window-global (keyed by the
   single `activeId`) to leaf-scoped. Real restructure, but mechanical.
5. **Recursive `PaneTree` render.** A component walks the layout;
   `react-resizable-panels` (already used for the sidebar│workspace shell
   layout) provides the splits. Each leaf node = `LeafTabBar` + `LeafContent`.
6. **Dissolve the `Header`.** With per-pane tab bars at the top, the global
   `Header` strip has no reason to exist. Its current occupants need homes:
   - **Tab bars** → become the draggable top strip themselves, per pane.
   - **Window chrome** — macOS native traffic lights (`titleBarStyle:
     "Overlay"`, already set) force the **leftmost** top-row leaf's tab bar to
     inset its left edge (~72px). On Windows/Linux the custom `WindowControls`
     sit at the **far right** of the **rightmost** top-row leaf's tab bar — or
     as an absolute top-right overlay, with the rightmost tab bar reserving
     right padding. Obsidian does exactly this (image 3: `[⌄][□]` ride the
     right pane's tab strip). The current `Header` already does the macOS
     `pl-20` inset — that logic moves to `LeafTabBar`, conditional on "is this
     leaf in the top-left / top-right position."
   - **Sidebar toggle** → small button at the left of the leftmost top tab bar,
     or moved into the sidebar / status bar.
   - **Split control** → a per-pane action (button at the right of each
     `LeafTabBar`, context menu, or just the keyboard shortcut). Obsidian
     treats split as pane-level.
   - **Shortcuts / Settings** → behind the command palette (already exists) +
     an overflow `⋮` menu or the status bar.
   - **`SearchInline`** → becomes a per-pane find overlay (Ctrl+F scoped to the
     focused pane's content), not a persistent top widget — more correct
     anyway, since find is contextual to a terminal/editor.
   This is the "declutter" — it falls out for free once the Header dissolves.
7. **Focus model.** Exactly one leaf is focused. New tabs open in the focused
   leaf. The AI `setLive({ getCwd, getTerminalContext })` bridge in `App.tsx`
   is re-pointed from "the active terminal" to "the active terminal of the
   **focused leaf**." Keyboard focus-navigation between panes
   (`pane.focus-left/right/up/down` in `modules/shortcuts/shortcuts.ts`).
8. **Drag tabs between leaves.** Drag a tab from one `LeafTabBar` onto another
   leaf, or onto a split drop-zone overlay to create a new split.
9. **Persist + restore.** The workspace pane tree + per-leaf tab lists +
   focused leaf saved to the store, restored on launch (window-state
   persistence already exists as a pattern). Feeds the "workspace" concept
   below.

### Architecture fit

No backend changes. Frontend-heavy and the most invasive feature in this
requirement — it touches `modules/tabs/` (registry/layout split), the four
`*Stack` components (window-global → leaf-scoped), `modules/header/`
(dissolved), `App.tsx` (coordinator rewired), and `modules/shortcuts/`. The
upside: Terax already has a `paneTree` type + working split logic, so the model
exists — this is **inversion + hoisting + per-leaf tab ownership**, not
greenfield.

### Risks

- **No-remount invariant, now load-bearing per split.** TERAX.md: tabs aren't
  unmounted on switch (hidden via `invisible pointer-events-none`) so PTYs keep
  streaming. With the workspace as one pane tree, **splitting a pane must not
  remount existing leaves**, and switching a leaf's active tab must not remount
  its other tabs. Stable React keys on the pane tree are mandatory — a split
  inserts a node without changing sibling identity.
- **`SPAWN_LOCK` / strict-mode double-spawn.** A remount-on-split bug turns the
  one-time dev double-spawn into a PTY storm on *every split*.
- **`AiComposerProvider` stays unconditionally mounted at the App root**
  (TERAX.md gotcha — a conditional wrapper remounts the whole tree). The pane
  tree lives *inside* that provider; the refactor must not hoist pane state
  above it or make the provider conditional.
- **`useTabs` is load-bearing.** TERAX.md calls it "the source of truth";
  everything reads `activeId`. Do the split as registry-vs-layout separation,
  keeping tab *objects* stable — not a rewrite.
- **`setLive` coupling.** If the focused-leaf re-point is missed, the AI
  silently reads the wrong terminal.
- **Drag-region correctness.** Each `LeafTabBar`'s empty space must be
  `data-tauri-drag-region`; tabs and buttons must not be — or tabs become
  un-clickable / the window won't drag. The current `TabBar` already gets this
  right; preserve it per pane.

---

## Cross-cutting: the "workspace" concept

Both features converge on one idea — an Obsidian-style **workspace**: a saved
bundle of `{ projectRoots, paneTree, perLeafTabs, focusedLeaf }`. Recommend
shipping A and B persisting their own slices first, then unifying under a
named-workspace save/load/switch surface. The user explicitly wants *multiple*
workspaces with different project sets — so the store schema should be
`workspaces: Record<name, WorkspaceState>` + `activeWorkspace` from the start,
even if the switching UI lands later.

---

## Sequencing (steps, not dates)

- **Step 1 — Feature A: multi-project explorer.** Self-contained, no backend
  work, low risk. Decouple `explorerRoot`, render N roots, persist the list,
  add/remove UI. Independently shippable.
- **Step 2 — Feature B data model.** Hoist the per-tab `paneTree` to a single
  workspace pane tree; `leaf = { tabIds, activeTabId }`; split `useTabs` into a
  tab-object registry + `useWorkspaceLayout`. No visible change yet — pure
  model refactor, verified against the no-remount invariant.
- **Step 3 — Feature B render.** `LeafTabBar` + `LeafContent` + recursive
  `PaneTree` with `react-resizable-panels`; stable keys. Per-pane tab bars now
  visible.
- **Step 4 — Feature B chrome.** Dissolve `Header`; relocate sidebar / split /
  search / settings; macOS traffic-light inset + Windows `WindowControls`
  placement on the top-row tab bars. This is where "tabs at the top, like
  Obsidian" becomes the visible outcome.
- **Step 5 — Feature B focus + drag.** Focused-leaf model, new-tab-in-focused-
  leaf, `setLive` re-point, focus-nav shortcuts, drag tabs between leaves.
- **Step 6 — unify under named workspaces.** One store schema; pane tree +
  roots + tabs restored together on launch; workspace switch UI.

Step 1 is independently shippable. Step 2 is the architectural commitment —
review the `useWorkspaceLayout` design before building it.

---

## Out of scope (for now)

- Markdown *rendering* panes (Obsidian's reading view). Terax's editor is
  CodeMirror; `.md` already opens there. A rendered-preview pane kind could be
  a later `kind: "md-preview"` tab, but it is not part of this requirement.
- Graph view, backlinks, vault search semantics — those are Obsidian-as-PKM,
  not Obsidian-as-file-navigator. This requirement is strictly the
  navigator + layout, which is what the user asked for.
