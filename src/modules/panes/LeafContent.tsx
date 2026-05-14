import { cn } from "@/lib/utils";
import { AiDiffStack, EditorStack, type EditorPaneHandle } from "@/modules/editor";
import { PreviewStack, type PreviewPaneHandle } from "@/modules/preview";
import type { Tab } from "@/modules/tabs";
import {
  TerminalStack,
  type TerminalPaneHandle,
  type TeraxOpenInput,
} from "@/modules/terminal";
import type { SearchAddon } from "@xterm/addon-search";

type Props = {
  tabs: Tab[];
  activeTabId: number | null;
  leafFocused: boolean;
  registerTerminalHandle: (
    tabId: number,
    h: TerminalPaneHandle | null,
  ) => void;
  registerEditorHandle: (id: number, h: EditorPaneHandle | null) => void;
  registerPreviewHandle: (id: number, h: PreviewPaneHandle | null) => void;
  onTerminalSearchReady: (tabId: number, addon: SearchAddon) => void;
  onTerminalCwd: (tabId: number, cwd: string) => void;
  onTerminalDetectedLocalUrl: (tabId: number, url: string) => void;
  onTerminalExit: (tabId: number, code: number) => void;
  onTeraxOpen: (tabId: number, input: TeraxOpenInput) => void;
  onEditorDirty: (id: number, dirty: boolean) => void;
  onEditorCloseTab: (id: number) => void;
  onPreviewUrlChange: (id: number, url: string) => void;
  onAiDiffAccept: (approvalId: string) => void;
  onAiDiffReject: (approvalId: string) => void;
};

export function LeafContent({
  tabs,
  activeTabId,
  leafFocused,
  registerTerminalHandle,
  registerEditorHandle,
  registerPreviewHandle,
  onTerminalSearchReady,
  onTerminalCwd,
  onTerminalDetectedLocalUrl,
  onTerminalExit,
  onTeraxOpen,
  onEditorDirty,
  onEditorCloseTab,
  onPreviewUrlChange,
  onAiDiffAccept,
  onAiDiffReject,
}: Props) {
  const active = tabs.find((t) => t.id === activeTabId) ?? null;
  const kind = active?.kind ?? null;
  return (
    <div className="relative h-full min-h-0 w-full">
      <div
        className={cn(
          "absolute inset-0 px-3 pt-2 pb-2",
          kind !== "terminal" && "invisible pointer-events-none",
        )}
        aria-hidden={kind !== "terminal"}
      >
        <TerminalStack
          tabs={tabs}
          activeTabId={activeTabId}
          leafFocused={leafFocused}
          registerHandle={registerTerminalHandle}
          onSearchReady={onTerminalSearchReady}
          onCwd={onTerminalCwd}
          onDetectedLocalUrl={onTerminalDetectedLocalUrl}
          onExit={onTerminalExit}
          onTeraxOpen={onTeraxOpen}
        />
      </div>
      <div
        className={cn(
          "absolute inset-0 px-3 pt-2 pb-2",
          kind !== "editor" && "invisible pointer-events-none",
        )}
        aria-hidden={kind !== "editor"}
      >
        <EditorStack
          tabs={tabs}
          activeTabId={activeTabId}
          registerHandle={registerEditorHandle}
          onDirtyChange={onEditorDirty}
          onCloseTab={onEditorCloseTab}
        />
      </div>
      <div
        className={cn(
          "absolute inset-0 px-3 pt-2 pb-2",
          kind !== "preview" && "invisible pointer-events-none",
        )}
        aria-hidden={kind !== "preview"}
      >
        <PreviewStack
          tabs={tabs}
          activeTabId={activeTabId}
          registerHandle={registerPreviewHandle}
          onUrlChange={onPreviewUrlChange}
        />
      </div>
      <div
        className={cn(
          "absolute inset-0 px-3 pt-2 pb-2",
          kind !== "ai-diff" && "invisible pointer-events-none",
        )}
        aria-hidden={kind !== "ai-diff"}
      >
        <AiDiffStack
          tabs={tabs}
          activeTabId={activeTabId}
          onAccept={onAiDiffAccept}
          onReject={onAiDiffReject}
        />
      </div>
    </div>
  );
}
