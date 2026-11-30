import { SplitHeading } from "./brand";

/** Auth pages: the title on the horizon line, the form on the ground below it. */
export function AuthFrame({ title, width, children }: { title: string; width: string; children: React.ReactNode }) {
  return (
    <>
      <div className="horizon-band pt-8 sm:pt-12">
        <div className={`mx-auto w-full overflow-hidden px-4 ${width}`}>
          <SplitHeading text={title} sunrise className="text-[clamp(2rem,calc((100vw-2rem)/8.8),5rem)]" />
        </div>
      </div>
      <main className={`mx-auto w-full flex-1 px-4 pb-20 pt-6 ${width}`}>{children}</main>
    </>
  );
}
