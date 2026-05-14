import { useCallback, useEffect, useMemo, useRef } from "react";
import type { Tab } from "./useTabs";

type Result = {
  inheritedCwdForNewTab: () => string | undefined;
};

/**
 * Reduced from the legacy shape: explorer-root ownership is **not** here
 * anymore — explorer root is workspace-pinned (Feature A territory).
 * This hook now only computes the cwd a freshly spawned terminal should
 * inherit, based on the currently focused terminal (if any) or the last
 * terminal cwd seen.
 */
export function useWorkspaceCwd(
  focusedTab: Tab | undefined,
  tabs: Tab[],
  home: string | null,
): Result {
  const lastTerminalCwd = useRef<string | null>(null);

  useEffect(() => {
    if (focusedTab?.kind === "terminal" && focusedTab.cwd) {
      lastTerminalCwd.current = focusedTab.cwd;
    }
  }, [focusedTab]);

  const inheritedCwdForNewTab = useCallback((): string | undefined => {
    if (focusedTab?.kind === "terminal" && focusedTab.cwd) return focusedTab.cwd;
    if (lastTerminalCwd.current) return lastTerminalCwd.current;
    const anyTerm = tabs.find((t) => t.kind === "terminal" && t.cwd);
    if (anyTerm?.kind === "terminal" && anyTerm.cwd) return anyTerm.cwd;
    return home ?? undefined;
  }, [focusedTab, tabs, home]);

  return useMemo(
    () => ({ inheritedCwdForNewTab }),
    [inheritedCwdForNewTab],
  );
}
