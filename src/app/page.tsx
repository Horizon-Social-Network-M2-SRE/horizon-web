import Link from "next/link";
import { Logo, SkyHeader, SplitHeading } from "@/components/brand/brand";
import { FeedDemo } from "./_landing/feed-demo";
import { JoinForm } from "./_landing/join-form";
import { PeopleSearch } from "./_landing/people-search";

const STEPS = [
  {
    title: "Make your profile",
    text: "Your name and what you do on campus: your major if you are a student, your speciality if you teach, your office if you are on the staff.",
  },
  {
    title: "Search and connect",
    text: "Find people by name, major, speciality or office, across the four schools, and connect with them.",
  },
  {
    title: "Post in plain words",
    text: "Write a post and it reaches the feeds of your connections in near real time. Just text: no filters, no noise.",
  },
  {
    title: "Like, comment, share",
    text: "Answer a study-group call, share the job fair news, like the lab update. Reactions arrive as they happen.",
  },
];

const INSTITUTIONS = [
  "Horizon School of Digital Technologies",
  "Faculty of Management and Administrative Sciences of Sousse",
  "School of Engineering, Science and Technology of Sousse",
  "Horizon Training Institute",
];

// One line across the content width: the text is about 11em wide in Alfa Slab One.
const headingSize = "text-[clamp(2rem,calc((min(100vw,1180px)-4rem)/11.2),6.5rem)]";

export default function LandingPage() {
  return (
    <div className="flex flex-1 flex-col">
      {/* Sky: the logo, the pitch and the call. */}
      <section className="bg-navy text-white">
        <SkyHeader>
          <Link
            href="/login"
            className="press inline-flex min-h-11 items-center rounded-full px-5 text-sm font-bold text-white ring-1 ring-navy-300/50 hover:bg-navy-700"
          >
            Sign in
          </Link>
        </SkyHeader>
        <div className="mx-auto w-full max-w-[1180px] px-4 pb-10 pt-10 sm:px-8 sm:pb-14 sm:pt-16">
          <p className="max-w-[34ch] text-[clamp(1.25rem,2.4vw,1.75rem)] font-semibold leading-snug">
            The social network of Horizon University, for students, teachers and staff.
          </p>
          <p className="mt-4 max-w-[58ch] text-lg leading-relaxed text-navy-100">
            Find people by what they study, teach or run. Connect, post, and follow your campus as it happens.
          </p>
          <div className="mt-8">
            <JoinForm />
          </div>
        </div>
      </section>

      {/* The horizon line: the headline sits on the edge between sky and ground, like the logo. */}
      <div className="horizon-band">
        <div className="mx-auto w-full max-w-[1180px] overflow-hidden px-4 sm:px-8">
          <SplitHeading text="Meet your campus." sunrise className={headingSize} />
        </div>
      </div>

      {/* Ground: the network itself. */}
      <section className="bg-navy-50">
        <div className="mx-auto grid w-full max-w-[1180px] grid-cols-[minmax(0,1fr)] gap-6 px-4 pb-20 pt-8 sm:px-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start lg:gap-8 lg:pb-28">
          <FeedDemo />
          <PeopleSearch />
        </div>
      </section>

      {/* How it works: a real sequence, laid along a horizon line. */}
      <section className="bg-white">
        <div className="mx-auto w-full max-w-[1180px] px-4 py-20 sm:px-8 lg:py-28">
          <h2 className="max-w-[20ch] font-display text-[clamp(2rem,4vw,3.25rem)] leading-[1.05] text-navy">
            From your first post to your whole campus.
          </h2>
          <ol className="relative mt-14 grid gap-10 md:grid-cols-4 md:gap-8">
            <span aria-hidden="true" className="absolute left-0 right-0 top-[7px] hidden h-px bg-line md:block" />
            {STEPS.map((step, index) => (
              <li key={step.title} className="relative grid grid-cols-[auto_minmax(0,1fr)] gap-4 md:block">
                <span aria-hidden="true" className="relative mt-1 block h-[15px] w-[15px] rounded-full bg-gold ring-4 ring-white md:mt-0" />
                <div>
                  <h3 className="text-lg font-bold text-ink md:mt-6">
                    <span className="sr-only">Step {index + 1}: </span>
                    {step.title}
                  </h3>
                  <p className="mt-2 max-w-[40ch] leading-relaxed text-ink-muted">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Made for Horizon University: real facts only. */}
      <section className="bg-navy-50">
        <div className="mx-auto grid w-full max-w-[1180px] gap-10 px-4 py-20 sm:px-8 lg:grid-cols-2 lg:py-24">
          <h2 className="max-w-[16ch] font-display text-[clamp(2rem,4vw,3.25rem)] leading-[1.05] text-navy">
            Made for Horizon University, Sousse.
          </h2>
          <div className="space-y-8 text-lg leading-relaxed text-ink-muted">
            <div>
              <p className="font-bold text-ink">Four schools, one network.</p>
              <ul className="mt-3 space-y-1.5">
                {INSTITUTIONS.map((name) => (
                  <li key={name} className="flex gap-3">
                    <span aria-hidden="true" className="mt-[0.72em] h-[3px] w-4 shrink-0 rounded-full bg-gold" />
                    {name}
                  </li>
                ))}
              </ul>
            </div>
            <p>
              <span className="font-bold text-ink">In English, like every course at Horizon.</span> Posts, profiles
              and search speak the language you study in.
            </p>
            <p>
              <span className="font-bold text-ink">Your network for the job fair.</span> More than 30 partner companies
              work with the university, and connections made in class carry into internships.
            </p>
          </div>
        </div>
      </section>

      {/* Close: the logo's colours, gold above white, on the navy sky. */}
      <section className="bg-navy text-white">
        <div className="mx-auto w-full max-w-[1180px] overflow-hidden px-4 pt-20 sm:px-8 lg:pt-24">
          <SplitHeading as="h2" text="Join Horizon." below="#ffffff" className={headingSize} />
          <div className="mt-10 flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-wrap items-center gap-4">
              <Link
                href="/register"
                className="press inline-flex min-h-12 items-center rounded-full bg-gold px-7 text-base font-bold text-navy-950 hover:bg-gold-200"
              >
                Create account
              </Link>
              <Link href="/login" className="press inline-flex min-h-12 items-center px-2 font-bold underline">
                I already have an account
              </Link>
            </div>
            <p className="max-w-[50ch] text-sm leading-relaxed text-navy-300">
              Horizon Social Network is the M2 SRE integration project at Horizon University: FastAPI, MongoDB and
              Redis behind one gateway, a Next.js client generated from the API contract, and CI on every
              repository.{" "}
              <a href="https://github.com/Horizon-Social-Network-M2-SRE" className="text-white underline">
                Source on GitHub
              </a>
            </p>
          </div>
        </div>
        <footer className="mx-auto mt-16 flex w-full max-w-[1180px] flex-wrap items-center justify-between gap-4 border-t border-navy-300/20 px-4 py-8 text-sm text-navy-300 sm:px-8">
          <Logo className="w-[120px]" />
          <p>Route ceinture Sahloul, Sousse</p>
        </footer>
      </section>
    </div>
  );
}
