"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RefreshCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Piko } from "@/features/piko/piko";
import { SUPPORT_EMAIL, supportMailto } from "@/features/trust/support";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Pinpoints app route render failed", {
      name: error.name,
      message: error.message,
      digest: error.digest,
    });
  }, [error]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10 text-foreground">
      <section role="alert" className="flex w-full max-w-sm flex-col items-center text-center">
        <Piko mood="noResults" height={120} />
        <h1 className="mt-5 text-xl font-semibold tracking-tight text-ink">This page didn’t load</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          It’s usually a dropped connection. Try again, or head back to the map.
        </p>
        <div className="mt-6 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
          <Button type="button" onClick={reset} className="h-11 px-5">
            <RefreshCcw className="size-4" aria-hidden="true" />
            Try again
          </Button>
          <Button variant="outline" render={<Link href="/" />} className="h-11 px-5">
            Back to map
          </Button>
        </div>
        <p className="mt-6 text-xs leading-5 text-muted-foreground">
          Still stuck?{" "}
          <a
            className="font-medium text-ink underline underline-offset-4"
            href={supportMailto(error.digest ? `Page error ${error.digest}` : "Page error")}
          >
            Email {SUPPORT_EMAIL}
          </a>
          {error.digest ? <span className="block">Reference {error.digest}</span> : null}
        </p>
      </section>
    </main>
  );
}
