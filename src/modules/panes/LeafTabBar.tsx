import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WindowControls } from "@/components/WindowControls";
import { fmtShortcut, IS_MAC, MOD_KEY, USE_CUSTOM_WINDOW_CONTROLS } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { fileIconUrl } from "@/modules/explorer/lib/iconResolver";
import type { EditorTab, Tab } from "@/modules/tabs";
import {
  Cancel01Icon,
  ComputerTerminal02Icon,
  GitCompareIcon,
  Globe02Icon,
  GridViewIcon,
  KeyboardIcon,
  LayoutTwoColumnIcon,
  LayoutTwoRowIcon,
  PencilEdit02Icon,
  PlusSignIcon,
  Settings01Icon,
  SidebarLeftIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useRef } from "react";

/** The MIME type used for the drag-tab-between-leaves payload. */
const DRAG_MIME = "application/x-terax-tab";

type Props = {
  leafId: number;
  tabIds: number[];
  activeTabId: number | null;
  /** O(1) tab id → tab object lookup. */
  tabsById: Map<number, Tab>;
  focused: boolean;
  /** True when this leaf is the visual top-left in the workspace.
   *  Drives the macOS traffic-light inset and the sidebar toggle. */
  isTopLeft: boolean;
  /** True for the visual top-right leaf — gets the global chrome
   *  (settings, shortcuts, WindowControls on non-mac). */
  isTopRight: boolean;
  onSelect: (tabId: number) => void;
  onClose: (tabId: number) => void;
  onPin: (tabId: number) => void;
  onNewTerminal: () => void;
  onNewEditor: () => void;
  onNewPreview: () => void;
  onSplitRight: () => void;
  onSplitDown: () => void;
  canSplit: boolean;
  /** Chrome callbacks — only invoked from the top-left / top-right leaf. */
  onToggleSidebar: () => void;
  onOpenShortcuts: () => void;
  onOpenSettings: () => void;
  /** Activate the leaf when its empty drag-region is clicked or the user
   *  interacts with a tab. */
  onFocus: () => void;
  /** Drop handler — a tab id dragged from another leaf was dropped here. */
  onDropTab: (tabId: number) => void;
};

