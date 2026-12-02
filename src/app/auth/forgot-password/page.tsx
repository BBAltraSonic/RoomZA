import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { BrandLogo } from "@/components/brand-logo";

import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = {
  title: "Reset password",
  description: "Request a password reset link for your Pinpoint account.",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10 text-foreground">
      <div className="w-full max-w-[25rem]">
        <Link className="mb-6 inline-flex min-h-11 items-center rounded-md text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" href="/">
          <BrandLogo size={22} nameClassName="text-lg font-bold tracking-tight" />
        </Link>
        <div className="rounded-[var(--radius-panel)] border border-border bg-panel p-6 shadow-[var(--shadow-card)] sm:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">Reset your password</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Enter your email and we&apos;ll send you a secure link to choose a new password.
            </p>
          </div>
          <ForgotPasswordForm />
          <Link
            href="/auth"
            className="mt-6 inline-flex items-center gap-2 justify-self-center text-sm font-medium text-forest underline-offset-4 hover:underline"
          >
            <ArrowLeft className="size-4" />
            Back to sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
