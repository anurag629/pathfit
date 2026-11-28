// P08.T12 (D-062): the Relate logo and mascot, unmodified, in every pairing of the app's theme and
// the system's color scheme. The logomark keeps the logo file's own colors (navy on light, white
// on dark) and follows the app's toggle, not the system. Neither mark has a filter, transform,
// opacity or shadow, and the mascot keeps its square shape.
import { expect, type Locator, test } from "@playwright/test";

const NAVY = "rgb(0, 43, 67)";
const WHITE = "rgb(255, 255, 255)";

/** The style properties that would change a mark if anything set them. */
async function looks(mark: Locator) {
  return mark.evaluate((el) => {
    const s = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    const fills = [...el.querySelectorAll("path")].map((p) => getComputedStyle(p).fill);
    return {
      filter: s.filter,
      transform: s.transform,
      opacity: s.opacity,
      boxShadow: s.boxShadow,
      mixBlendMode: s.mixBlendMode,
      ratio: Math.round((box.width / box.height) * 100) / 100,
      fills,
    };
  });
}

const UNTOUCHED = { filter: "none", transform: "none", opacity: "1", boxShadow: "none" };

for (const theme of ["light", "dark"] as const) {
  for (const system of ["light", "dark"] as const) {
    test(`the Relate marks on the ${theme} theme with a ${system} system`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: system });
      await page.addInitScript((t) => window.localStorage.setItem("pathfit-theme", t), theme);
      await page.goto("/");
      const fill = theme === "dark" ? WHITE : NAVY;

      const footer = page.locator(".app-footer__relate");
      await expect(footer).toHaveAttribute("href", "https://relatedb.ai/");
      await expect(footer).toHaveText("Built on Relate");
      await expect(page.locator(".app-footer")).toContainText(
        "Relate and its logo and mascot are trademarks of Neo4j, Inc. Pathfit isn't affiliated with or endorsed by Neo4j.",
      );

      const marks = page.locator(".relate-mark");
      await expect(marks).toHaveCount(2);
      for (const mark of await marks.all()) {
        const seen = await looks(mark);
        expect(seen).toMatchObject({ ...UNTOUCHED, mixBlendMode: "normal" });
        expect(seen.ratio).toBeCloseTo(292 / 239, 1);
        expect(seen.fills).toEqual([fill, fill]);
      }

      const archie = page.getByRole("img", { name: "Archie, the Relate mascot, at a laptop" });
      await expect(archie).toBeVisible();
      await expect
        .poll(() => archie.evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBe(640);
      const seen = await looks(archie);
      expect(seen).toMatchObject({ ...UNTOUCHED, mixBlendMode: "normal", ratio: 1 });
    });
  }
}

test("the footer shows the mark on every screen", async ({ page }) => {
  for (const path of ["/jobs", "/explorer", "/replay", "/settings", "/chat"]) {
    await page.goto(path);
    await expect(page.locator(".app-footer .relate-mark")).toBeVisible();
  }
});
