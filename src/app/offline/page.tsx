import type { Metadata } from "next";
import Link from "next/link";
import { SkyHeader } from "@/components/brand/brand";
import { AuthFrame } from "@/components/brand/auth-frame";
import { Panel } from "@/components/ui/panel";

export const metadata: Metadata = { title: "Offline" };

/**
 * Shown by the service worker (public/sw.js) when a page cannot load without the network. Static
 * and outside the signed-in pages: it reads nothing from the API and needs no session.
 */
export default function OfflinePage() {
  return (
    <div className="flex flex-1 flex-col bg-navy-50">
      <div className="bg-navy">
        <SkyHeader />
      </div>
      <AuthFrame title="You are offline." width="max-w-[520px]">
        <Panel className="p-6 text-center sm:p-8">
          <p className="text-lg font-bold text-ink">Horizon needs the network to show your feed.</p>
          <p className="mx-auto mt-2 max-w-[40ch] leading-relaxed text-ink-muted">
            Your feed is never stored on this device. Check your connection, then try again.
          </p>
          <Link
            href="/feed"
            className="press mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-gold px-7 text-base font-bold text-navy-950 shadow-[0_10px_24px_-12px_rgba(250,182,0,0.8)] hover:bg-gold-200"
          >
            Try again
          </Link>
        </Panel>
      </AuthFrame>
    </div>
  );
}
