// Illustrative people and posts for the landing page. They are examples, labelled as such on
// the page: not real members and not real activity.
import type { UserType } from "@/components/brand/roles";

export type Person = { name: string; type: UserType; field: string; school: string };

export const PEOPLE: Person[] = [
  { name: "Yasmine Trabelsi", type: "student", field: "Software Engineering", school: "Digital Technologies" },
  { name: "Karim Ben Amor", type: "teacher", field: "Machine Learning", school: "Engineering School" },
  { name: "Sonia Gharbi", type: "staff", field: "Admissions office", school: "Horizon University" },
  { name: "Mehdi Jlassi", type: "student", field: "Cybersecurity", school: "Engineering School" },
  { name: "Rania Ayari", type: "teacher", field: "Marketing", school: "Management Faculty" },
  { name: "Omar Haddad", type: "student", field: "Business Intelligence", school: "Management Faculty" },
  { name: "Leila Mansour", type: "staff", field: "Internships and careers", school: "Horizon University" },
  { name: "Aziz Chaouch", type: "student", field: "Big Data", school: "Digital Technologies" },
];

export type Post = { id: number; author: Person; minutes: number; text: string; likes: number; comments: number; shares: number };

const by = (name: string) => PEOPLE.find((person) => person.name === name)!;

export const POSTS: Post[] = [
  {
    id: 1,
    author: by("Leila Mansour"),
    minutes: 4,
    text: "Job fair recap: CVs from Wednesday are with the partner companies. Interview slots go out by email this week.",
    likes: 48,
    comments: 12,
    shares: 9,
  },
  {
    id: 2,
    author: by("Mehdi Jlassi"),
    minutes: 18,
    text: "Our Nuit de l'Info team needs a fourth person, ideally someone who likes front end. Message me.",
    likes: 21,
    comments: 7,
    shares: 3,
  },
  {
    id: 3,
    author: by("Karim Ben Amor"),
    minutes: 52,
    text: "Machine Learning lab moves to room B204 on Thursday. Bring your notebooks from last week.",
    likes: 33,
    comments: 4,
    shares: 2,
  },
];

/** Posts that arrive while the page is open, one every few seconds, to show the feed is live. */
export const INCOMING: Omit<Post, "id">[] = [
  {
    author: by("Yasmine Trabelsi"),
    minutes: 0,
    text: "Anyone from Software Engineering up for a study group on distributed systems before the exam?",
    likes: 2,
    comments: 1,
    shares: 0,
  },
  {
    author: by("Sonia Gharbi"),
    minutes: 0,
    text: "Pre-registration for 2027-2028 is open. Questions about transfers between schools: the admissions office is open until 5 pm.",
    likes: 5,
    comments: 0,
    shares: 3,
  },
  {
    author: by("Aziz Chaouch"),
    minutes: 0,
    text: "Shared my notes from the Big Data guest lecture. Thanks to everyone who asked questions.",
    likes: 3,
    comments: 2,
    shares: 1,
  },
];
