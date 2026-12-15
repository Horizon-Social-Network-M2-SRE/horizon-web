import { CreatePost } from "@/components/feed/create-post";
import { FeedList } from "@/components/feed/feed-list";
import { PeopleSearch } from "@/components/people/people-search";
import { PageHeading } from "@/components/ui/page-heading";

export default function FeedPage() {
  return (
    // data-wide: the signed-in layout gives this page the full width on a desktop (DESIGN.md, Layout).
    <div data-wide className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
      <section aria-labelledby="feed-title">
        <PageHeading id="feed-title">Your feed</PageHeading>
        <div className="mt-6">
          <CreatePost />
        </div>
        <div className="mt-6">
          <FeedList />
        </div>
      </section>
      {/* Desktop only: on a phone the tab bar has People. */}
      <aside aria-labelledby="find-people-title" className="hidden lg:block">
        <h2 id="find-people-title" className="text-xl leading-tight font-bold text-ink">
          Find people
        </h2>
        <div className="mt-6">
          <PeopleSearch />
        </div>
      </aside>
    </div>
  );
}
