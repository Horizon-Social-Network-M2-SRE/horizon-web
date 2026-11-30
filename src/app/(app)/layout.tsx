import Link from "next/link";
import { Logo } from "@/components/brand/brand";
import { SessionGate } from "./session-gate";
import { SignOutButton } from "./sign-out-button";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col bg-navy-50">
      <header className="sticky top-0 z-10 bg-navy">
        <div className="mx-auto flex h-16 w-full max-w-[1180px] items-center justify-between gap-4 px-4 sm:px-8">
          <Link href="/feed" aria-label="Horizon Social Network, your feed" className="press">
            <Logo priority className="w-[120px] sm:w-[140px]" />
          </Link>
          <nav className="flex items-center gap-2 sm:gap-4">
            <Link href="/feed" className="px-2 text-sm font-bold text-white underline-offset-4 hover:underline">
              Feed
            </Link>
            <SignOutButton />
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8">
        <SessionGate>{children}</SessionGate>
      </main>
    </div>
  );
}
