import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  canonicalRoot,
  DEFAULT_WORKSPACE,
  loadWorkspaceFile,
  saveProjectRoots,
} from "./store";

export type UseProjectRoots = {
  roots: string[];
  hydrated: boolean;
  addRoot: () => Promise<string | null>;
  addRootPath: (path: string) => void;
  removeRoot: (path: string) => void;
};

export function useProjectRoots(): UseProjectRoots {
  const [roots, setRoots] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const workspaceRef = useRef<string>(DEFAULT_WORKSPACE);

  useEffect(() => {
    let alive = true;
    void loadWorkspaceFile().then((file) => {
      if (!alive) return;
      workspaceRef.current = file.activeWorkspace;
      const list = file.workspaces[file.activeWorkspace]?.projectRoots ?? [];
      setRoots(list);
      setHydrated(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const persist = useCallback((next: string[]) => {
    void saveProjectRoots(workspaceRef.current, next);
  }, []);

  const addRootPath = useCallback(
    (path: string) => {
      const canonical = canonicalRoot(path);
      if (!canonical) return;
      setRoots((prev) => {
        if (prev.includes(canonical)) return prev;
        const next = [...prev, canonical];
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const addRoot = useCallback(async (): Promise<string | null> => {
    const picked = await openDialog({ directory: true, multiple: false });
    if (typeof picked !== "string" || !picked) return null;
    const canonical = canonicalRoot(picked);
    addRootPath(canonical);
    return canonical;
  }, [addRootPath]);

  const removeRoot = useCallback(
    (path: string) => {
      const canonical = canonicalRoot(path);
      setRoots((prev) => {
        if (!prev.includes(canonical)) return prev;
        const next = prev.filter((r) => r !== canonical);
        persist(next);
        return next;
      });
    },
    [persist],
  );

  return { roots, hydrated, addRoot, addRootPath, removeRoot };
}
