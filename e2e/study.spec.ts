import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * The unmoderated remote study, end to end through the real UI: consent → background → both parts in the
 * assigned task version → questionnaire → final questions, then the researcher export.
 * Wusool part: tips → explore (sample outing) → the small timed task → "why do I owe this much?".
 * Server needs STUDY_ADMIN_KEY = E2E_ADMIN_KEY (default "test").
 */
const ADMIN = process.env.E2E_ADMIN_KEY ?? "test";
const RUNS = Number(process.env.STUDY_RUNS ?? 1);
const SHOT_DIR = process.env.SHOT_DIR;
let shotN = 0;
async function shot(page: Page, name: string) {
  if (!SHOT_DIR) return;
  await page.waitForTimeout(350);
  // Study pages scroll as one long page; app screens are shown as the phone screen (panels are fixed).
  await page.screenshot({ path: `${SHOT_DIR}/${String(++shotN).padStart(2, "0")}-${name}.png`, fullPage: page.url().includes("/study") });
}

type Scen = "A" | "B";
const KEY: Record<Scen, { you: string; friends: string[]; pays: Record<string, number>; ask: string; story: string }> = {
  A: {
    you: "Ayesha",
    friends: ["Sara", "Hamza"],
    pays: { Hamza: 892, Sara: 661 },
    ask: "Hamza",
    story: "I paid the bill. Hamza had the zinger burger, Sara had the chicken shawarma and I had the club sandwich. All three of us shared the large fries. Tax by what everyone ordered.",
  },
  B: {
    you: "Zainab",
    friends: ["Fatima", "Ali"],
    pays: { Ali: 892, Fatima: 661 },
    ask: "Ali",
    story: "I paid. Ali had the beef burger, Fatima the chicken wrap and I had the grilled sandwich. We all shared the loaded fries. Tax split by what each person ordered.",
  },
};

async function answerAllScales(page: Page) {
  for (const r of await page.locator("input.tlx").all()) await r.click();
  for (const fs of await page.locator("fieldset:has(input[type=radio])").all()) {
    const labels = fs.locator("label");
    await labels.nth(Math.min(3, (await labels.count()) - 1)).click();
  }
}

async function explain(scope: Page | Locator, scen: Scen) {
  await scope.getByLabel(/pays in total/).fill(String(KEY[scen].pays[KEY[scen].ask]));
  await scope.getByLabel("Mainly to").selectOption({ label: KEY[scen].you });
  await scope.getByLabel(/What would you tell/).fill("Your burger, a third of the fries, plus your share of the tax.");
  await scope.getByRole("button", { name: "Send reply" }).click();
}

