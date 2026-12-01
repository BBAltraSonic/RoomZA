"use client";

import * as sonner from "sonner";
import { useEffect } from "react";

import { toasterMounted } from "@/lib/toast";

/** Sonner's Toaster, loaded after the page (see `@/lib/toast`). */
export default function LazyToaster() {
  useEffect(() => { toasterMounted(sonner); }, []);
  return <sonner.Toaster richColors position="top-right" toastOptions={{ classNames: { toast: "motion-toast" } }} />;
}
