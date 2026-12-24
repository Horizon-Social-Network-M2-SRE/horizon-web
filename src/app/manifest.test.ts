import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import manifest from "./manifest";

/** Width and height from a PNG's IHDR chunk (bytes 16 to 23). */
function pngSize(publicPath: string): string {
  const png = readFileSync(join(process.cwd(), "public", publicPath));
  expect(png.subarray(1, 4).toString("ascii")).toBe("PNG");
  return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
}

test("describes an installable app that opens on the feed in its own window", () => {
  const m = manifest();
  expect(m).toMatchObject({
    name: "Horizon",
    short_name: "Horizon",
    start_url: "/feed",
    scope: "/",
    display: "standalone",
    theme_color: "#0a3174",
    background_color: "#f4f6fb",
  });
});

test("lists 192 and 512 icons and a maskable 512, each file the size it claims", () => {
  const icons = manifest().icons ?? [];
  expect(icons.map((icon) => [icon.sizes, icon.purpose])).toEqual([
    ["192x192", "any"],
    ["512x512", "any"],
    ["512x512", "maskable"],
  ]);
  for (const icon of icons) {
    expect(icon.type).toBe("image/png");
    expect(pngSize(icon.src)).toBe(icon.sizes);
  }
});
