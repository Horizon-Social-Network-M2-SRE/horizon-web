import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { EmptyState } from "./empty-state";
import { PageHeading } from "./page-heading";
import { Panel } from "./panel";
import { PersonRow } from "./person-row";

afterEach(cleanup);

test("PageHeading is the level-one heading and carries its id", () => {
  render(<PageHeading id="title">People</PageHeading>);
  const heading = screen.getByRole("heading", { level: 1, name: "People" });
  expect(heading.id).toBe("title");
});

test("EmptyState says what is missing and what will appear", () => {
  render(<EmptyState title="Nothing here yet.">Requests will appear here.</EmptyState>);
  expect(screen.getByText("Nothing here yet.")).toBeTruthy();
  expect(screen.getByText("Requests will appear here.")).toBeTruthy();
});

test("Panel renders its children in the element it is asked for", () => {
  render(
    <Panel as="section">
      <p>inside</p>
    </Panel>,
  );
  expect(screen.getByText("inside").parentElement?.tagName).toBe("SECTION");
});

test("PersonRow shows name, type and detail, and the action slot", () => {
  render(
    <ul>
      <PersonRow name="Sara Ben Ali" type="teacher" detail="Software Engineering" action={<button type="button">Connect</button>} />
    </ul>,
  );
  expect(screen.getByText("Sara Ben Ali")).toBeTruthy();
  expect(screen.getByText("Teacher, Software Engineering")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Connect" })).toBeTruthy();
});

test("PersonRow works without a detail or an action", () => {
  render(
    <ul>
      <PersonRow name="Omar Trabelsi" type="student" />
    </ul>,
  );
  expect(screen.getByText("Student")).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
});