export function LeafTabBar({
  leafId,
  tabIds,
  activeTabId,
  tabsById,
  focused,
  isTopLeft,
  isTopRight,
  onSelect,
  onClose,
  onPin,
  onNewTerminal,
  onNewEditor,
  onNewPreview,
  onSplitRight,
  onSplitDown,
  canSplit,
  onToggleSidebar,
  onOpenShortcuts,
  onOpenSettings,
  onFocus,
  onDropTab,
}: Props) {
  const tabs = tabIds
    .map((id) => tabsById.get(id))
    .filter((t): t is Tab => t !== undefined);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Horizontal wheel scroll without holding shift.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      if (el.scrollWidth <= el.clientWidth) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Keep the active tab visible after selection / open.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || activeTabId === null) return;
    const active = el.querySelector<HTMLElement>(
      `[data-tab-id="${activeTabId}"]`,
    );
    active?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeTabId, tabIds.length]);

  return (
    <div
      // Empty strip is the drag region. Tabs / buttons stop propagation —
      // see TERAX.md gotcha "Drag-region correctness".
      data-tauri-drag-region
      data-leaf-tab-bar={leafId}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(DRAG_MIME)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
        }
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes(DRAG_MIME)) return;
        const raw = e.dataTransfer.getData(DRAG_MIME);
        const tabId = Number(raw);
        if (!Number.isFinite(tabId)) return;
        e.preventDefault();
        onDropTab(tabId);
      }}
      onMouseDown={(e) => {
        // Activating the empty region focuses the leaf so subsequent
        // shortcuts (split/new tab) target this pane.
        if (e.target === e.currentTarget) onFocus();
      }}
      className={cn(
        "flex h-9 shrink-0 items-center gap-1.5 border-b border-border/60 bg-card select-none",
        focused ? "bg-card" : "bg-card/95",
        isTopLeft && IS_MAC ? "pl-20" : "pl-1.5",
        isTopRight ? "pr-0" : "pr-1",
      )}
    >
      {isTopLeft && (
        <Button
          onClick={onToggleSidebar}
          title="Toggle sidebar"
          variant="ghost"
          size="icon-sm"
          className="shrink-0 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <HugeiconsIcon icon={SidebarLeftIcon} size={16} strokeWidth={1.75} />
        </Button>
      )}

      <div
        ref={scrollRef}
        data-tauri-drag-region
        className="min-w-0 flex-1 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div className="flex w-max items-center gap-0.5">
          <Tabs
            value={activeTabId !== null ? String(activeTabId) : ""}
            onValueChange={(v) => {
              if (!v) return;
              onSelect(Number(v));
            }}
          >
            <TabsList className="h-7 w-max gap-0.5 bg-transparent p-0">
              {tabs.map((t) => {
                const isPreview =
                  t.kind === "editor" && (t as EditorTab).preview;
                return (
                  <TabsTrigger
                    key={t.id}
                    value={String(t.id)}
                    data-tab-id={t.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(DRAG_MIME, String(t.id));
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDoubleClick={() => isPreview && onPin(t.id)}
                    className={cn(
                      "group h-7 shrink-0 gap-1.5 rounded-md text-xs text-muted-foreground transition-colors data-[state=active]:bg-accent data-[state=active]:text-foreground hover:text-foreground/80 justify-between ps-2! pe-1!",
                    )}
                  >
                    <span className="flex items-center gap-1.5 truncate max-w-64">
                      <TabIcon tab={t} />
                      <span className={cn("truncate", isPreview && "italic")}>
                        {labelFor(t)}
                      </span>
                      {t.kind === "editor" && t.dirty ? (
                        <span
                          aria-label="Unsaved changes"
                          className="size-1.5 shrink-0 rounded-full bg-foreground/70"
                        />
                      ) : null}
                    </span>
                    <span
                      role="button"
                      aria-label="Close tab"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClose(t.id);
                      }}
                      className="rounded p-0.5 opacity-0 transition-opacity hover:bg-accent hover:opacity-100 group-hover:opacity-60"
                    >
                      <HugeiconsIcon
                        icon={Cancel01Icon}
                        size={11}
                        strokeWidth={2}
                      />
                    </span>
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 shrink-0 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                title="New tab"
                onClick={onFocus}
              >
                <HugeiconsIcon
                  icon={PlusSignIcon}
                  size={14}
                  strokeWidth={2}
                />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-44">
              <DropdownMenuItem onSelect={() => onNewTerminal()}>
                <HugeiconsIcon
                  icon={ComputerTerminal02Icon}
                  size={14}
                  strokeWidth={1.75}
                />
                <span className="flex-1">Terminal</span>
                <span className="text-xs text-muted-foreground">
                  {fmtShortcut(MOD_KEY, "T")}
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onNewEditor()}>
                <HugeiconsIcon
                  icon={PencilEdit02Icon}
                  size={14}
                  strokeWidth={1.75}
                />
                <span className="flex-1">Editor</span>
                <span className="text-xs text-muted-foreground">
                  {fmtShortcut(MOD_KEY, "E")}
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onNewPreview()}>
                <HugeiconsIcon icon={Globe02Icon} size={14} strokeWidth={1.75} />
                <span className="flex-1">Preview</span>
                <span className="text-xs text-muted-foreground">
                  {fmtShortcut(MOD_KEY, "P")}
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div data-tauri-drag-region className="h-full min-w-2 flex-1" />

      <div className="flex shrink-0 items-center gap-0.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className="shrink-0 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
              title="Split pane"
              disabled={!canSplit}
              onClick={onFocus}
            >
              <HugeiconsIcon icon={GridViewIcon} size={16} strokeWidth={1.75} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-40">
            <DropdownMenuItem onSelect={onSplitRight}>
              <HugeiconsIcon
                icon={LayoutTwoColumnIcon}
                size={14}
                strokeWidth={1.75}
              />
              <span className="flex-1">Split right</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onSplitDown}>
              <HugeiconsIcon
                icon={LayoutTwoRowIcon}
                size={14}
                strokeWidth={1.75}
              />
              <span className="flex-1">Split down</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {isTopRight && (
          <>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 shrink-0 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
              onClick={onOpenShortcuts}
              title="Keyboard shortcuts"
            >
              <HugeiconsIcon
                icon={KeyboardIcon}
                size={16}
                strokeWidth={1.75}
              />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 shrink-0 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
              onClick={onOpenSettings}
              title="Settings"
            >
              <HugeiconsIcon
                icon={Settings01Icon}
                size={15}
                strokeWidth={1.75}
              />
            </Button>
            {USE_CUSTOM_WINDOW_CONTROLS && (
              <>
                <span className="ml-1 h-5 w-px shrink-0 bg-border" />
                <WindowControls />
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function TabIcon({ tab }: { tab: Tab }) {
  if (tab.kind === "editor") {
    const url = fileIconUrl(tab.title);
    return url ? <img src={url} alt="" className="size-3.5 shrink-0" /> : null;
  }
  if (tab.kind === "preview") {
    return (
      <HugeiconsIcon
        icon={Globe02Icon}
        size={14}
        strokeWidth={2}
        className="shrink-0"
      />
    );
  }
  if (tab.kind === "ai-diff") {
    return (
      <HugeiconsIcon
        icon={GitCompareIcon}
        size={14}
        strokeWidth={2}
        className="shrink-0 text-yellow-600 dark:text-yellow-400"
      />
    );
  }
  return (
    <HugeiconsIcon
      icon={ComputerTerminal02Icon}
      size={14}
      strokeWidth={2}
      className="shrink-0"
    />
  );
}

function labelFor(t: Tab): string {
  if (t.kind === "editor") return t.title;
  if (t.kind === "preview") return t.title;
  if (t.kind === "ai-diff") return t.title;
  if (!t.cwd) return t.title;
  const parts = t.cwd.split(/[\\/]/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : "/";
}
