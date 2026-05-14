import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FolderAddIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useGlobalShortcuts } from "@/modules/shortcuts";
import { useRef } from "react";
import type { ExplorerSearchHandle } from "./ExplorerSearch";
import { RootView } from "./RootView";

type Props = {
  roots: string[];
  onOpenFile: (path: string, pin?: boolean) => void;
  onAddRoot: () => void;
  onRemoveRoot: (path: string) => void;
  onPathRenamed?: (from: string, to: string) => void;
  onPathDeleted?: (path: string) => void;
  onRevealInTerminal?: (path: string) => void;
  onAttachToAgent?: (path: string) => void;
};

export function FileExplorer({
  roots,
  onOpenFile,
  onAddRoot,
  onRemoveRoot,
  onPathRenamed,
  onPathDeleted,
  onRevealInTerminal,
  onAttachToAgent,
}: Props) {
  // The `explorer.search` shortcut focuses the search of the first root.
  // Each RootView still has its own search trigger in its header.
  const firstRootSearchRef = useRef<ExplorerSearchHandle | null>(null);

  useGlobalShortcuts({
    "explorer.search": () => {
      const handle = firstRootSearchRef.current;
      if (!handle) return;
      if (handle.isFocused()) return;
      handle.focus();
    },
  });

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-8 shrink-0 items-center gap-1 border-b border-border/60 px-2">
        <span className="flex-1 truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Project Roots
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="size-6 text-muted-foreground hover:text-foreground"
          onClick={onAddRoot}
          title="Add project root"
          aria-label="Add project root"
        >
          <HugeiconsIcon icon={FolderAddIcon} size={13} strokeWidth={2} />
        </Button>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        {roots.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-6 text-center">
            <div className="text-xs text-muted-foreground">
              No project roots
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={onAddRoot}
            >
              Add a folder
            </Button>
          </div>
        ) : (
          <div className="py-1">
            {roots.map((root, i) => (
              <RootView
                key={root}
                rootPath={root}
                onOpenFile={onOpenFile}
                onPathRenamed={onPathRenamed}
                onPathDeleted={onPathDeleted}
                onRevealInTerminal={onRevealInTerminal}
                onAttachToAgent={onAttachToAgent}
                onRemoveRoot={onRemoveRoot}
                searchHotkeyTarget={i === 0 ? firstRootSearchRef : null}
              />
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
