"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Code2, Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";

export function EmbedWidgetCard() {
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const snippet = `<script src="${origin}/widget.js" data-widget-url="${origin}/widget" async></script>`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      toast.success("Embed snippet copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Unable to copy automatically — select the snippet to copy.");
    }
  };

  return (
    <section
      id="widget-embed"
      className="bg-surface border border-border rounded-md p-5 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="w-9 h-9 rounded bg-primary-container text-primary flex items-center justify-center shrink-0">
            <Code2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-title text-title-md text-dark-text">
              Embeddable No-Login Chat Widget
            </h2>
            <p className="font-body text-body-sm text-secondary-text">
              Paste this single script into any website. Visitors enter Name &amp;
              Email once—AI resolves routine issues and escalates exceptions to
              your Employee Workspace.
            </p>
          </div>
        </div>

        <Link
          href="/widget"
          target="_blank"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-border bg-background hover:border-primary text-dark-text font-label text-label-sm transition-colors"
        >
          <span>Open Live Widget</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-background border border-border rounded p-3">
        <code className="flex-1 font-mono text-mono-sm text-dark-text overflow-x-auto whitespace-nowrap">
          {snippet}
        </code>
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={() => void handleCopy()}
          className="shrink-0"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Copy Snippet</span>
            </>
          )}
        </Button>
      </div>
    </section>
  );
}
