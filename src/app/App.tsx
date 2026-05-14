import { TooltipProvider } from "@/components/ui/tooltip";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  AgentRunBridge,
  AiInputBar,
  AiMiniWindow,
  getAllKeys,
  hasAnyKey,
  SelectionAskAi,
  useChatStore,
} from "@/modules/ai";
import { AiInputBarConnect } from "@/modules/ai/components/AiInputBar";
import { AiComposerProvider } from "@/modules/ai/lib/composer";
import { useAgentsStore } from "@/modules/ai/store/agentsStore";
import { useSnippetsStore } from "@/modules/ai/store/snippetsStore";
import { NewEditorDialog, type EditorPaneHandle } from "@/modules/editor";
import { FileExplorer } from "@/modules/explorer";
import { useProjectRoots } from "@/modules/workspace";
import {
  type SearchInlineHandle,
  type SearchTarget,
} from "@/modules/header";
import {
  LeafContent,
  LeafTabBar,
  MAX_LEAVES,
  PaneTree,
  leafContaining,
  leaves as treeLeaves,
  useWorkspaceLayout,
  type LayoutLeaf,
} from "@/modules/panes";
import { type PreviewPaneHandle } from "@/modules/preview";
import { openSettingsWindow } from "@/modules/settings/openSettingsWindow";
import { usePreferencesStore } from "@/modules/settings/preferences";
import { onKeysChanged } from "@/modules/settings/store";
import {
  ShortcutsDialog,
  useGlobalShortcuts,
  type ShortcutHandlers,
} from "@/modules/shortcuts";
import { StatusBar } from "@/modules/statusbar";
import { useTabs, useWorkspaceCwd, type Tab } from "@/modules/tabs";
import {
  disposeSession,
  respawnSession,
  type TerminalPaneHandle,
  type TeraxOpenInput,
} from "@/modules/terminal";
import { ThemeProvider } from "@/modules/theme";
import { UpdaterDialog } from "@/modules/updater";
import { CommandPalette, useDoubleShift } from "@/modules/palette";
import { homeDir } from "@tauri-apps/api/path";
import type { SearchAddon } from "@xterm/addon-search";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PanelImperativeHandle } from "react-resizable-panels";

function sameOrigin(a: string, b: string): boolean {
  try {
    const ua = new URL(a);
    const ub = new URL(b);
    return ua.host === ub.host && ua.protocol === ub.protocol;
  } catch {
    return a === b;
  }
}

// Axiom: explorer root is PINNED to the vault (Obsidian-style), not the
// active terminal's cwd. Terminal can `cd` anywhere and the file tree
// stays put. `inheritedCwdForNewTab` still respects terminal cwd so new
// terminals open where the last one was.
const AXIOM_VAULT_ROOT = "C:/code/projects/obsidian_vault";

