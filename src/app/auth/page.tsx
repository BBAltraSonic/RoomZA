import type { Metadata } from "next";
import Link from "next/link";

import { AuthForm } from "@/app/auth/auth-form";
import { BrandLogo } from "@/components/brand-logo";
import { safeRedirectPath } from "@/lib/redirects";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in or create your Pinpoint account.",
  robots: { index: false, follow: false },
};

type AuthPageProps = {
  searchParams: Promise<{
    error?: string;
    redirect?: string;
    reset?: string;
  }>;
};

export default async function AuthPage({ searchParams }: AuthPageProps) {
  const params = await searchParams;
  const redirectPath = safeRedirectPath(params.redirect, "/");
  const message = params.error === "setup"
    ? { tone: "error" as const, text: "We couldn’t finish setting up your account. Sign in again to retry." }
    : params.error === "callback"
    ? { tone: "error" as const, text: "Sign-in didn’t finish. Please try again." }
    : params.reset === "complete"
      ? { tone: "success" as const, text: "Password updated. Sign in with your new password." }
      : null;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10 text-foreground">
      <div className="w-full max-w-[25rem]">
        <Link className="mb-6 inline-flex min-h-11 items-center rounded-md text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" href="/">
          <BrandLogo size={22} nameClassName="text-lg font-bold tracking-tight" />
        </Link>
        <div className="rounded-[var(--radius-panel)] border border-border bg-panel p-6 shadow-[var(--shadow-card)] sm:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-tight text-ink" tabIndex={-1}>
              Continue to Pinpoint
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Save homes, message listers and manage your listings from one account.
            </p>
          </div>
          {message ? (
            <p
              className={
                message.tone === "success"
                  ? "mb-4 rounded-md border border-status-success-border bg-status-success-surface px-3 py-2 text-sm text-status-success-text"
                  : "mb-4 rounded-md border border-status-error-border bg-status-error-surface px-3 py-2 text-sm text-status-error-text"
              }
              role={message.tone === "success" ? "status" : "alert"}
            >
              {message.text}
            </p>
          ) : null}
          <AuthForm redirectPath={redirectPath} />
        </div>
      </div>
    </main>
  );
}
