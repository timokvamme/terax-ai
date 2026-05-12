// Axiom: command palette overlay — opened by double-Shift (Obsidian-style)
// or via the shortcut registry. Lists all registered shortcuts plus any
// ad-hoc commands surfaced through `useCommands().register(...)`.
//
// Keyboard:
//   ↑/↓   navigate
//   Enter run
//   Esc   dismiss
//   typing fuzzy-filters by command label

import { cn } from "@/lib/utils";
import { KEY_SEP } from "@/lib/platform";
import {
  getBindingTokens,
  SHORTCUTS,
} from "@/modules/shortcuts/shortcuts";
import type { ShortcutHandlers } from "@/modules/shortcuts";
import { usePreferencesStore } from "@/modules/settings/preferences";
import { useEffect, useMemo, useRef, useState } from "react";

export type Command = {
  id: string;
  label: string;
  group?: string;
  shortcut?: string;
  run: () => void;
};

type Props = {
  open: boolean;
  onClose: () => void;
  /** Same map useGlobalShortcuts takes. We invoke handlers with a synthetic
   * keydown so anything expecting an event still works. */
  shortcutHandlers: ShortcutHandlers;
  /** Extra commands not in the shortcut registry. */
  extraCommands?: Command[];
};

function fuzzyScore(needle: string, hay: string): number {
  // Tiny fuzzy: sequential char match, weighted by tight clusters.
  if (!needle) return 1;
  const h = hay.toLowerCase();
  const n = needle.toLowerCase();
  let i = 0;
  let score = 0;
  let streak = 0;
  for (const ch of h) {
    if (ch === n[i]) {
      streak += 1;
      score += 1 + streak;
      i += 1;
      if (i >= n.length) break;
    } else {
      streak = 0;
    }
  }
  if (i < n.length) return 0;
  // Reward shorter haystacks for the same match strength.
  return score / Math.max(1, hay.length / 20);
}

export function CommandPalette({
  open,
  onClose,
  shortcutHandlers,
  extraCommands = [],
}: Props) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const userShortcuts = usePreferencesStore((s) => s.shortcuts);

  // Build commands list from shortcut registry + extras.
  const allCommands = useMemo<Command[]>(() => {
    const cmds: Command[] = [];
    for (const s of SHORTCUTS) {
      const handler = shortcutHandlers[s.id];
      if (!handler) continue;
      const bindings = userShortcuts[s.id] || s.defaultBindings;
      const firstBinding = bindings?.[0];
      const shortcut = firstBinding
        ? getBindingTokens(firstBinding).join(KEY_SEP)
        : undefined;
      cmds.push({
        id: s.id,
        label: s.label,
        group: s.group,
        shortcut,
        run: () => handler(new KeyboardEvent("keydown")),
      });
    }
    cmds.push(...extraCommands);
    return cmds;
  }, [shortcutHandlers, userShortcuts, extraCommands]);

  // Filter + sort by fuzzy score.
  const filtered = useMemo(() => {
    const scored = allCommands
      .map((c) => ({ c, s: fuzzyScore(query, c.label) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s);
    return scored.map((x) => x.c);
  }, [allCommands, query]);

  // Reset on open.
  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
      // Defer focus so the input is mounted.
      queueMicrotask(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    // Clamp active when filtered shrinks.
    if (active >= filtered.length) setActive(Math.max(0, filtered.length - 1));
  }, [active, filtered.length]);

  if (!open) return null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(filtered.length - 1, i + 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const cmd = filtered[active];
      if (cmd) {
        onClose();
        // Defer execution so the palette unmounts cleanly first.
        queueMicrotask(cmd.run);
      }
      return;
    }
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-start justify-center bg-black/40 pt-[18vh] backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-axiom-palette
    >
      <div
        className="w-[560px] max-w-[90vw] overflow-hidden rounded-xl border border-border/60 bg-popover text-popover-foreground shadow-2xl"
        onKeyDown={onKeyDown}
      >
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find command..."
          className="w-full border-b border-border/40 bg-transparent px-4 py-3 text-sm outline-none placeholder:text-muted-foreground"
        />
        <ul className="max-h-[55vh] overflow-y-auto py-1">
          {filtered.length === 0 && (
            <li className="px-4 py-3 text-xs text-muted-foreground">
              No matching commands.
            </li>
          )}
          {filtered.map((cmd, i) => (
            <li
              key={cmd.id}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                onClose();
                queueMicrotask(cmd.run);
              }}
              className={cn(
                "flex cursor-pointer items-center gap-3 px-4 py-2 text-sm",
                i === active
                  ? "bg-accent text-accent-foreground"
                  : "hover:bg-accent/50",
              )}
            >
              {cmd.group && (
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                  {cmd.group}
                </span>
              )}
              <span className="flex-1 truncate">{cmd.label}</span>
              {cmd.shortcut && (
                <span className="font-mono text-[11px] text-muted-foreground">
                  {cmd.shortcut}
                </span>
              )}
            </li>
          ))}
        </ul>
        <div className="border-t border-border/40 px-4 py-2 text-[10px] text-muted-foreground">
          <kbd className="font-mono">↑↓</kbd> navigate ·{" "}
          <kbd className="font-mono">Enter</kbd> run ·{" "}
          <kbd className="font-mono">Esc</kbd> close ·{" "}
          <kbd className="font-mono">Shift Shift</kbd> toggle
        </div>
      </div>
    </div>
  );
}
