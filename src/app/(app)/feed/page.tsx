export default function FeedPage() {
  return (
    <section aria-labelledby="feed-title">
      <h1 id="feed-title" className="font-display text-[2rem] leading-tight text-navy">
        Your feed
      </h1>
      <div className="mt-6 rounded-2xl bg-white p-8 text-center shadow-[0_24px_60px_-28px_rgba(10,49,116,0.35)] ring-1 ring-line">
        <p className="text-lg font-bold text-ink">Nothing here yet.</p>
        <p className="mx-auto mt-2 max-w-[44ch] leading-relaxed text-ink-muted">
          Posts from the people you connect with will appear here as they are shared.
        </p>
      </div>
    </section>
  );
}
