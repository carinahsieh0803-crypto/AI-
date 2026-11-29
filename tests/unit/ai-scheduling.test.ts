import { describe, expect, it } from "vitest";
import {
  createScheduleProposals,
  findAvailableScheduleSlots,
  getCurrentDateReply,
  isAvailabilityFollowUp,
  isAvailabilityQuestion,
  isGroupScheduleShortcut,
  parseAvailabilityDuration,
  parseSchedulingRequest,
} from "../../lib/ai-scheduling";
import {
  commitConfirmedProposals,
  findAvailableRanges,
  isValidDuration,
  type ProposalItem,
} from "../../lib/schedules";

const weekDates = Array.from(
  { length: 7 },
  (_, index) => new Date(2026, 10, 16 + index),
);
const weekKeys = weekDates.map((date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`);
const testNow = new Date(2026, 10, 16, 7);

describe("AI scheduling proposals", () => {
  it("AC-2.1-1 parses separate tasks, weekday, duration, and categories", () => {
    const parsed = parseSchedulingRequest(
      "幫我這週三下午排 2 小時複習微積分，晚上排 1 小時打電動",
      weekDates,
    );

    expect(parsed).toEqual({
      success: true,
      tasks: [
        {
          title: "複習微積分",
          category: "學習",
          durationHours: 2,
          dateKey: "2026-11-18",
          deadlineKey: undefined,
          window: { start: 12, end: 18 },
        },
        {
          title: "打電動",
          category: "娛樂",
          durationHours: 1,
          dateKey: "2026-11-18",
          deadlineKey: undefined,
          window: { start: 18, end: 21 },
        },
      ],
    });
  });

  it("AC-2.1-2 asks for more details when the instruction has no schedulable task", () => {
    expect(parseSchedulingRequest("你好嗎", weekDates)).toEqual({
      success: false,
      reason: "insufficient-details",
    });
  });

  it("AC-2.1-4 rejects blank instructions before scheduling", () => {
    expect(parseSchedulingRequest("   ", weekDates)).toEqual({
      success: false,
      reason: "insufficient-details",
    });
  });

  it("AC-1.2-7 answers the current calendar date and weekday", () => {
    expect(getCurrentDateReply(new Date(2026, 10, 29))).toBe(
      "今天是 2026 年 11 月 29 日（星期日）。",
    );
  });

  it("AC-4.2-5 returns only future ranges shared by every group member", () => {
    expect(findAvailableScheduleSlots(
      ["2026-11-28", "2026-11-29", "2026-11-30"],
      {
        "2026-11-28": [[], []],
        "2026-11-29": [
          [{ start: 8, end: 12 }],
          [{ start: 10, end: 14 }],
        ],
        "2026-11-30": [
          [{ start: 9, end: 11 }],
          [{ start: 13, end: 15 }],
        ],
      },
      2,
      new Date(2026, 10, 29, 11),
    )).toEqual([
      { date: "2026-11-29", start: 14, end: 21 },
      { date: "2026-11-30", start: 11, end: 13 },
      { date: "2026-11-30", start: 15, end: 21 },
    ]);
  });

  it("AC-4.2-5 accepts Chinese or numeric availability durations", () => {
    expect(parseAvailabilityDuration("小組有哪段時間可以約")).toBe(1);
    expect(parseAvailabilityDuration("找 2 小時的共同空檔")).toBe(2);
    expect(parseAvailabilityDuration("找兩小時的共同空檔")).toBe(2);
    expect(parseAvailabilityDuration("找 0 小時的共同空檔")).toBeNull();
  });

  it("AC-4.2-5 recognizes the exact next-week group availability question and follow-up", () => {
    expect(isAvailabilityQuestion("下周哪些時間可以安排大家的開會時間")).toBe(true);
    expect(isAvailabilityFollowUp("只有這一天嗎")).toBe(true);
  });

  it("AC-4.3-5 recognizes a group scheduling request without a stated task duration", () => {
    expect(isGroupScheduleShortcut("幫我安排一個大家都有空的時間")).toBe(true);
  });

  it("AC-2.2-1 finds the first open slot before a Friday deadline", () => {
    const parsed = parseSchedulingRequest(
      "這週五前找空檔幫我排 3 小時寫專案報告",
      weekDates,
    );
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const busyRangesByDate = Object.fromEntries(weekKeys.map((date) => [
      date,
      [[{ start: 8, end: 21 }]],
    ]));
    busyRangesByDate[weekKeys[3]] = [[{ start: 8, end: 10 }, { start: 13, end: 21 }]];
    expect(createScheduleProposals(parsed.tasks, weekKeys, busyRangesByDate, testNow)).toEqual([
      {
        title: "寫專案報告",
        category: "工作",
        date: weekKeys[3],
        start: 10,
        end: 13,
      },
    ]);
    expect(createScheduleProposals(parsed.tasks, weekKeys, {
      ...busyRangesByDate,
      [weekKeys[3]]: [[{ start: 8, end: 21 }]],
      [weekKeys[4]]: [[]],
    }, testNow)).toBeNull();
  });

  it("AC-2.2-2 returns no proposal when no continuous slot meets the requested duration", () => {
    const parsed = parseSchedulingRequest(
      "這週五前找空檔幫我排 3 小時寫專案報告",
      weekDates,
    );
    if (!parsed.success) throw new Error("Expected a valid scheduling request");

    const busyRangesByDate = Object.fromEntries(weekKeys.map((date) => [
      date,
      [[{ start: 8, end: 21 }]],
    ]));
    expect(createScheduleProposals(parsed.tasks, weekKeys, busyRangesByDate, testNow)).toBeNull();
  });

  it("AC-2.2-3 rejects zero and over-day durations", () => {
    expect(parseSchedulingRequest("排 0 小時寫報告", weekDates)).toEqual({
      success: false,
      reason: "invalid-duration",
    });
    expect(parseSchedulingRequest("排 25 小時寫報告", weekDates)).toEqual({
      success: false,
      reason: "invalid-duration",
    });
  });

  it("AC-4.3-1 proposes a duration that is free for every group member", () => {
    const parsed = parseSchedulingRequest(
      "幫我們小組這週找一個大家都有空的 2 小時排專題討論",
      weekDates,
    );
    if (!parsed.success) throw new Error("Expected a valid group scheduling request");

    const busyRangesByDate = Object.fromEntries(weekKeys.map((date) => [
      date,
      [
        [{ start: 8, end: 10 }, { start: 13, end: 21 }],
        [{ start: 8, end: 11 }, { start: 15, end: 21 }],
      ],
    ]));
    expect(createScheduleProposals(parsed.tasks, weekKeys, busyRangesByDate, testNow)).toEqual([
      {
        title: "小組專題討論",
        category: "工作",
        date: weekKeys[0],
        start: 11,
        end: 13,
      },
    ]);
  });

  it("AC-4.3-2 returns no group proposal when no shared slot is long enough", () => {
    const parsed = parseSchedulingRequest(
      "幫我們小組這週找一個大家都有空的 2 小時排專題討論",
      weekDates,
    );
    if (!parsed.success) throw new Error("Expected a valid group scheduling request");

    const busyRangesByDate = Object.fromEntries(weekKeys.map((date) => [
      date,
      [
        [{ start: 8, end: 12 }, { start: 13, end: 21 }],
        [{ start: 8, end: 11 }, { start: 12, end: 21 }],
      ],
    ]));
    expect(createScheduleProposals(parsed.tasks, weekKeys, busyRangesByDate, testNow)).toBeNull();
  });

  it("AC-2.2-4 never proposes past dates, past times today, or an explicit past weekday", () => {
    const now = new Date(2026, 10, 16, 12, 30);
    const task = [{
      title: "複習微積分",
      category: "學習",
      durationHours: 1,
      window: { start: 8, end: 18 },
    }];
    const proposals = createScheduleProposals(
      task,
      ["2026-11-15", "2026-11-16", "2026-11-17"],
      {
        "2026-11-15": [[]],
        "2026-11-16": [[]],
        "2026-11-17": [[]],
      },
      now,
    );

    expect(proposals).toEqual([{
      title: "複習微積分",
      category: "學習",
      date: "2026-11-16",
      start: 12.5,
      end: 13.5,
    }]);
    const parsed = parseSchedulingRequest(
      "這週一上午排 1 小時讀書",
      weekDates,
    );
    if (!parsed.success) throw new Error("Expected a valid scheduling request");

    expect(createScheduleProposals(
      parsed.tasks,
      weekKeys,
      Object.fromEntries(weekKeys.map((date) => [date, [[]]])),
      new Date(2026, 10, 18, 8),
    )).toBeNull();
  });

  it("AC-2.2-1 returns a free range before the requested deadline", () => {
    const available = findAvailableRanges(
      [
        { start: 9, end: 10 },
        { start: 14, end: 15 },
      ],
      { start: 8, end: 18 },
      3,
    );

    expect(available).toEqual([
      { start: 10, end: 14 },
      { start: 15, end: 18 },
    ]);
  });

  it("AC-2.2-2 returns no proposal when there is insufficient available time", () => {
    expect(findAvailableRanges(
      [
        { start: 8, end: 15 },
        { start: 16, end: 18 },
      ],
      { start: 8, end: 18 },
      3,
    ).length).toBe(0);
  });

  it("AC-2.2-3 rejects zero, negative, and over-day durations", () => {
    expect(isValidDuration(0)).toBe(false);
    expect(isValidDuration(-2)).toBe(false);
    expect(isValidDuration(25)).toBe(false);
  });

  it("AC-2.3-1 adds confirmed proposals exactly once", () => {
    const proposal: ProposalItem = {
      title: "複習微積分",
      category: "學習",
      day: 2,
      start: 15,
      end: 17,
    };

    expect(commitConfirmedProposals([], [proposal])).toEqual([proposal]);
  });

  it("AC-2.3-2 leaves existing items unchanged when no proposal is confirmed", () => {
    const existing: ProposalItem[] = [{
      title: "既有行程",
      category: "工作",
      day: 0,
      start: 9,
      end: 10,
    }];

    expect(commitConfirmedProposals(existing, [])).toEqual(existing);
  });

  it("AC-2.3-3 throws CONFLICT when a proposal overlaps a newer item", () => {
    const existing: ProposalItem[] = [{
      title: "新行程",
      category: "工作",
      day: 2,
      start: 16,
      end: 17,
    }];
    const proposal: ProposalItem = {
      title: "複習微積分",
      category: "學習",
      day: 2,
      start: 15,
      end: 17,
    };

    expect(() => commitConfirmedProposals(existing, [proposal])).toThrow("CONFLICT");
  });

  it("AC-2.3-4 does not duplicate an already confirmed proposal", () => {
    const proposal: ProposalItem = {
      title: "複習微積分",
      category: "學習",
      day: 2,
      start: 15,
      end: 17,
    };

    const firstCommit = commitConfirmedProposals([], [proposal]);
    expect(commitConfirmedProposals(firstCommit, [proposal])).toEqual(firstCommit);
  });
});
