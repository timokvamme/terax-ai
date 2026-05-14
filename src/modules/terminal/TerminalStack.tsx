import { cn } from "@/lib/utils";
import type { Tab } from "@/modules/tabs";
import type { SearchAddon } from "@xterm/addon-search";
import { useEffect, useRef } from "react";
import { TerminalPane, type TerminalPaneHandle } from "./TerminalPane";
import { type TeraxOpenInput } from "./lib/useTerminalSession";

type Props = {
  /** Tabs already scoped to this leaf. */
  tabs: Tab[];
  /** Tab id currently visible in this leaf (or null when the leaf is empty). */
  activeTabId: number | null;
  /** This leaf is the focused leaf in the workspace — feeds TerminalPane.focused. */
  leafFocused: boolean;
  registerHandle: (tabId: number, handle: TerminalPaneHandle | null) => void;
  onSearchReady: (tabId: number, addon: SearchAddon) => void;
  onCwd: (tabId: number, cwd: string) => void;
  onDetectedLocalUrl: (tabId: number, url: string) => void;
  onExit: (tabId: number, code: number) => void;
  onTeraxOpen?: (tabId: number, input: TeraxOpenInput) => void;
};

type Bundle = {
  setRef: (h: TerminalPaneHandle | null) => void;
  onSearch: (addon: SearchAddon) => void;
  onCwd: (cwd: string) => void;
  onDetectedUrl: (url: string) => void;
  onExit: (code: number) => void;
  onTeraxOpen: (input: TeraxOpenInput) => void;
};

export function TerminalStack({
  tabs,
  activeTabId,
  leafFocused,
  registerHandle,
  onSearchReady,
  onCwd,
  onDetectedLocalUrl,
  onExit,
  onTeraxOpen,
}: Props) {
  const terminals = tabs.filter((t) => t.kind === "terminal");

  const registerRef = useRef(registerHandle);
  const searchReadyRef = useRef(onSearchReady);
  const cwdRef = useRef(onCwd);
  const detectedUrlRef = useRef(onDetectedLocalUrl);
  const exitRef = useRef(onExit);
  const teraxOpenRef = useRef(onTeraxOpen);
  useEffect(() => {
    registerRef.current = registerHandle;
  }, [registerHandle]);
  useEffect(() => {
    searchReadyRef.current = onSearchReady;
  }, [onSearchReady]);
  useEffect(() => {
    cwdRef.current = onCwd;
  }, [onCwd]);
  useEffect(() => {
    detectedUrlRef.current = onDetectedLocalUrl;
  }, [onDetectedLocalUrl]);
  useEffect(() => {
    exitRef.current = onExit;
  }, [onExit]);
  useEffect(() => {
    teraxOpenRef.current = onTeraxOpen;
  }, [onTeraxOpen]);

  const bundles = useRef(new Map<number, Bundle>());
  const getBundle = (tabId: number): Bundle => {
    let b = bundles.current.get(tabId);
    if (!b) {
      b = {
        setRef: (h) => registerRef.current(tabId, h),
        onSearch: (addon) => searchReadyRef.current(tabId, addon),
        onCwd: (cwd) => cwdRef.current(tabId, cwd),
        onDetectedUrl: (url) => detectedUrlRef.current(tabId, url),
        onExit: (code) => exitRef.current(tabId, code),
        onTeraxOpen: (input) => teraxOpenRef.current?.(tabId, input),
      };
      bundles.current.set(tabId, b);
    }
    return b;
  };

  useEffect(() => {
    const live = new Set(terminals.map((t) => t.id));
    for (const id of bundles.current.keys()) {
      if (!live.has(id)) bundles.current.delete(id);
    }
  }, [terminals]);

  if (terminals.length === 0) return null;
  return (
    <div className="relative h-full w-full">
      {terminals.map((t) => {
        const visible = t.id === activeTabId;
        const b = getBundle(t.id);
        return (
          <div
            key={t.id}
            className={cn(
              "absolute inset-0",
              !visible && "invisible pointer-events-none",
            )}
            aria-hidden={!visible}
          >
            <TerminalPane
              leafId={t.id}
              visible={visible}
              focused={visible && leafFocused}
              initialCwd={t.kind === "terminal" ? t.cwd : undefined}
              ref={b.setRef}
              onSearchReady={(_id, addon) => b.onSearch(addon)}
              onCwd={(_id, cwd) => b.onCwd(cwd)}
              onDetectedLocalUrl={(_id, url) => b.onDetectedUrl(url)}
              onExit={(_id, code) => b.onExit(code)}
              onTeraxOpen={(_id, input) => b.onTeraxOpen(input)}
            />
          </div>
        );
      })}
    </div>
  );
}
