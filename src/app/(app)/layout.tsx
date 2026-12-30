import Link from "next/link";
import { HeaderNav, TabBar } from "@/components/app-nav";
import { Logo } from "@/components/brand/brand";
import { NAV_ITEMS } from "./nav-items";
import { SessionGate } from "./session-gate";
import { SignOutButton } from "./sign-out-button";

// A phone shows a tab bar once there is more than one page to switch between.
const hasTabBar = NAV_ITEMS.length > 1;

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col bg-navy-50">
      <header className="sticky top-0 z-10 bg-navy">
        <div className="mx-auto flex h-16 w-full max-w-[1180px] items-center justify-between gap-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(2rem,env(safe-area-inset-left))] sm:pr-[max(2rem,env(safe-area-inset-right))]">
          <Link href="/feed" aria-label="Horizon Social Network, your feed" className="press">
            <Logo priority className="w-[120px] sm:w-[140px]" />
          </Link>
          <div className="flex items-center gap-2 sm:gap-4">
            <HeaderNav />
            <SignOutButton />
          </div>
        </div>
      </header>
      {/* Each page has its own width, not main: Next keeps the last pages here, hidden, so a rule on main
          that looks for data-wide still finds the feed after leaving it. 640px + 2 gutters = 672px. */}
      <main className={`mx-auto w-full max-w-[1180px] flex-1 *:mx-auto *:max-w-[640px] lg:*:data-wide:max-w-none pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] lg:pl-[max(2rem,env(safe-area-inset-left))] lg:pr-[max(2rem,env(safe-area-inset-right))] py-6 sm:py-8 ${hasTabBar ? "pb-24 sm:pb-8" : ""}`}>
        <SessionGate>{children}</SessionGate>
      </main>
      <TabBar />
    </div>
  );
}
