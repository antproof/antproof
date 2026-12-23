import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = ["/", "/proofs", "/skills", "/agents", "/watches", "/workbench", "/explore", "/directory", "/network", "/docs", "/docs/schema", "/official", "/submit", "/contract/4663/0x90851e72e9AaabDF4C0EF799C9d4713D56Eb1385"];

for (const theme of ["light", "dark"]) {
  for (const path of PAGES) {
    test(`${path} in ${theme} is accessible and fits the screen`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      await page.addInitScript((t) => localStorage.setItem("antproof-theme", t), theme);
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // The landing splash covers the page while it plays; the checks below are about the page itself.
      await expect(page.locator(".splash")).toHaveCount(0);
      await page.waitForTimeout(900);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).exclude("nextjs-portal").analyze();
      // The logo orange carries white text and the header wordmark by design (3.4:1). Every other color pair must pass.
      const onLogoOrange = (n: (typeof violations)[number]["nodes"][number]) => n.any.some((c) => [c.data?.fgColor, c.data?.bgColor].includes("#d66f47"));
      const failing = violations.map((v) => (v.id === "color-contrast" ? { ...v, nodes: v.nodes.filter((n) => !onLogoOrange(n)) } : v)).filter((v) => v.nodes.length);
      expect(failing.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} ${n.any[0]?.message ?? ""}`).join(" | ")}`)).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}