async function wusoolPart(page: Page, scen: Scen) {
  await shot(page, "wusool-tips");
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Next tip" }).click();
  await page.getByRole("button", { name: "Open Wusool" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`Salaam, ${KEY[scen].you}`) })).toBeVisible({ timeout: 30_000 });
  const panel = page.getByLabel("Study panel");
  await expect(panel.getByText("Look around first")).toBeVisible(); // opens by itself the first time
  await shot(page, "wusool-explore-panel");
  await page.getByLabel("Close the study panel").click();
  // Explore: load and open the sample outing.
  await shot(page, "wusool-home");
  await page.getByRole("button", { name: "Load the sample outing" }).click();
  await page.waitForURL(/\/o\//, { timeout: 30_000 });
  await shot(page, "wusool-explore-sample");
  await page.getByRole("button", { name: "Open the study panel" }).click();
  await panel.getByRole("button", { name: "Start the task" }).click();
  // The outing, both friends and the receipt are ready; the task opens on the story screen.
  await page.waitForURL(/\/narrate/, { timeout: 30_000 });
  await expect(panel.getByText("Your outing is ready")).toBeVisible();
  await shot(page, "wusool-task-sheet");
  await page.getByRole("radio", { name: /Text/ }).click();
  await page.getByLabel("Story transcript").fill(KEY[scen].story);
  await page.getByLabel("Close the study panel").click();
  await shot(page, "wusool-story");
  await page.getByRole("button", { name: "Read my outing" }).click();
  await page.waitForTimeout(1200);
  await shot(page, "wusool-reading");
  await expect(page.getByRole("heading", { name: "What Wusool understood" })).toBeVisible({ timeout: 180_000 });
  await shot(page, "wusool-review");
  await expect(page.getByRole("button", { name: "Review & confirm" })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole("button", { name: "Review & confirm" }).click();
  await expect(page.getByText("Every balance sums to zero")).toBeVisible({ timeout: 60_000 });
  await shot(page, "wusool-confirm");
  await page.getByRole("button", { name: /Publish to 3 members/ }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page).toHaveURL(/tab=settle/, { timeout: 90_000 });
  await page.waitForTimeout(2500);
  await shot(page, "wusool-published");
  await page.getByRole("button", { name: "Open the study panel" }).click();
  await expect(panel.getByRole("button", { name: /I’ve published/ })).toBeEnabled({ timeout: 20_000 });
  await panel.getByRole("button", { name: /I’ve published/ }).click();
  await shot(page, "wusool-explain");
  await explain(panel, scen);
  await panel.getByRole("button", { name: "Continue to the questions" }).click();
}

for (let run = 0; run < RUNS; run++)
  test(`remote study, participant ${run + 1}`, async ({ browser }) => {
    test.setTimeout(420_000);
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto("/study?src=e2e");
    await shot(page, "start");
    await page.getByRole("button", { name: "Sounds good" }).click();
    await shot(page, "consent");
    await page.getByLabel("I am 18 or older.").check();
    await page.getByLabel(/happy to take part/).check();
    await page.getByRole("button", { name: "Let’s start" }).click();

    await expect(page.getByRole("heading", { name: "A bit about you" })).toBeVisible();
    await shot(page, "about-you");
    for (const t of ["21–23", "Undergraduate", "Weekly or more", "Phone calculator", "WhatsApp group", "Tried it", "Sometimes"]) await page.getByText(t, { exact: true }).click();
    await answerAllScales(page);
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { name: "Quick tips" })).toBeVisible();
    const st = await (await ctx.request.get("/api/study")).json();
    await wusoolPart(page, st.current.scen);
    await expect(page.getByRole("heading", { name: "How was that?" })).toBeVisible({ timeout: 30_000 });
    await shot(page, "questions");
    await answerAllScales(page);
    await page.getByLabel(/hardest or most annoying/).fill("Finding the Study tab took a second.");
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { name: "Last questions" })).toBeVisible();
    await shot(page, "final");
    await page.getByRole("radio", { name: "Wusool", exact: true }).click();
    await page.getByLabel("Why?").fill("It did the tax maths for me.");
    await page.getByRole("button", { name: "Finish" }).click();
    await expect(page.getByRole("heading", { name: /Thank you/ })).toBeVisible();
    await shot(page, "thanks");

    const rows = (await (await ctx.request.get(`/api/study/export?key=${ADMIN}&format=json`)).json()).rows as Record<string, unknown>[];
    for (const r of rows.slice(-1)) {
      expect(r.completed).toBe(1);
      expect(r.people_correct).toBe(3);
      expect(r.fully_correct).toBe(1);
      expect(r.explain_amount_ok).toBe(1);
      expect(r.explain_payee_ok).toBe(1);
      expect(r.tlx_raw).not.toBeNull();
      expect(r.sus).not.toBeNull();
      expect(r.time_total_s).not.toBeNull();
      expect(r.condition).toBe("wusool");
      expect(r.transfers_n).toBe(2);
      expect(r.explore_s).not.toBeNull();
      expect(r.time_first_result_s).not.toBeNull();
      expect(r.ueq_overall).not.toBeNull();
    }
    await ctx.close();
  });
