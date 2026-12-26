import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && /Content Security Policy|hydrat/i.test(m.text()) && errors.push(m.text()));
  await page.goto("/");
});
test.afterEach(() => expect(errors).toEqual([]));

async function write(page: Page, notes: string) {
  await page.getByRole("button", { name: "Write", exact: true }).click();
  await page.getByLabel("Your notes").fill(notes);
}
const add = (page: Page) => page.getByRole("button", { name: "Add to the sheet" }).click();
const more = async (page: Page, item: string) => {
  await page.getByRole("button", { name: "⋯ More" }).click();
  await page.getByRole("menuitem", { name: item }).click();
};
const JOB = "Should I take the job?\n  Take it (65%)\n    because nice office\n    because free coffee\n    because short name\n    but I'd never see my kids (100%)\n  Stay\n    because I see my kids (100%)";

test("unmarked notes become a problem, its cause and a fix, and survive a reload", async ({ page }) => {
  await write(page, "I keep missing deadlines\n  I start too late\n  block my phone after 9");
  await add(page);
  // Straight away: leaving the page must not lose the last change.
  await page.reload();
  for (const [ref, title] of [["P-01", "I keep missing deadlines"], ["K-01", "I start too late"], ["F-01", "Block my phone after 9"]])
    await expect(page.locator("[data-node-id]", { hasText: ref })).toContainText(title);
});

test("a dealbreaker puts an option last", async ({ page }) => {
  await write(page, JOB);
  await add(page);
  await page.getByRole("button", { name: "Plot holes tab" }).click();
  await page.getByRole("button", { name: "Say what matters" }).click();
  const panel = page.getByLabel("Checks and overview");
  await expect(panel).not.toContainText("Ruled out");
  const reason = await panel.getByRole("button", { name: "I'd never see my kids", exact: true }).boundingBox();
  expect(reason!.width).toBeGreaterThan(100); // its name has to be readable beside the choice
  await page.getByLabel("How much “I'd never see my kids” matters").selectOption("decisive");
  await expect(panel).toContainText("Ruled out by “I'd never see my kids”");
  const text = await panel.innerText();
  expect(text.indexOf("Stay")).toBeLessThan(text.indexOf("Take it"));
});

test("a saved decision comes back when it's due", async ({ page }) => {
  await write(page, JOB);
  await add(page);
  await page.locator("[data-node-id]", { hasText: "Q-01" }).click();
  await page.getByText("Made up your mind?").click();
  await page.getByLabel("Card editor").getByRole("button", { name: "Stay", exact: true }).click();
  await page.getByRole("button", { name: "Save decision" }).click();
  await expect(page.getByLabel("Decision", { exact: true })).toContainText("Stay");
  await page.reload();
  await page.clock.setFixedTime(Date.now() + 40 * 86_400_000);
  await page.reload();
  await page.getByRole("button", { name: "Next tab" }).click();
  await page.getByText("Look back: how did it go?").click();
  await page.getByRole("button", { name: "Well", exact: true }).click();
  await expect(page.getByLabel("What did you learn?")).toBeVisible();
  await page.getByRole("button", { name: "Sheets", exact: true }).click();
  await expect(page.getByText("Your track record: 1 decision looked back on")).toBeVisible();
});

