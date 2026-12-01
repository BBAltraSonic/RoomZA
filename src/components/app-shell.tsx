"use client";
import { usePathname } from "next/navigation";
import { useNavigationAccount } from "@/features/auth/use-navigation-account";
import { PresenceHeartbeat } from "@/features/presence/presence-heartbeat";
import { Navigation } from "@/components/navigation/navigation";
import { MotionProvider } from "@/lib/motion/provider";
import dynamic from "next/dynamic";
import { NotificationProvider } from "@/features/notifications/notification-provider";

// Toasts load just after the page, keeping Sonner out of every route's first load (see `@/lib/toast`).
const Toaster = dynamic(() => import("./lazy-toaster"), { ssr: false });

/** Shared chrome for every screen; protected data remains server-authorized. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const account = useNavigationAccount(usePathname());
  return <NotificationProvider enabled={account.isAuthenticated}><Navigation {...account} userName={account.userEmail?.split("@")[0]}>
    <PresenceHeartbeat enabled={account.isAuthenticated} />
    <MotionProvider>{children}</MotionProvider>
    <Toaster />
  </Navigation></NotificationProvider>;
}
