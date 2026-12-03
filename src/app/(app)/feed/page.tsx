import { EmptyState } from "@/components/ui/empty-state";
import { PageHeading } from "@/components/ui/page-heading";

export default function FeedPage() {
  return (
    <section aria-labelledby="feed-title">
      <PageHeading id="feed-title">Your feed</PageHeading>
      <div className="mt-6">
        <EmptyState title="Nothing here yet.">
          Posts from the people you connect with will appear here as they are shared.
        </EmptyState>
      </div>
    </section>
  );
}
