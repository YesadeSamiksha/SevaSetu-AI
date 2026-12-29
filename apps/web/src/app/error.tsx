"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled application error:", error.message);
  }, [error]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="bg-surface border border-border rounded-md p-6 max-w-md w-full text-center flex flex-col gap-3">
        <h2 className="font-headline text-headline-sm text-dark-text">
          Something went wrong
        </h2>
        <p className="font-body text-body-sm text-secondary-text">
          An unexpected error occurred while rendering this view.
        </p>
        <div className="pt-2 flex justify-center">
          <Button type="button" variant="primary" size="md" onClick={reset}>
            Try again
          </Button>
        </div>
      </div>
    </div>
  );
}