test("every sheet can be backed up and brought back in a fresh browser", async ({ page, browser }) => {
  await write(page, "first sheet?");
  await add(page);
  await page.getByRole("button", { name: "Sheets", exact: true }).click();
  await page.getByRole("button", { name: "+ New sheet" }).click();
  await write(page, "second sheet?");
  await add(page);
  await page.getByRole("button", { name: "Sheets", exact: true }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Back up all" }).click()]);
  const path = await file.path();
  expect(JSON.parse(await readFile(path, "utf8")).sheets).toHaveLength(2);

  const other = await (await browser.newContext()).newPage();
  await other.goto("/");
  await expect(other.getByRole("button", { name: "Write", exact: true })).toBeVisible();
  for (const said of ["Added 2 sheets", "2 you already have were skipped"]) {
    await other.locator("input[type=file][accept*=json]").setInputFiles(path);
    await expect(other.getByRole("status")).toContainText(said);
  }
  await other.getByRole("button", { name: "Sheets", exact: true }).click();
  await other.locator("li", { has: other.locator('input[value="Second sheet?"]') }).getByRole("button", { name: "Open" }).click();
  await expect(other.locator("[data-node-id]")).toContainText("Second sheet?");
});

test("the AI sorts only when asked, with your key, and keeps the key out of storage that lasts", async ({ page }) => {
  let calls = 0;
  await page.route("https://openrouter.ai/**", async (route) => {
    calls++;
    expect(route.request().headers().authorization).toBe("Bearer sk-or-test");
    const lines = [{ n: 1, kind: "problem", about: null, how: "for", why: "a symptom" }, { n: 2, kind: "cause", about: 1, how: "for", why: "explains it" }];
    await route.fulfill({ json: { choices: [{ message: { content: JSON.stringify({ lines }) } }] }, headers: { "access-control-allow-origin": "*" } });
  });
  await write(page, "sleeping at 3am\ntea at 10pm");
  await page.getByRole("button", { name: "Sort this for me (AI)" }).click();
  expect(calls).toBe(0);
  await page.getByText("Add a key").click();
  await page.getByLabel("OpenRouter key").fill("sk-or-test");
  await page.getByRole("button", { name: "Use this key" }).click();
  await expect(page.getByLabel("Type of “Tea at 10pm”")).toHaveValue("cause");
  await add(page);
  await expect(page.locator("[data-node-id]", { hasText: "P-01" })).toContainText("Sleeping at 3am");
  expect(calls).toBe(1);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("sk-or-test");
});

test("notes can be sorted on this device: downloaded only when asked, then offline", async ({ page, context }) => {
  const asked: string[] = [];
  context.on("request", (r) => asked.push(r.url()));
  const notes = "the wifi drops every evening\nrouter is behind the fridge\nmove the router to the hall\nআমি জানি না";
  await write(page, notes);
  await page.getByRole("button", { name: "Sort this for me (AI)" }).click();
  await expect(page.getByRole("button", { name: /Download and sort/ })).toBeVisible();
  expect(asked.filter((u) => u.includes("/sorter/"))).toEqual([]);
  await page.getByRole("button", { name: /Download and sort/ }).click();
  const type = (title: string) => page.getByLabel(`Type of “${title}”`);
  await expect(type("The wifi drops every evening")).toHaveValue("problem", { timeout: 20_000 });
  await expect(type("Router is behind the fridge")).toHaveValue("cause");
  await expect(type("Move the router to the hall")).toHaveValue("fix");
  await expect(page.getByText("1 line wasn't sorted: the on-device sorter only knows English.")).toBeVisible();
  expect(asked.filter((u) => /^https?:/.test(u) && !u.startsWith("http://localhost"))).toEqual([]);

  // No connection from here on: a fresh visit still opens, and still sorts.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForTimeout(500);
  await context.setOffline(true);
  await page.reload();
  await write(page, notes);
  await page.getByRole("button", { name: "Sort this for me (AI)" }).click();
  await expect(type("Router is behind the fridge")).toHaveValue("cause", { timeout: 20_000 });

  await page.getByRole("button", { name: "Change where notes are sorted" }).click();
  await page.getByRole("button", { name: "Remove download" }).click();
  await expect(page.getByRole("button", { name: /Download and sort/ })).toBeVisible();
  expect(await page.evaluate(() => caches.keys())).not.toContainEqual(expect.stringMatching(/^sorter/));
  await page.getByRole("button", { name: /Download and sort/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The download didn't finish" })).toBeVisible();
});

test("dragging the paper saves once it settles, not on every move", async ({ page }) => {
  await write(page, "a thought");
  await add(page);
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const w = window as unknown as { saves: number };
    w.saves = 0;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === "blueprint-plan-v1") w.saves++;
      return set.call(this, k, v);
    };
  });
  await page.mouse.move(700, 600);
  await page.mouse.down();
  for (let i = 1; i <= 30; i++) await page.mouse.move(700 + i * 3, 600);
  await page.mouse.up();
  await page.waitForTimeout(500);
  const saves = await page.evaluate(() => (window as unknown as { saves: number }).saves);
  expect(saves).toBeGreaterThan(0);
  expect(saves).toBeLessThan(5);
});

test("shortcuts work once the paper is clicked, and examples open from More", async ({ page }) => {
  await page.getByRole("button", { name: "Blank sheet", exact: true }).click();
  await page.mouse.click(700, 560);
  await page.keyboard.press("d");
  await expect(page.getByLabel("Your notes")).toBeFocused();
  await more(page, "Start: examples, tour, templates");
  await expect(page.getByRole("button", { name: "Take the tour" }).first()).toBeVisible();
});
