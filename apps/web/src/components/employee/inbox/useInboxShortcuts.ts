"use client";

import { useEffect } from "react";

interface UseInboxShortcutsOptions {
  onOpenCommandPalette: () => void;
  onToggleLeftPane: () => void;
  onToggleRightPane: () => void;
  onNextThread: () => void;
  onPrevThread: () => void;
  onToggleNoteMode: () => void;
  onFocusComposer: () => void;
  onOpenShortcuts: () => void;
  onEscape: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === "input" ||
    tag === "textarea" ||
    tag === "select" ||
    target.isContentEditable
  );
}

export function useInboxShortcuts({
  onOpenCommandPalette,
  onToggleLeftPane,
  onToggleRightPane,
  onNextThread,
  onPrevThread,
  onToggleNoteMode,
  onFocusComposer,
  onOpenShortcuts,
  onEscape,
}: UseInboxShortcutsOptions) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key;
      const lower = key.toLowerCase();
      const mod = event.ctrlKey || event.metaKey;

      if (key === "Escape") {
        onEscape();
        return;
      }

      if (mod && !event.altKey && !event.shiftKey && lower === "k") {
        event.preventDefault();
        onOpenCommandPalette();
        return;
      }

      if (mod && event.altKey && lower === "p") {
        event.preventDefault();
        onToggleNoteMode();
        return;
      }

      if (event.altKey && !mod && lower === "j") {
        event.preventDefault();
        onFocusComposer();
        return;
      }

      if (event.altKey && !mod && key === "ArrowDown") {
        event.preventDefault();
        onNextThread();
        return;
      }

      if (event.altKey && !mod && key === "ArrowUp") {
        event.preventDefault();
        onPrevThread();
        return;
      }

      if (isEditableTarget(event.target)) {
        return;
      }

      if (!mod && !event.altKey && key === "[") {
        event.preventDefault();
        onToggleLeftPane();
        return;
      }

      if (!mod && !event.altKey && key === "]") {
        event.preventDefault();
        onToggleRightPane();
        return;
      }

      if (!mod && !event.altKey && (key === "?" || (event.shiftKey && key === "/"))) {
        event.preventDefault();
        onOpenShortcuts();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    onEscape,
    onFocusComposer,
    onNextThread,
    onOpenCommandPalette,
    onOpenShortcuts,
    onPrevThread,
    onToggleLeftPane,
    onToggleNoteMode,
    onToggleRightPane,
  ]);
}
