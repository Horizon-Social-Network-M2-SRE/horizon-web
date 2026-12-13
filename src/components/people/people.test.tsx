import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { PersonRow } from "@/components/ui/person-row";
import { ConnectButton } from "./connect-button";
import { PeopleList } from "./people-list";
import { SearchField } from "./search-field";

afterEach(cleanup);

test("the search field reports typing and submits, on Enter or on the button", () => {
  const onSubmit = vi.fn();
  const onChange = vi.fn();
  render(<SearchField value="sara" onChange={onChange} onSubmit={onSubmit} />);

  fireEvent.change(screen.getByLabelText("Search people by name"), { target: { value: "sarah" } });
  expect(onChange).toHaveBeenCalledWith("sarah");

  fireEvent.submit(screen.getByRole("search"));
  expect(onSubmit).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  expect(onSubmit).toHaveBeenCalledTimes(2);
});

test("the search button is disabled while a search runs", () => {
  render(<SearchField value="" onChange={() => {}} onSubmit={() => {}} busy />);
  expect((screen.getByRole("button", { name: "Searching…" }) as HTMLButtonElement).disabled).toBe(true);
});

test("Connect asks to connect, and says who it is about", () => {
  const onConnect = vi.fn();
  render(<ConnectButton state="idle" name="Sara Ben Ali" onConnect={onConnect} />);
  fireEvent.click(screen.getByRole("button", { name: "Connect with Sara Ben Ali" }));
  expect(onConnect).toHaveBeenCalledTimes(1);
});

test("while sending, the button cannot be pressed again but stays focusable", () => {
  const onConnect = vi.fn();
  render(<ConnectButton state="sending" name="Sara Ben Ali" onConnect={onConnect} />);
  const button = screen.getByRole("button", { name: "Sending… with Sara Ben Ali" }) as HTMLButtonElement;
  expect(button.getAttribute("aria-disabled")).toBe("true");
  expect(button.disabled).toBe(false);
  fireEvent.click(button);
  expect(onConnect).not.toHaveBeenCalled();
});

test("pending and connected are inactive, and say so in the name", () => {
  const onConnect = vi.fn();
  const { rerender } = render(<ConnectButton state="pending" name="Sara Ben Ali" onConnect={onConnect} />);
  const sent = screen.getByRole("button", { name: "Request sent to Sara Ben Ali" });
  expect(sent.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(sent);

  rerender(<ConnectButton state="connected" name="Sara Ben Ali" onConnect={onConnect} />);
  const connected = screen.getByRole("button", { name: "Connected with Sara Ben Ali" });
  expect(connected.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(connected);
  expect(onConnect).not.toHaveBeenCalled();
});

test("the button keeps keyboard focus when the request goes from Connect to Request sent", () => {
  const { rerender } = render(<ConnectButton state="idle" name="Sara Ben Ali" onConnect={() => {}} />);
  const button = screen.getByRole("button", { name: "Connect with Sara Ben Ali" });
  button.focus();
  rerender(<ConnectButton state="sending" name="Sara Ben Ali" onConnect={() => {}} />);
  rerender(<ConnectButton state="pending" name="Sara Ben Ali" onConnect={() => {}} />);
  expect(screen.getByRole("button", { name: "Request sent to Sara Ben Ali" })).toBe(button);
  expect(document.activeElement).toBe(button);
});

test("after a failure the button offers a retry", () => {
  const onConnect = vi.fn();
  render(<ConnectButton state="error" name="Sara Ben Ali" onConnect={onConnect} />);
  const retry = screen.getByRole("button", { name: "Retry connecting with Sara Ben Ali" });
  expect(retry.textContent).toBe("Retry connecting with Sara Ben Ali");
  fireEvent.click(retry);
  expect(onConnect).toHaveBeenCalledTimes(1);
});

test("the list says it is loading", () => {
  render(<PeopleList status="loading" emptyTitle="No one" emptyText="x" />);
  const status = screen.getByRole("status");
  expect(status.textContent).toBe("Loading…");
  expect(status.hasAttribute("aria-busy")).toBe(false);
});

test("the list shows an error with a retry", () => {
  const onRetry = vi.fn();
  render(<PeopleList status="error" emptyTitle="No one" emptyText="x" onRetry={onRetry} />);
  expect(screen.getByRole("alert").textContent).toBe("We could not load this list.");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

test("the list does not offer a Try again that would do nothing", () => {
  render(<PeopleList status="error" emptyTitle="No one" emptyText="x" />);
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
});

test("an empty list says what will appear", () => {
  render(<PeopleList status="empty" emptyTitle="No one found." emptyText="Try another name." />);
  expect(screen.getByText("No one found.")).toBeTruthy();
  expect(screen.getByText("Try another name.")).toBeTruthy();
});

test("a ready list shows its rows, and Show more only while there is another page", () => {
  const onShowMore = vi.fn();
  const rows = <PersonRow name="Sara Ben Ali" type="teacher" detail="Software Engineering" />;
  const { rerender } = render(
    <PeopleList status="ready" emptyTitle="a" emptyText="b" hasMore onShowMore={onShowMore}>
      {rows}
    </PeopleList>,
  );
  expect(screen.getByText("Sara Ben Ali")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show more" }));
  expect(onShowMore).toHaveBeenCalledTimes(1);

  rerender(
    <PeopleList status="ready" emptyTitle="a" emptyText="b">
      {rows}
    </PeopleList>,
  );
  expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
});
