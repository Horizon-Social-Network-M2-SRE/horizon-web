# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Students** of Horizon University (Sousse, Tunisia): the primary audience. They join to find classmates, follow what happens on campus and build their network before internships (PFE) and the job fair.
- **Teachers and staff** of the university: same network, with their own profile type.
- **Alumni**: graduates stay on the network for careers, mentoring and the job fair.
- Secondary, for Milestone 2 (2 December 2026): the professor and jury evaluating the M2 SRE project, who see the landing page and the sign-in/register flow during the demo.

## Product Purpose

Horizon Social Network is Horizon University's own social network: one place where students, teachers, staff and alumni have a profile, connect, post and follow a campus feed. Success: a student registers, signs in from the browser and lands in the network in under a minute.

## Positioning

A network built around the university's real roles: every profile is a student (with a major), a teacher (with a speciality) or staff (with an administrative role), so people find each other by what they study, teach or run on campus, not by follower counts. It belongs to the Horizon community (current members and alumni), not a public platform.

## Operating Context

- Mobile first (students on their phones on campus), also used on laptops.
- Teaching at Horizon is 100% in English: the interface is in English.
- The university has four institutions: Horizon School of Digital Technologies, the Faculty of Management and Administrative Sciences of Sousse, the School of Engineering, Science and Technology of Sousse, and the Horizon Training Institute. Campus: Route ceinture Sahloul, Sousse.
- The app runs behind a gateway: web at `/`, API at `/api`.

## Capabilities and Constraints

Functional requirements (course brief, binding):
- Users are a student, a staff member or a teacher.
- Users create a profile with their basic information plus the type's field: major (student), role in the administration (staff), speciality (teacher).
- Users sign in and sign out.
- Users search for other users and connect with them.
- Users share posts, plain text only; posts appear on the news feeds of their connections in near real time.
- Users like, share and comment on posts.

State today: register, sign in, sign out and token refresh work; search, connections, posts, feed and interactions come in sprints 2 to 4. The landing page presents the full set as the product (user decision, 2026-11-30).

Technical: Next.js 16 (App Router), React 19, Tailwind CSS 4, TanStack Query, typed client generated from the backend OpenAPI contract. Register requires first name, last name, email (real domains only: `.test` and `.local` are refused), password of 8 to 128 characters, user type and its field.

## Brand Commitments

- Name: Horizon (Horizon Social Network), for Horizon University.
- Colors pinned by the user: Horizon University navy `#0a3174` and gold `#fab600` (the university's own palette, from its website and logo).
- Logo pinned by the user: `public/brand/horizon-logo.png` (supplied by the user, 2026-11-30). Heavy slab "HORIZON" cut by a horizontal line, gold above and white below, with "UNIVERSITY" in white: it must sit on a dark (navy) ground.
- Rejected (2026-11-30): the "campus ID card" concept, and anything that does not read as a social network. The page must show people, posts, the feed and connecting.
- Voice: confident, warm, student-to-student; the university presents itself as "the school of digital and AI experts".

## Evidence on Hand

- Real university facts (from horizon-university.tn): 30+ partner companies, 95% employment at 6 months, 60% hands-on learning, 100% English-taught, four institutions, job fair (3rd edition, November 2026).
- No user counts, testimonials or screenshots of the network exist yet: do not invent them.
- No licensed campus photography in this repository: do not hotlink the university's images.

## Product Principles

1. Built around real campus roles (student, teacher, staff, alumni), not follower counts.
2. One minute from landing to signed in.
3. Honest about the community: no invented numbers or testimonials.
4. Mobile first, readable in English by every member.

## Accessibility & Inclusion

WCAG 2.2 AA: keyboard reachable forms, visible focus, labels on every field, errors announced (`role="alert"`), reduced motion respected.
