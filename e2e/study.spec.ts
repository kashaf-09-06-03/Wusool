import { expect, test, type Page } from "@playwright/test";

/**
 * The unmoderated remote study, end to end through the real UI: consent → background → both parts in the
 * assigned (counterbalanced) order → questionnaires → final questions, then the researcher export.
 * Run with STUDY_ADMIN_KEY set on the server and E2E_ADMIN_KEY set to the same value.
 */
const SHOT_DIR = process.env.SHOT_DIR;
let shotN = 0;
async function shot(page: Page, name: string) {
  if (!SHOT_DIR) return;
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${SHOT_DIR}/${String(++shotN).padStart(2, "0")}-${name}.png`, fullPage: true });
}
const ADMIN = process.env.E2E_ADMIN_KEY ?? "test";
const RUNS = Number(process.env.STUDY_RUNS ?? 1);

const STORIES = {
  A: "I paid for dinner at Kolachi. We all shared the chicken karahi, naan and raita. Sara and I shared the fish tikka. Hamza and Talha shared the soft drink. I had the malai boti. Sara had the fresh lime. Bilal had the mint margarita and seekh kabab. Mariam had the prawn tempura and a kulfi. Hamza had the mutton chops and one kulfi. Talha had the beef bihari boti. Tax and service according to what everyone had. Hamza booked the Careem for himself, Sara and Bilal. Mariam got chai and paratha for her, me, Talha and Sara. Talha paid 200 for parking for him and me.",
  B: "I paid for dinner at BBQ Tonight. We all shared the chicken tikka platter, roghni naan and kachumber salad. Fatima and I shared the reshmi kabab. Ali and Usman shared the Pepsi. I had the chicken boti. Fatima had the mint lemonade. Omar had the peach iced tea and bihari kabab. Hira had the fried fish and a gulab jamun. Ali had the chicken handi and one gulab jamun. Usman had the mutton tikka. Tax and service according to what everyone had. Ali booked the Careem for himself, Fatima and Omar. Hira got chai and bun kebab for her, me, Usman and Fatima. Usman paid 200 for parking for him and me.",
};
const FRIENDS = { A: ["Mariam", "Talha", "Hamza", "Sara", "Bilal"], B: ["Hira", "Usman", "Ali", "Fatima", "Omar"] };
const FIX = { A: "Sara paid for the Careem, not Hamza.", B: "Fatima paid for the Careem, not Ali." };
const KEY = {
  A: { you: "Ayesha", before: { Sara: 1955, Bilal: 1950, Talha: 1835, Hamza: 930, Mariam: 545 }, after: { Hamza: 2070, Bilal: 1950, Talha: 1835, Sara: 815, Mariam: 545 }, ask: "Talha", owes: 1835, t6: ["Bilal", "Mariam"] },
  B: { you: "Zainab", before: { Fatima: 1976, Omar: 1962, Usman: 1875, Ali: 904, Hira: 564 }, after: { Ali: 2074, Omar: 1962, Usman: 1875, Fatima: 806, Hira: 564 }, ask: "Usman", owes: 1875, t6: ["Omar", "Hira"] },
} as const;

async function answerAllScales(page: Page) {
  for (const r of await page.locator("input.tlx").all()) await r.click();
  for (const fs of await page.locator("fieldset:has(input[type=radio])").all()) {
    const labels = fs.locator("label");
    const n = await labels.count();
    await labels.nth(Math.min(3, n - 1)).click();
  }
}

async function manualPart(page: Page, scen: "A" | "B") {
  await expect(page.getByRole("heading", { name: /by hand/ })).toBeVisible();
  await shot(page, "byhand-intro");
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByRole("tab", { name: "Calculator" }).click();
  for (const k of ["1", "2", "times", "3", "equals"]) await page.getByRole("button", { name: k, exact: true }).click();
  await expect(page.getByText("12×3 =")).toBeVisible();
  await shot(page, "byhand-calculator");
  await page.getByRole("tab", { name: "Notes" }).click();
  await expect(page.getByLabel("Notes")).toHaveValue(/Grand|Subtotal/);
  await page.getByRole("tab", { name: "Answer" }).click();
  const fill = async (rows: Record<string, number>) => {
    const entries = Object.entries(rows);
    while ((await page.getByLabel(/Payment \d+: amount/).count()) < entries.length) await page.getByRole("button", { name: "Add a payment" }).click();
    let i = 1;
    for (const [from, amt] of entries) {
      await page.getByLabel(`Payment ${i}: who pays`).selectOption({ label: from });
      await page.getByLabel(`Payment ${i}: who receives`).selectOption({ label: KEY[scen].you });
      await page.getByLabel(`Payment ${i}: amount`).fill(String(amt));
      i++;
    }
  };
  await fill(KEY[scen].before);
  await shot(page, "byhand-answer");
  await page.getByRole("button", { name: "Submit payments" }).click();
  await expect(page.getByText(/wait, I paid for the Careem/)).toBeVisible();
  await shot(page, "byhand-late-message");
  await fill(KEY[scen].after);
  await page.getByRole("button", { name: "Submit updated payments" }).click();
  await expect(page.getByRole("heading", { name: "One friend has a question" })).toBeVisible();
  await shot(page, "byhand-explain");
  await page.getByLabel(/pays in total/).fill(String(KEY[scen].owes));
  await page.getByLabel("Mainly to").selectOption({ label: KEY[scen].you });
  await page.getByLabel(/What would you tell/).fill("Your karahi share plus your dishes and a share of tax, plus chai, minus half the parking.");
  await page.getByRole("button", { name: "Send reply" }).click();
}

async function wusoolPart(page: Page, scen: "A" | "B") {
  await expect(page.getByRole("heading", { name: /using Wusool/ })).toBeVisible();
  await shot(page, "wusool-intro");
  await page.getByRole("button", { name: /Start · open Wusool/ }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`Salaam, ${KEY[scen].you}`) })).toBeVisible({ timeout: 30_000 });
  await shot(page, "wusool-home");
  await page.getByRole("button", { name: /Add Outing/ }).click();
  await page.getByRole("button", { name: "Continue to invite" }).click();
  await expect(page.getByText("Get everyone in.")).toBeVisible();
  await page.getByRole("button", { name: "Open the study panel" }).click();
  await shot(page, "wusool-study-tab");
  await page.getByLabel("Study panel").getByRole("button", { name: "Add all 5" }).click();
  await expect(page.getByLabel("Study panel").getByRole("button", { name: "Added" })).toBeVisible();
  await page.getByLabel("Close the study panel").click();
  for (const n of FRIENDS[scen]) await expect(page.getByText(n).first()).toBeVisible();
  await page.getByRole("button", { name: /Go to outing/ }).click();
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByText("What do you have?")).toBeVisible();
  await page.getByRole("button", { name: "Open the study panel" }).click();
  const panel = page.getByLabel("Study panel");
  for (const b of await panel.getByRole("button", { name: "Attach" }).all()) {
    await b.click();
  }
  await expect(panel.getByRole("button", { name: "Attached" })).toHaveCount(3, { timeout: 30_000 });
  await page.getByLabel("Close the study panel").click();
  await expect(page.getByText("Added · 3", { exact: true })).toBeVisible({ timeout: 30_000 });
  await shot(page, "wusool-evidence");

  await page.getByRole("button", { name: "Next: tell the story" }).click();
  await page.getByRole("radio", { name: /Text/ }).click();
  await page.getByLabel("Story transcript").fill(STORIES[scen]);
  await shot(page, "wusool-story");
  await page.getByRole("button", { name: "Read my outing" }).click();
  await expect(page.getByRole("heading", { name: "What Wusool understood" })).toBeVisible({ timeout: 180_000 });

  // The late message arrives on this screen.
  await expect(page.getByRole("alertdialog", { name: "New message" })).toBeVisible({ timeout: 15_000 });
  await shot(page, "wusool-review-late-message");
  await page.getByRole("button", { name: "Got it" }).click();
  await page.getByLabel("Say or type a fix").fill(FIX[scen]);
  await page.getByRole("button", { name: "Apply fix" }).click();
  await expect(page.getByText("Fixed. Re-validated.")).toBeVisible();
  await page.getByRole("radio", { name: /Optimized/ }).click();
  await expect(page.getByRole("button", { name: "Review & confirm" })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole("button", { name: "Review & confirm" }).click();
  await expect(page.getByText("Every balance sums to zero")).toBeVisible({ timeout: 60_000 });
  await shot(page, "wusool-confirm");
  await page.getByRole("button", { name: /Publish to 6 members/ }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page).toHaveURL(/tab=settle/, { timeout: 90_000 });

  await page.getByRole("button", { name: "Open the study panel" }).click();
  await expect(panel.getByRole("button", { name: /I’ve published/ })).toBeEnabled({ timeout: 20_000 });
  await panel.getByRole("button", { name: /I’ve published/ }).click();
  await shot(page, "wusool-explain");
  await panel.getByLabel(/pays in total/).fill(String(KEY[scen].owes));
  await panel.getByLabel("Mainly to").selectOption({ label: KEY[scen].you });
  await panel.getByLabel(/What would you tell/).fill("Wusool shows your dishes plus a share of tax and the chai, minus half the parking.");
  await panel.getByRole("button", { name: "Send reply" }).click();
  await expect(panel.getByText("Last thing in the app")).toBeVisible();
  await page.getByLabel("Close the study panel").click();

  const [req, maaf] = KEY[scen].t6;
  await page.goto("/balances");
  await page.getByRole("button", { name: new RegExp(`${req} pays you`) }).click();
  await page.getByRole("button", { name: "Wusool", exact: true }).click();
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Request sent", { exact: true }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: new RegExp(`${maaf} pays you`) }).click();
  await page.getByRole("button", { name: /^Maaf/ }).first().click();
  await page.getByRole("button", { name: "Maaf ♥" }).click();
  await expect(page.getByText("Maaf recorded ♥")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Open the study panel" }).click();
  await shot(page, "wusool-t6");
  await panel.getByRole("button", { name: "I’ve done both" }).click();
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

    for (let part = 0; part < 2; part++) {
      const heading = page.getByRole("heading", { level: 1 });
      await expect(heading).toHaveText(/Settle (Do Darya Night|Port Grand Evening)/);
      const scen = (await heading.textContent())!.includes("Do Darya") ? "A" : "B";
      if ((await heading.textContent())!.includes("using Wusool")) await wusoolPart(page, scen);
      else await manualPart(page, scen);
      await expect(page.getByRole("heading", { name: "How was that?" })).toBeVisible({ timeout: 30_000 });
      await shot(page, "questions");
      await answerAllScales(page);
      await page.getByLabel(/hardest or most annoying/).fill(part ? "Second part felt easier." : "Tax was confusing.");
      await page.getByRole("button", { name: part === 0 ? "Continue to part 2" : "Continue" }).click();
    }

    await expect(page.getByRole("heading", { name: "Last questions" })).toBeVisible();
    await shot(page, "final");
    await page.getByRole("radio", { name: "Wusool", exact: true }).click();
    await page.getByLabel("Why?").fill("It did the tax maths for me.");
    await page.getByRole("button", { name: "Finish" }).click();
    await expect(page.getByRole("heading", { name: /Thank you/ })).toBeVisible();
    await shot(page, "thanks");

    const rows = (await (await ctx.request.get(`/api/study/export?key=${ADMIN}&format=json`)).json()).rows as Record<string, unknown>[];
    const mine = rows.slice(-2);
    for (const r of mine) {
      expect(r.completed).toBe(1);
      expect(r.people_correct).toBe(6);
      expect(r.explain_amount_ok).toBe(1);
      expect(r.explain_payee_ok).toBe(1);
      expect(r.tlx_raw).not.toBeNull();
      expect(r.sus).not.toBeNull();
      if (r.condition === "wusool") {
        expect(r.t6_request).toBe(1);
        expect(r.t6_maaf).toBe(1);
        expect(r.transfers_n).toBe(5);
        expect(r.time_correction_s).not.toBeNull();
        expect(r.ueq_overall).not.toBeNull();
      } else expect(r.first_people_correct_vs_before).toBe(6);
    }
    await ctx.close();
  });
