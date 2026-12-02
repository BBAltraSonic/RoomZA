import type { Metadata } from "next";
import Link from "next/link";

import { BrandLogo } from "@/components/brand-logo";

import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = {
  title: "Choose a new password",
  description: "Set a new password for your Pinpoint account.",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10 text-foreground">
      <div className="w-full max-w-[25rem]">
        <Link className="mb-6 inline-flex min-h-11 items-center rounded-md text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" href="/">
          <BrandLogo size={22} nameClassName="text-lg font-bold tracking-tight" />
        </Link>
        <div className="rounded-[var(--radius-panel)] border border-border bg-panel p-6 shadow-[var(--shadow-card)] sm:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">Choose a new password</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Pick a strong password you don&apos;t use anywhere else.
            </p>
          </div>
          <ResetPasswordForm />
        </div>
      </div>
    </main>
  );
}
