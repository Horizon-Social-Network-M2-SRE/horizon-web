import { PeopleSearch } from "@/components/people/people-search";
import { PageHeading } from "@/components/ui/page-heading";

export default function PeoplePage() {
  return (
    <section aria-labelledby="people-title">
      <PageHeading id="people-title">People</PageHeading>
      <div className="mt-6">
        <PeopleSearch titleId="people-card-title" />
      </div>
    </section>
  );
}