export default function App() {
  const layout = useWorkspaceLayout();
  const {
    tabs,
    tabsRef,
    newTerminalTab,
    openFileTab: registryOpenFileTab,
    pinTab,
    newPreviewTab: registryNewPreviewTab,
    openAiDiffTab: registryOpenAiDiffTab,
    setAiDiffStatus,
    removeTab: registryRemoveTab,
    updateTab,
  } = useTabs({ reserveId: layout.nextId });

  // Bootstrap a single terminal tab on first mount so the workspace isn't
  // empty. Old code did this implicitly via `useTabs({ cwd })`.
  const bootstrapped = useRef(false);
  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;
    const id = newTerminalTab(AXIOM_VAULT_ROOT);
    layout.appendTabToFocused(id);
  }, [layout, newTerminalTab]);

  const tabsById = useMemo(() => {
    const m = new Map<number, Tab>();
    for (const t of tabs) m.set(t.id, t);
    return m;
  }, [tabs]);

  const focusedLeafId = layout.focusedLeafId;
  const focusedLeaf = layout.focusedLeaf;
  const activeTabId = focusedLeaf?.activeTabId ?? null;
  const activeTab =
    activeTabId !== null ? (tabsById.get(activeTabId) ?? null) : null;
  const isTerminalTab = activeTab?.kind === "terminal";
  const isEditorTab = activeTab?.kind === "editor";
  const activeTerminalTabId =
    activeTab?.kind === "terminal" ? activeTab.id : null;

  // Per-tab handle/state maps. Terminal sessions are tab-id keyed in the new
  // model — `useTerminalSession` uses the tab id as the PTY session id.
  const searchAddons = useRef<Map<number, SearchAddon>>(new Map());
  const [activeSearchAddon, setActiveSearchAddon] =
    useState<SearchAddon | null>(null);
  const searchInlineRef = useRef<SearchInlineHandle | null>(null);
  const terminalRefs = useRef<Map<number, TerminalPaneHandle>>(new Map());
  const editorRefs = useRef<Map<number, EditorPaneHandle>>(new Map());
  const previewRefs = useRef<Map<number, PreviewPaneHandle>>(new Map());
  const detectedUrls = useRef<Map<number, string>>(new Map());
  const [activeDetectedUrl, setActiveDetectedUrl] = useState<string | null>(
    null,
  );
  const [activeEditorHandle, setActiveEditorHandle] =
    useState<EditorPaneHandle | null>(null);
  const sidebarRef = useRef<PanelImperativeHandle | null>(null);
  const toggleSidebar = useCallback(() => {
    const p = sidebarRef.current;
    if (!p) return;
    if (p.getSize().asPercentage <= 0) p.expand();
    else p.collapse();
  }, []);

  const [home, setHome] = useState<string | null>(null);
  const [pendingCloseTab, setPendingCloseTab] = useState<number | null>(null);
  useEffect(() => {
    homeDir()
      .then((p) => setHome(p.replace(/\\/g, "/")))
      .catch(() => setHome(null));
  }, []);

  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  useDoubleShift(() => setPaletteOpen((v) => !v));
  const [newEditorOpen, setNewEditorOpen] = useState(false);
  const miniOpen = useChatStore((s) => s.mini.open);
  const openMini = useChatStore((s) => s.openMini);
  const focusInput = useChatStore((s) => s.focusInput);
  const openPanel = useChatStore((s) => s.openPanel);
  const panelOpen = useChatStore((s) => s.panelOpen);
  const apiKeys = useChatStore((s) => s.apiKeys);
  const setApiKeys = useChatStore((s) => s.setApiKeys);
  const setSelectedModelId = useChatStore((s) => s.setSelectedModelId);
  const setLive = useChatStore((s) => s.setLive);
  const respondToApproval = useChatStore((s) => s.respondToApproval);
  const hasComposer = hasAnyKey(apiKeys);

  const [keysLoaded, setKeysLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    const reload = () => {
      void getAllKeys().then((keys) => {
        if (!alive) return;
        setApiKeys(keys);
        setKeysLoaded(true);
      });
    };
    reload();
    const unlistenP = onKeysChanged(reload);
    return () => {
      alive = false;
      void unlistenP.then((fn) => fn());
    };
  }, [setApiKeys]);

  const initPrefs = usePreferencesStore((s) => s.init);
  const prefDefaultModel = usePreferencesStore((s) => s.defaultModelId);
  const prefsHydrated = usePreferencesStore((s) => s.hydrated);
  useEffect(() => {
    void initPrefs();
  }, [initPrefs]);
  useEffect(() => {
    if (!prefsHydrated) return;
    setSelectedModelId(prefDefaultModel);
  }, [prefsHydrated, prefDefaultModel, setSelectedModelId]);

  const hydrateSessions = useChatStore((s) => s.hydrateSessions);
  useEffect(() => {
    void hydrateSessions();
    void useAgentsStore.getState().hydrate();
    void useSnippetsStore.getState().hydrate();
  }, [hydrateSessions]);

  // Reload editor tabs when an AI diff for that path is approved on disk.
  const appliedDiffsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    for (const t of tabs) {
      if (t.kind !== "ai-diff") continue;
      if (t.status !== "approved") continue;
      if (appliedDiffsRef.current.has(t.approvalId)) continue;
      appliedDiffsRef.current.add(t.approvalId);
      for (const e of tabs) {
        if (e.kind !== "editor") continue;
        if (e.path !== t.path) continue;
        editorRefs.current.get(e.id)?.reload();
      }
    }
  }, [tabs]);

  const { inheritedCwdForNewTab } = useWorkspaceCwd(
    activeTab ?? undefined,
    tabs,
    home,
  );
  // Obsidian-style multi-root workspace: the explorer renders N pinned
  // project roots from a persisted list. `useWorkspaceCwd` only owns the
  // "where should a new terminal start?" question — explorer roots are
  // independent of any tab's cwd.
  const { roots: projectRoots, addRoot, removeRoot } = useProjectRoots();
  // For AI-bridge and NewEditorDialog fallbacks: prefer the first pinned
  // root, else home.
  const primaryRoot = projectRoots[0] ?? null;

  useEffect(() => {
    setActiveSearchAddon(
      activeTerminalTabId !== null
        ? (searchAddons.current.get(activeTerminalTabId) ?? null)
        : null,
    );
    setActiveEditorHandle(
      activeTabId !== null ? (editorRefs.current.get(activeTabId) ?? null) : null,
    );
    setActiveDetectedUrl(
      activeTerminalTabId !== null
        ? (detectedUrls.current.get(activeTerminalTabId) ?? null)
        : null,
    );
  }, [activeTabId, activeTerminalTabId]);

  const handleDetectedLocalUrl = useCallback(
    (tabId: number, url: string) => {
      detectedUrls.current.set(tabId, url);
      if (tabId === activeTerminalTabId) setActiveDetectedUrl(url);
    },
    [activeTerminalTabId],
  );

  const detectedPreviewUrl = useMemo(() => {
    if (!isTerminalTab || !activeDetectedUrl) return null;
    const alreadyOpen = tabs.some(
      (t) => t.kind === "preview" && sameOrigin(t.url, activeDetectedUrl),
    );
    return alreadyOpen ? null : activeDetectedUrl;
  }, [isTerminalTab, activeDetectedUrl, tabs]);

  const handleSearchReady = useCallback(
    (tabId: number, addon: SearchAddon) => {
      searchAddons.current.set(tabId, addon);
      if (tabId === activeTerminalTabId) setActiveSearchAddon(addon);
    },
    [activeTerminalTabId],
  );

  const disposeTab = useCallback(
    (id: number) => {
      editorRefs.current.delete(id);
      previewRefs.current.delete(id);
      // Remove from layout first so the LeafContent stops mounting it; the
      // registry removal then drops the tab object and (for terminals) the
      // disposal effect below tears down the PTY session.
      layout.removeTab(id);
      registryRemoveTab(id);
    },
    [layout, registryRemoveTab],
  );

  // Drives session disposal off the registry — split/unsplit re-mounts
  // components but the terminal tab id is the session id.
  const liveTerminalsRef = useRef<Set<number>>(new Set());
  useEffect(() => {
    const live = new Set<number>();
    for (const t of tabs) {
      if (t.kind === "terminal") live.add(t.id);
    }
    for (const id of liveTerminalsRef.current) {
      if (!live.has(id)) disposeSession(id);
    }
    liveTerminalsRef.current = live;
    for (const k of [...terminalRefs.current.keys()])
      if (!live.has(k)) terminalRefs.current.delete(k);
    for (const k of [...searchAddons.current.keys()])
      if (!live.has(k)) searchAddons.current.delete(k);
    for (const k of [...detectedUrls.current.keys()])
      if (!live.has(k)) detectedUrls.current.delete(k);
  }, [tabs]);

  const handleClose = useCallback(
    (id: number) => {
      const t = tabsRef.current.find((x) => x.id === id);
      if (t?.kind === "editor" && t.dirty) {
        setPendingCloseTab(id);
        return;
      }
      disposeTab(id);
    },
    [tabsRef, disposeTab],
  );

  const confirmClose = useCallback(() => {
    if (pendingCloseTab !== null) {
      disposeTab(pendingCloseTab);
      setPendingCloseTab(null);
    }
  }, [pendingCloseTab, disposeTab]);

  const cancelClose = useCallback(() => {
    setPendingCloseTab(null);
  }, []);

  const cycleTab = useCallback(
    (delta: 1 | -1) => {
      const leaf = layout.focusedLeaf;
      if (!leaf || leaf.tabIds.length < 2) return;
      const idx =
        leaf.activeTabId !== null ? leaf.tabIds.indexOf(leaf.activeTabId) : -1;
      const nextIdx = (idx + delta + leaf.tabIds.length) % leaf.tabIds.length;
      layout.setActiveTab(leaf.id, leaf.tabIds[nextIdx]);
    },
    [layout],
  );

  const selectByIndex = useCallback(
    (idx: number) => {
      const leaf = layout.focusedLeaf;
      if (!leaf) return;
      const id = leaf.tabIds[idx];
      if (id !== undefined) layout.setActiveTab(leaf.id, id);
    },
    [layout],
  );

  const captureActiveSelection = useCallback((): string | null => {
    if (!activeTab) return null;
    if (activeTab.kind === "terminal") {
      return terminalRefs.current.get(activeTab.id)?.getSelection() ?? null;
    }
    if (activeTab.kind === "editor") {
      return editorRefs.current.get(activeTab.id)?.getSelection() ?? null;
    }
    return null;
  }, [activeTab]);

  const togglePanelAndFocus = useCallback(() => {
    if (!hasComposer) {
      void openSettingsWindow("models");
      return;
    }
    if (panelOpen) {
      useChatStore.getState().closePanel();
    } else {
      openPanel();
      focusInput(null);
    }
  }, [hasComposer, panelOpen, openPanel, focusInput]);

  const attachSelection = useChatStore((s) => s.attachSelection);

  const handleAttachFileToAgent = useCallback(
    (path: string) => {
      if (!hasComposer) {
        void openSettingsWindow("models");
        return;
      }
      window.dispatchEvent(
        new CustomEvent<string>("terax:ai-attach-file", { detail: path }),
      );
      openPanel();
      focusInput(null);
    },
    [hasComposer, openPanel, focusInput],
  );

  const askFromSelection = useCallback(() => {
    if (!hasComposer) {
      void openSettingsWindow("models");
      return;
    }
    const selection = captureActiveSelection();
    if (!selection || !selection.trim()) {
      focusInput(null);
      return;
    }
    const source: "terminal" | "editor" =
      activeTab?.kind === "editor" ? "editor" : "terminal";
    attachSelection(selection, source);
  }, [
    hasComposer,
    captureActiveSelection,
    focusInput,
    attachSelection,
    activeTab,
  ]);

  const [askPopup, setAskPopup] = useState<{ x: number; y: number } | null>(
    null,
  );

  useEffect(() => {
    const isInsideAi = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      if (!el) return false;
      return !!(
        el.closest("[data-selection-ask-ai]") ||
        el.closest("[data-ai-input-bar]") ||
        el.closest("[data-ai-mini-window]")
      );
    };

    const onDown = (e: MouseEvent) => {
      if (isInsideAi(e.target)) return;
      setAskPopup(null);
    };
    const onUp = (e: MouseEvent) => {
      if (isInsideAi(e.target)) return;
      setTimeout(() => {
        const text = captureActiveSelection();
        if (text && text.trim().length > 0) {
          setAskPopup({ x: e.clientX, y: e.clientY });
        } else {
          setAskPopup(null);
        }
      }, 0);
    };

    document.addEventListener("mousedown", onDown);
    document.addEventListener("mouseup", onUp);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("mouseup", onUp);
    };
  }, [captureActiveSelection]);

  const onAskFromSelection = useCallback(() => {
    askFromSelection();
    setAskPopup(null);
  }, [askFromSelection]);

  const openNewTerminalTabInFocused = useCallback(() => {
    const cwd = inheritedCwdForNewTab();
    const id = newTerminalTab(cwd);
    layout.appendTabToFocused(id);
  }, [newTerminalTab, layout, inheritedCwdForNewTab]);

  const sendCd = useCallback(
    (path: string) => {
      if (activeTerminalTabId === null) return;
      const term = terminalRefs.current.get(activeTerminalTabId);
      if (!term) return;
      const quoted = path.includes(" ")
        ? `'${path.replace(/'/g, `'\\''`)}'`
        : path;
      term.write(`cd ${quoted}\r`);
      term.focus();
    },
    [activeTerminalTabId],
  );

  const cdInNewTab = useCallback(
    (path: string) => {
      const tabId = newTerminalTab(path);
      layout.appendTabToFocused(tabId);
      setTimeout(() => {
        const t = terminalRefs.current.get(tabId);
        if (!t) return;
        const quoted = path.includes(" ")
          ? `'${path.replace(/'/g, `'\\''`)}'`
          : path;
        t.write(`cd ${quoted}\r`);
        t.focus();
      }, 80);
    },
    [newTerminalTab, layout],
  );

  const openPreviewTab = useCallback(
    (url: string) => {
      const id = registryNewPreviewTab(url);
      layout.appendTabToFocused(id);
      if (!url) {
        setTimeout(() => previewRefs.current.get(id)?.focusAddressBar(), 0);
      }
      return id;
    },
    [registryNewPreviewTab, layout],
  );

  const openAiDiffTab = useCallback(
    (input: {
      path: string;
      originalContent: string;
      proposedContent: string;
      approvalId: string;
      isNewFile: boolean;
    }) => {
      const { tabId, created } = registryOpenAiDiffTab(input);
      if (created) layout.appendTabToFocused(tabId);
      else {
        const owner = leafContaining(layout.tree, tabId);
        if (owner) layout.setActiveTab(owner.id, tabId);
        else layout.appendTabToFocused(tabId);
      }
      return tabId;
    },
    [registryOpenAiDiffTab, layout],
  );

  const handleOpenFile = useCallback(
    (path: string, pin?: boolean) => {
      const { tabId, created } = registryOpenFileTab(path, pin ?? false);
      if (created) {
        layout.appendTabToFocused(tabId);
        return;
      }
      const owner = leafContaining(layout.tree, tabId);
      if (owner) layout.setActiveTab(owner.id, tabId);
      else layout.appendTabToFocused(tabId);
    },
    [registryOpenFileTab, layout],
  );

  const handlePathRenamed = useCallback(
    (from: string, to: string) => {
      for (const t of tabs) {
        if (t.kind !== "editor") continue;
        if (t.path === from) {
          const i = to.lastIndexOf("/");
          updateTab(t.id, { path: to, title: i === -1 ? to : to.slice(i + 1) });
        } else if (t.path.startsWith(`${from}/`)) {
          const suffix = t.path.slice(from.length);
          const newPath = `${to}${suffix}`;
          const i = newPath.lastIndexOf("/");
          updateTab(t.id, {
            path: newPath,
            title: i === -1 ? newPath : newPath.slice(i + 1),
          });
        }
      }
    },
    [tabs, updateTab],
  );

  const handlePathDeleted = useCallback(
    (path: string) => {
      for (const t of tabs) {
        if (t.kind !== "editor") continue;
        if (t.path === path || t.path.startsWith(`${path}/`)) {
          disposeTab(t.id);
        }
      }
    },
    [tabs, disposeTab],
  );

  const activeFilePath = activeTab?.kind === "editor" ? activeTab.path : null;

  const splitInDirection = useCallback(
    (dir: "row" | "col") => {
      const newId = layout.splitFocusedLeaf(dir);
      if (newId === null) return;
      const cwd = inheritedCwdForNewTab();
      const tabId = newTerminalTab(cwd);
      layout.appendTabToLeaf(newId, tabId);
    },
    [layout, newTerminalTab, inheritedCwdForNewTab],
  );

  const handleCloseTabOrPane = useCallback(() => {
    if (activeTabId === null) return;
    handleClose(activeTabId);
  }, [activeTabId, handleClose]);

  const shortcutHandlers = useMemo<ShortcutHandlers>(
    () => ({
      "tab.new": openNewTerminalTabInFocused,
      "tab.newPreview": () => openPreviewTab(""),
      "tab.newEditor": () => setNewEditorOpen(true),
      "tab.close": handleCloseTabOrPane,
      "tab.next": () => cycleTab(1),
      "tab.prev": () => cycleTab(-1),
      "tab.selectByIndex": (e) => selectByIndex(parseInt(e.key, 10) - 1),
      "pane.splitRight": () => splitInDirection("row"),
      "pane.splitDown": () => splitInDirection("col"),
      "pane.focusNext": () => layout.focusNextLeaf(1),
      "pane.focusPrev": () => layout.focusNextLeaf(-1),
      "pane.focusLeft": () => layout.focusInDirection("left"),
      "pane.focusRight": () => layout.focusInDirection("right"),
      "pane.focusUp": () => layout.focusInDirection("up"),
      "pane.focusDown": () => layout.focusInDirection("down"),
      "search.focus": () => searchInlineRef.current?.focus(),
      "ai.toggle": togglePanelAndFocus,
      "ai.askSelection": askFromSelection,
      "shortcuts.open": () => setShortcutsOpen((v) => !v),
      "settings.open": () => void openSettingsWindow(),
      "sidebar.toggle": toggleSidebar,
    }),
    [
      openNewTerminalTabInFocused,
      openPreviewTab,
      handleCloseTabOrPane,
      cycleTab,
      selectByIndex,
      splitInDirection,
      layout,
      togglePanelAndFocus,
      askFromSelection,
      toggleSidebar,
    ],
  );

  useGlobalShortcuts(shortcutHandlers);

  const registerTerminalHandle = useCallback(
    (tabId: number, h: TerminalPaneHandle | null) => {
      if (h) terminalRefs.current.set(tabId, h);
      else terminalRefs.current.delete(tabId);
    },
    [],
  );

  const registerEditorHandle = useCallback(
    (id: number, h: EditorPaneHandle | null) => {
      if (h) editorRefs.current.set(id, h);
      else editorRefs.current.delete(id);
      if (id === activeTabId) setActiveEditorHandle(h);
    },
    [activeTabId],
  );

  const registerPreviewHandle = useCallback(
    (id: number, h: PreviewPaneHandle | null) => {
      if (h) previewRefs.current.set(id, h);
      else previewRefs.current.delete(id);
    },
    [],
  );

  const handlePreviewUrl = useCallback(
    (id: number, url: string) => updateTab(id, { url }),
    [updateTab],
  );

  const handleTerminalCwd = useCallback(
    (tabId: number, cwd: string) => updateTab(tabId, { cwd }),
    [updateTab],
  );

  const handleTerminalExit = useCallback(
    (tabId: number, _code: number) => {
      const all = tabsRef.current;
      const tab = all.find((t) => t.id === tabId);
      if (!tab || tab.kind !== "terminal") return;
      const allTerminals = all.filter((t) => t.kind === "terminal");
      if (allTerminals.length === 1) {
        void respawnSession(tabId, tab.cwd);
      } else {
        layout.removeTab(tabId);
        registryRemoveTab(tabId);
      }
    },
    [tabsRef, layout, registryRemoveTab],
  );

  const handleTeraxOpen = useCallback(
    (_tabId: number, input: TeraxOpenInput) => {
      handleOpenFile(input.file);
    },
    [handleOpenFile],
  );

  const handleEditorDirty = useCallback(
    (id: number, dirty: boolean) => updateTab(id, { dirty }),
    [updateTab],
  );

  const searchTarget = useMemo<SearchTarget>(() => {
    if (isTerminalTab && activeSearchAddon && activeTerminalTabId !== null)
      return {
        kind: "terminal",
        addon: activeSearchAddon,
        focus: () => terminalRefs.current.get(activeTerminalTabId)?.focus(),
      };
    if (isEditorTab && activeEditorHandle)
      return {
        kind: "editor",
        handle: activeEditorHandle,
        focus: () => activeEditorHandle.focus(),
      };
    return null;
  }, [
    isTerminalTab,
    isEditorTab,
    activeTerminalTabId,
    activeSearchAddon,
    activeEditorHandle,
  ]);
  // searchTarget is computed for parity with the prior Header's SearchInline;
  // wired up if/when a per-leaf search overlay is reintroduced.
  void searchTarget;

  const activeCwd =
    activeTab?.kind === "terminal" ? (activeTab.cwd ?? null) : null;

  useEffect(() => {
    setLive({
      getCwd: () => {
        if (activeTab?.kind === "terminal" && activeTab.cwd)
          return activeTab.cwd;
        for (let i = tabs.length - 1; i >= 0; i--) {
          const t = tabs[i];
          if (t.kind === "terminal" && t.cwd) return t.cwd;
        }
        return primaryRoot ?? home ?? null;
      },
      getTerminalContext: () => {
        if (activeTab?.kind !== "terminal") return null;
        return terminalRefs.current.get(activeTab.id)?.getBuffer(300) ?? null;
      },
      injectIntoActivePty: (text) => {
        if (activeTab?.kind !== "terminal") return false;
        const term = terminalRefs.current.get(activeTab.id);
        if (!term) return false;
        term.write(text);
        term.focus();
        return true;
      },
      getWorkspaceRoot: () => primaryRoot ?? home ?? null,
      getActiveFile: () =>
        activeTab?.kind === "editor" ? activeTab.path : null,
      openPreview: (url: string) => {
        openPreviewTab(url);
        return true;
      },
    });
  }, [setLive, activeTab, tabs, primaryRoot, home, openPreviewTab]);

  const leafCount = treeLeaves(layout.tree).length;
  const canSplit = leafCount < MAX_LEAVES;

  const renderLeaf = useCallback(
    (leaf: LayoutLeaf) => {
      const leafTabs = leaf.tabIds
        .map((id) => tabsById.get(id))
        .filter((t): t is Tab => t !== undefined);
      const isTopLeft = leaf.id === layout.topLeftLeafId;
      const isTopRight = leaf.id === layout.topRightLeafId;
      const focused = leaf.id === focusedLeafId;
      return (
        <div
          className="flex h-full min-h-0 w-full flex-col"
          data-leaf={leaf.id}
        >
          <LeafTabBar
            leafId={leaf.id}
            tabIds={leaf.tabIds}
            activeTabId={leaf.activeTabId}
            tabsById={tabsById}
            focused={focused}
            isTopLeft={isTopLeft}
            isTopRight={isTopRight}
            onSelect={(tabId) => layout.setActiveTab(leaf.id, tabId)}
            onClose={(tabId) => handleClose(tabId)}
            onPin={pinTab}
            onNewTerminal={() => {
              layout.focusLeaf(leaf.id);
              const cwd = inheritedCwdForNewTab();
              const id = newTerminalTab(cwd);
              layout.appendTabToLeaf(leaf.id, id);
            }}
            onNewEditor={() => {
              layout.focusLeaf(leaf.id);
              setNewEditorOpen(true);
            }}
            onNewPreview={() => {
              layout.focusLeaf(leaf.id);
              openPreviewTab("");
            }}
            onSplitRight={() => {
              layout.focusLeaf(leaf.id);
              splitInDirection("row");
            }}
            onSplitDown={() => {
              layout.focusLeaf(leaf.id);
              splitInDirection("col");
            }}
            canSplit={canSplit}
            onToggleSidebar={toggleSidebar}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            onOpenSettings={() => void openSettingsWindow()}
            onFocus={() => layout.focusLeaf(leaf.id)}
            onDropTab={(tabId) => layout.moveTab(tabId, leaf.id)}
          />
          <div className="relative min-h-0 flex-1">
            <LeafContent
              tabs={leafTabs}
              activeTabId={leaf.activeTabId}
              leafFocused={focused}
              registerTerminalHandle={registerTerminalHandle}
              registerEditorHandle={registerEditorHandle}
              registerPreviewHandle={registerPreviewHandle}
              onTerminalSearchReady={handleSearchReady}
              onTerminalCwd={handleTerminalCwd}
              onTerminalDetectedLocalUrl={handleDetectedLocalUrl}
              onTerminalExit={handleTerminalExit}
              onTeraxOpen={handleTeraxOpen}
              onEditorDirty={handleEditorDirty}
              onEditorCloseTab={disposeTab}
              onPreviewUrlChange={handlePreviewUrl}
              onAiDiffAccept={(id) => respondToApproval(id, true)}
              onAiDiffReject={(id) => respondToApproval(id, false)}
            />
          </div>
        </div>
      );
    },
    [
      tabsById,
      layout,
      focusedLeafId,
      handleClose,
      pinTab,
      inheritedCwdForNewTab,
      newTerminalTab,
      openPreviewTab,
      splitInDirection,
      canSplit,
      toggleSidebar,
      registerTerminalHandle,
      registerEditorHandle,
      registerPreviewHandle,
      handleSearchReady,
      handleTerminalCwd,
      handleDetectedLocalUrl,
      handleTerminalExit,
      handleTeraxOpen,
      handleEditorDirty,
      disposeTab,
      handlePreviewUrl,
      respondToApproval,
    ],
  );

  const shell = (
    <ThemeProvider>
      <TooltipProvider>
        <div className="relative flex h-screen flex-col overflow-hidden bg-background text-foreground">
          <main className="flex min-h-0 flex-1 flex-col">
            <ResizablePanelGroup
              orientation="horizontal"
              className="min-h-0 flex-1"
            >
              <ResizablePanel
                id="sidebar"
                panelRef={sidebarRef}
                defaultSize="225px"
                minSize="130px"
                maxSize="450px"
                collapsible
                collapsedSize={0}
              >
                <div className="h-full border-r border-border/60 bg-card">
                  <FileExplorer
                    roots={projectRoots}
                    onOpenFile={handleOpenFile}
                    onAddRoot={() => void addRoot()}
                    onRemoveRoot={removeRoot}
                    onPathRenamed={handlePathRenamed}
                    onPathDeleted={handlePathDeleted}
                    onRevealInTerminal={cdInNewTab}
                    onAttachToAgent={handleAttachFileToAgent}
                  />
                </div>
              </ResizablePanel>
              <ResizableHandle withHandle />
              <ResizablePanel id="workspace" defaultSize="78%" minSize="30%">
                <div className="flex h-full min-h-0 flex-col">
                  <div className="relative min-h-0 flex-1">
                    <PaneTree node={layout.tree} renderLeaf={renderLeaf} />
                  </div>

                  {keysLoaded ? (
                    <motion.div
                      data-ai-input-bar
                      initial={false}
                      animate={{
                        height: panelOpen ? "auto" : 0,
                        opacity: panelOpen ? 1 : 0,
                      }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                      aria-hidden={!panelOpen}
                    >
                      {hasComposer ? (
                        <AiInputBar />
                      ) : (
                        <AiInputBarConnect
                          onAdd={() => void openSettingsWindow("models")}
                        />
                      )}
                    </motion.div>
                  ) : null}
                </div>
              </ResizablePanel>
            </ResizablePanelGroup>
          </main>

          <StatusBar
            cwd={activeCwd}
            filePath={activeFilePath}
            home={home}
            onCd={sendCd}
            onOpenMini={openMini}
            hasComposer={hasComposer}
            detectedPreviewUrl={detectedPreviewUrl}
            onOpenPreview={() => {
              if (detectedPreviewUrl) openPreviewTab(detectedPreviewUrl);
            }}
          />

          {hasComposer ? (
            <AgentRunBridge
              openAiDiffTab={openAiDiffTab}
              setAiDiffStatus={setAiDiffStatus}
            />
          ) : null}

          <AnimatePresence>
            {miniOpen && hasComposer ? <AiMiniWindow key="ai-mini" /> : null}
            {askPopup ? (
              <SelectionAskAi
                key="ask-ai-popup"
                x={askPopup.x}
                y={askPopup.y}
                onAsk={onAskFromSelection}
                onDismiss={() => setAskPopup(null)}
              />
            ) : null}
          </AnimatePresence>

          <ShortcutsDialog
            open={shortcutsOpen}
            onOpenChange={setShortcutsOpen}
          />

          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            shortcutHandlers={shortcutHandlers}
          />

          <NewEditorDialog
            open={newEditorOpen}
            onOpenChange={setNewEditorOpen}
            rootPath={primaryRoot ?? home}
            onCreated={(path) => handleOpenFile(path, true)}
          />

          <UpdaterDialog />

          <AlertDialog
            open={pendingCloseTab !== null}
            onOpenChange={(open) => !open && cancelClose()}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Unsaved Changes</AlertDialogTitle>
                <AlertDialogDescription>
                  {tabs.find((t) => t.id === pendingCloseTab)?.title
                    ? `"${
                        tabs.find((t) => t.id === pendingCloseTab)?.title
                      }" has unsaved changes. Close anyway?`
                    : "This file has unsaved changes. Close anyway?"}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={cancelClose}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction onClick={confirmClose}>
                  Close Anyway
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </TooltipProvider>
    </ThemeProvider>
  );

  return <AiComposerProvider>{shell}</AiComposerProvider>;
}
