import { expect, test } from "@playwright/test";

function dateAfterDays(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function dateInNextWeek(weekday: number) {
  const date = new Date();
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7) + 7 + weekday);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

async function showNextWeek(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "下一週" }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("AC-1.2-1 creates a categorized event in the calendar", async ({ page }) => {
  await showNextWeek(page);
  await page.getByRole("button", { name: "新增行程" }).click();
  await page.getByLabel("行程標題").fill("完成介面提案");
  await page.getByRole("combobox").first().selectOption("工作");
  await page.getByLabel("日期").fill(dateInNextWeek(1));
  await page.getByLabel("開始時間").fill("10:00");
  await page.getByLabel("結束時間").fill("11:00");
  await page.getByRole("button", { name: "儲存行程" }).click();
  await expect(page.getByRole("button", { name: /完成介面提案/ })).toHaveCount(1);
  await showNextWeek(page);
  await expect(page.getByRole("button", { name: /完成介面提案/ })).toHaveCount(0);
  await page.getByRole("button", { name: "上一週" }).click();
  await expect(page.getByRole("button", { name: /完成介面提案/ })).toHaveCount(1);
});

test("AC-1.2-2 rejects an empty event title", async ({ page }) => {
  await page.getByRole("button", { name: "新增行程" }).click();
  await page.getByRole("button", { name: "儲存行程" }).click();
  await expect(page.getByRole("status")).toContainText("請輸入標題");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("AC-1.2-3 rejects an invalid event time range", async ({ page }) => {
  await page.getByRole("button", { name: "新增行程" }).click();
  await page.getByLabel("行程標題").fill("無效時段");
  await page.getByLabel("開始時間").fill("11:00");
  await page.getByLabel("結束時間").fill("10:00");
  await page.getByRole("button", { name: "儲存行程" }).click();
  await expect(page.getByRole("status")).toContainText("結束時間必須晚於開始時間");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("AC-1.2-6 selects a date directly and blocks past schedules", async ({ page }) => {
  await page.getByRole("button", { name: "新增行程" }).click();
  const dateInput = page.getByLabel("日期");
  await expect(dateInput).toHaveAttribute("min", dateAfterDays(0));
  await dateInput.fill("2000-01-01");
  await dateInput.evaluate((input) => input.removeAttribute("min"));
  await page.getByLabel("行程標題").fill("不應建立的過去行程");
  await page.getByLabel("開始時間").fill("10:00");
  await page.getByLabel("結束時間").fill("11:00");
  await page.getByRole("button", { name: "儲存行程" }).click();

  await expect(page.getByRole("status")).toContainText("不能安排已經過去的日期或時間");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("button", { name: /不應建立的過去行程/ })).toHaveCount(0);
});

test("AC-1.2-4 hides all events after clearing every category", async ({ page }) => {
  for (const name of ["學習", "工作", "娛樂", "運動"]) {
    const option = page.locator(".category-option").filter({ hasText: name }).first();
    await option.click();
  }
  await expect(page.locator(".event-card")).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("AC-1.3-1 adds a custom category", async ({ page }) => {
  await page.getByRole("button", { name: "新增類別" }).first().click();
  await page.getByLabel("類別名稱").fill("社團");
  await page.getByRole("button", { name: "儲存類別" }).click();
  await expect(page.getByText("社團", { exact: true }).first()).toBeVisible();
});

test("AC-1.3-2 rejects a blank custom category name", async ({ page }) => {
  await page.getByRole("button", { name: "新增類別" }).first().click();
  await page.getByRole("button", { name: "儲存類別" }).click();
  await expect(page.getByRole("status")).toContainText("請輸入類別名稱");
});

test("AC-1.3-3 rejects a duplicate custom category name", async ({ page }) => {
  await page.getByRole("button", { name: "新增類別" }).first().click();
  await page.getByLabel("類別名稱").fill("運動");
  await page.getByRole("button", { name: "儲存類別" }).click();
  await expect(page.getByRole("status")).toContainText("類別名稱已存在");
});

test("AC-1.4-2 rejects saving an event in an occupied interval", async ({ page }) => {
  await page.getByRole("button", { name: "新增行程" }).click();
  await page.getByLabel("日期").fill(dateAfterDays(1));
  await page.getByLabel("行程標題").fill("既有未來行程");
  await page.getByLabel("開始時間").fill("11:00");
  await page.getByLabel("結束時間").fill("12:00");
  await page.getByRole("button", { name: "儲存行程" }).click();

  await page.getByRole("button", { name: "新增行程" }).click();
  await page.getByLabel("行程標題").fill("衝突行程");
  await page.getByLabel("日期").fill(dateAfterDays(1));
  await page.getByLabel("開始時間").fill("11:30");
  await page.getByLabel("結束時間").fill("11:45");
  await page.getByRole("button", { name: "儲存行程" }).click();
  await expect(page.getByRole("status")).toContainText("這個時段已有行程");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("AC-2.1-4 does not send a blank AI prompt", async ({ page }) => {
  await expect(page.getByRole("button", { name: "送出訊息" })).toBeDisabled();
  await expect(page.getByRole("textbox", { name: "輸入排程需求" })).toBeEmpty();
  await expect(page.locator(".proposal-card")).toHaveCount(0);
});

test("AC-2.1-1 parses separate task durations and categories into a proposal", async ({ page }) => {
  await showNextWeek(page);
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(
    "幫我這週三下午排 2 小時複習微積分，晚上排 1 小時打電動",
  );
  await page.getByRole("button", { name: "送出訊息" }).click();

  const proposal = page.locator(".proposal-card");
  await expect(proposal.getByText("複習微積分", { exact: true })).toBeVisible();
  await expect(proposal.getByText("打電動", { exact: true })).toBeVisible();
  await expect(proposal.getByText("學習", { exact: true })).toBeVisible();
  await expect(proposal.getByText("娛樂", { exact: true })).toBeVisible();
  await expect(proposal.getByText(/13:00 – 15:00/)).toBeVisible();
  await expect(proposal.getByText(/18:00 – 19:00/)).toBeVisible();
  await expect(page.getByRole("button", { name: /複習微積分/ })).toHaveCount(0);
});

test("AC-2.1-2 explains an instruction that cannot be parsed", async ({ page }) => {
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill("你好嗎");
  await page.getByRole("button", { name: "送出訊息" }).click();
  await expect(page.getByText(/請補充要安排的任務與時長/)).toBeVisible();
  await expect(page.locator(".proposal-card")).toHaveCount(0);
});

test("AC-1.2-7 answers today's date and weekday", async ({ page }) => {
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill("今天幾月幾號");
  await page.getByRole("button", { name: "送出訊息" }).click();
  await expect(page.locator(".chat-assistant").last()).toContainText(
    /^今天是 \d{4} 年 \d{1,2} 月 \d{1,2} 日（星期[一二三四五六日]）。$/,
  );
});

test("AC-4.2-5 answers which slots are free for all group members", async ({ page }) => {
  await page.getByRole("button", { name: /小組模式/ }).click();
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(
    "下周哪些時間可以安排大家的開會時間",
  );
  await page.getByRole("button", { name: "送出訊息" }).click();
  const answer = page.locator(".chat-assistant").last();
  await expect(answer).toContainText(/「週末探險隊」全員下週至少 1 小時的空檔：/);
  await expect(answer).toContainText(/週一/);
  await expect(answer).toContainText(/週日/);

  await page.getByRole("textbox", { name: "輸入排程需求" }).fill("只有這一天嗎");
  await page.getByRole("button", { name: "送出訊息" }).click();
  const followUpAnswer = page.locator(".chat-assistant").last();
  await expect(followUpAnswer).toContainText(/全員下週至少 1 小時的空檔：/);
  await expect(followUpAnswer).toContainText(/週一/);
  await expect(followUpAnswer).toContainText(/週日/);

  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(
    "幫我安排一個大家都有空的時間",
  );
  await page.getByRole("button", { name: "送出訊息" }).click();
  const proposal = page.locator(".proposal-card");
  await expect(proposal.getByText("小組會議", { exact: true })).toBeVisible();
  const [, nextMondayMonth, nextMondayDay] = dateInNextWeek(0).split("-").map(Number);
  await expect(proposal.getByText(`${nextMondayMonth}月${nextMondayDay}日`)).toBeVisible();
  await expect(page.getByRole("button", { name: /小組會議/ })).toHaveCount(0);
  await page.getByRole("button", { name: "確認排程" }).click();
  await expect(page.getByRole("button", { name: /小組會議/ })).toHaveCount(1);
});

test("AC-2.3-1 only adds AI suggestions after confirmation", async ({ page }) => {
  await showNextWeek(page);
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill("幫我安排本週三兩小時複習微積分");
  await page.getByRole("button", { name: "送出訊息" }).click();
  await expect(page.getByText("複習微積分", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /複習微積分/ })).toHaveCount(0);
  await page.getByRole("button", { name: "確認排程" }).click();
  await expect(page.getByRole("button", { name: /複習微積分/ })).toHaveCount(1);
});

test("AC-2.3-2 cancelling an AI proposal adds no events", async ({ page }) => {
  await showNextWeek(page);
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill("幫我安排本週三兩小時複習微積分");
  await page.getByRole("button", { name: "送出訊息" }).click();
  await expect(page.getByText("排程提案", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.getByRole("button", { name: /複習微積分/ })).toHaveCount(0);
});

test("AC-2.3-3 rechecks and rejects a proposal after a new event conflicts", async ({ page }) => {
  await showNextWeek(page);
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(
    "幫我這週三下午排 2 小時複習微積分",
  );
  await page.getByRole("button", { name: "送出訊息" }).click();
  await expect(page.locator(".proposal-card").getByText(/目前無時間衝突/)).toBeVisible();

  await page.getByRole("button", { name: "新增行程" }).click();
  await page.getByLabel("行程標題").fill("新衝突行程");
  await page.getByLabel("日期").fill(dateInNextWeek(2));
  await page.getByLabel("開始時間").fill("13:00");
  await page.getByLabel("結束時間").fill("14:00");
  await page.getByRole("button", { name: "儲存行程" }).click();

  await expect(page.locator(".proposal-card").getByText(/時段已有衝突/)).toBeVisible();
  await page.getByRole("button", { name: "確認排程" }).click();
  await expect(page.getByRole("status")).toContainText("提案時段已有新行程");
  await expect(page.getByRole("button", { name: /新衝突行程/ })).toHaveCount(1);
  await expect(page.getByRole("button", { name: /複習微積分/ })).toHaveCount(0);
});

test("AC-4.1-1 masks member private schedule details in group mode", async ({ page }) => {
  await page.getByRole("button", { name: /小組模式/ }).click();
  await expect(page.getByText("隱私保護已開啟")).toBeVisible();
  await expect(page.getByRole("button", { name: /忙碌中/ }).first()).toBeVisible();
  await expect(page.getByText("忙碌中", { exact: true }).first()).toBeVisible();
});

test("AC-3.1-1 creates a group and switches to its shared calendar", async ({ page }) => {
  await page.getByRole("button", { name: /小組模式/ }).click();
  await page.getByRole("button", { name: "建立小組" }).first().click();
  await page.getByLabel("小組名稱").fill("週三讀書會");
  await page.getByRole("button", { name: "建立小組" }).last().click();
  await expect(page.getByRole("heading", { name: "週三讀書會." })).toBeVisible();
  await expect(page.getByRole("button", { name: "邀請成員" })).toBeVisible();
});

test("AC-3.2-1 switches to a selected group calendar", async ({ page }) => {
  await page.getByRole("button", { name: /小組模式/ }).click();
  await page.getByRole("button", { name: /產品設計小組/ }).click();
  await expect(page.getByRole("heading", { name: "產品設計小組." })).toBeVisible();
  await expect(page.getByText("目前顯示展示資料；連接小組服務後才會同步成員行程。")).toBeVisible();
});

test("AC-3.3-1 adds a shared group event and updates the group calendar", async ({ page }) => {
  await page.getByRole("button", { name: /小組模式/ }).click();
  await page.getByRole("button", { name: "新增行程" }).click();
  await page.getByLabel("行程標題").fill("週四晚上 8 點線上進度討論");
  await page.getByLabel("日期").fill(dateAfterDays(3));
  await page.getByLabel("開始時間").fill("20:00");
  await page.getByLabel("結束時間").fill("21:00");
  await page.getByRole("button", { name: "儲存行程" }).click();
  await expect(page.getByRole("button", { name: /週四晚上 8 點線上進度討論/ })).toHaveCount(1);
});

test("AC-4.3-1 confirms a group AI proposal before adding it", async ({ page }) => {
  await page.getByRole("button", { name: /小組模式/ }).click();
  await showNextWeek(page);
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill("幫我們小組這週找一個大家都有空的 2 小時排專題討論");
  await page.getByRole("button", { name: "送出訊息" }).click();
  await expect(page.getByText("小組專題討論", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /小組專題討論/ })).toHaveCount(0);
  await page.getByRole("button", { name: "確認排程" }).click();
  await expect(page.getByRole("button", { name: /小組專題討論/ })).toHaveCount(1);
});

test("AC-4.3-3 cancelling a group proposal adds no shared event", async ({ page }) => {
  await page.getByRole("button", { name: /小組模式/ }).click();
  await showNextWeek(page);
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(
    "幫我們小組這週找一個大家都有空的 2 小時排專題討論",
  );
  await page.getByRole("button", { name: "送出訊息" }).click();
  await expect(page.locator(".proposal-card").getByText("小組專題討論", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.getByRole("button", { name: /小組專題討論/ })).toHaveCount(0);
});

test("AC-1.2-1 navigates between actual weeks and months", async ({ page }) => {
  const weekRange = page.locator(".week-range");
  const initialWeek = await weekRange.innerText();

  await page.getByRole("button", { name: "下一週" }).click();
  await expect(weekRange).not.toHaveText(initialWeek);
  await expect(page.getByRole("grid", { name: "週行事曆" })).toBeVisible();

  await page.getByRole("button", { name: "上一週" }).click();
  await expect(weekRange).toHaveText(initialWeek);

  await page.getByRole("button", { name: "下一週" }).click();
  await page.getByRole("button", { name: "今天" }).click();
  await expect(weekRange).toHaveText(initialWeek);

  await page.getByRole("button", { name: "月", exact: true }).click();
  await expect(page.getByRole("grid", { name: "月行事曆" })).toBeVisible();
  await expect(page.getByRole("button", { name: "月", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "週", exact: true })).toHaveAttribute("aria-pressed", "false");
  const initialMonth = await weekRange.innerText();

  await page.getByRole("button", { name: "下個月" }).click();
  await expect(weekRange).not.toHaveText(initialMonth);
  await page.getByRole("button", { name: "上個月" }).click();
  await expect(weekRange).toHaveText(initialMonth);

  await page.getByRole("button", { name: "下個月" }).click();
  await page.getByRole("button", { name: "今天" }).click();
  await expect(weekRange).toHaveText(initialMonth);
});
