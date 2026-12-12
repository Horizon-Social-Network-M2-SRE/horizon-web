import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { Avatar } from "./avatar";

afterEach(cleanup);

const PHOTO = "https://lh3.googleusercontent.com/a/photo=s96-c";

test("without a photo it shows the initials", () => {
  const { container } = render(<Avatar name="Sara Ben Ali" />);
  expect(container.textContent).toBe("SB");
  expect(container.querySelector("img")).toBeNull();
});

test("with a photo it shows the photo, without sending a referrer", () => {
  const { container } = render(<Avatar name="Sara Ben Ali" src={PHOTO} />);
  const img = container.querySelector("img");
  expect(img?.getAttribute("src")).toBe(PHOTO);
  expect(img?.getAttribute("referrerpolicy")).toBe("no-referrer");
  expect(img?.getAttribute("alt")).toBe(""); // decorative: the name is written next to it
  expect(container.textContent).toBe("");
});

test("a photo that fails to load falls back to the initials", () => {
  const { container } = render(<Avatar name="Sara Ben Ali" src={PHOTO} />);
  fireEvent.error(container.querySelector("img")!);
  expect(container.querySelector("img")).toBeNull();
  expect(container.textContent).toBe("SB");
});

test("a new photo link gets its own try after one failed", () => {
  const { container, rerender } = render(<Avatar name="Sara Ben Ali" src={PHOTO} />);
  fireEvent.error(container.querySelector("img")!);
  rerender(<Avatar name="Sara Ben Ali" src="https://example.com/new.png" />);
  expect(container.querySelector("img")?.getAttribute("src")).toBe("https://example.com/new.png");
});

test("a null avatarUrl from the API shows the initials", () => {
  const { container } = render(<Avatar name="Omar Trabelsi" src={null} />);
  expect(container.textContent).toBe("OT");
});
