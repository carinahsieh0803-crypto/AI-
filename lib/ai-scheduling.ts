import {
  findAvailableRanges,
  findCommonAvailableRanges,
  isValidDuration,
  isPastSchedule,
  type TimeRange,
} from "./schedules";

export type SchedulingTask = {
  title: string;
  category: string;
  durationHours: number;
  dateKey?: string;
  deadlineKey?: string;
  window?: TimeRange;
};

export type SchedulingProposal = TimeRange & {
  title: string;
  category: string;
  date: string;
};

export type AvailableScheduleSlot = TimeRange & {
  date: string;
};

type ParseResult =
  | { success: true; tasks: SchedulingTask[] }
  | { success: false; reason: "invalid-duration" | "insufficient-details" };

const chineseNumbers: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  兩: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

const weekdayIndexes: Record<string, number> = {
  一: 0,
  二: 1,
  三: 2,
  四: 3,
  五: 4,
  六: 5,
  日: 6,
  天: 6,
};

function parseChineseNumber(value: string) {
  if (value === "十") return 10;
  if (value.startsWith("十")) {
    return 10 + (chineseNumbers[value[1]] ?? 0);
  }
  if (value.includes("十")) {
    const [tens, ones] = value.split("十");
    return (chineseNumbers[tens] ?? 1) * 10 + (chineseNumbers[ones] ?? 0);
  }
  return chineseNumbers[value] ?? Number.NaN;
}

function parseDuration(value: string, unit: string) {
  const amount = /^\d+(?:\.\d+)?$/.test(value)
    ? Number(value)
    : parseChineseNumber(value);
  return unit.startsWith("分") ? amount / 60 : amount;
}

function resolveDateKey(text: string, weekDates: Date[]) {
  const weekday = text.match(/(?:本|這)?週([一二三四五六日天])|(?:星期|禮拜)([一二三四五六日天])/);
  if (weekday) {
    const index = weekdayIndexes[weekday[1] ?? weekday[2]];
    return weekDates[index] ? toDateKey(weekDates[index]) : undefined;
  }

  const relativeDay = text.match(/今天|今日|明天|後天/);
  if (relativeDay) {
    const offset = relativeDay[0] === "後天" ? 2 : relativeDay[0] === "明天" ? 1 : 0;
    const target = new Date();
    target.setDate(target.getDate() + offset);
    const key = toDateKey(target);
    return weekDates.some((date) => toDateKey(date) === key) ? key : undefined;
  }

  return undefined;
}

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function resolveWindow(text: string, durationHours: number): TimeRange | undefined {
  const explicitTime = text.match(/(上午|早上|下午|晚上)?\s*(\d{1,2})[:：](\d{2})/);
  if (explicitTime) {
    const period = explicitTime[1];
    let hour = Number(explicitTime[2]);
    const minute = Number(explicitTime[3]);
    if (hour > 23 || minute > 59) return undefined;
    if (period === "下午" || period === "晚上") {
      if (hour < 12) hour += 12;
    } else if ((period === "上午" || period === "早上") && hour === 12) {
      hour = 0;
    }
    const start = hour + minute / 60;
    return { start, end: start + durationHours };
  }

  if (/上午|早上/.test(text)) return { start: 8, end: 12 };
  if (/中午/.test(text)) return { start: 11, end: 14 };
  if (/下午/.test(text)) return { start: 12, end: 18 };
  if (/晚上|晚間/.test(text)) return { start: 18, end: 21 };
  return undefined;
}

function resolveCategory(title: string) {
  if (/複習|讀書|學習|課程|作業|考試/.test(title)) return "學習";
  if (/工作|專案|報告|會議|簡報/.test(title)) return "工作";
  if (/打電動|遊戲|休息|娛樂|電影|聚會/.test(title)) return "娛樂";
  return "工作";
}

export function getCurrentDateReply(now = new Date()) {
  const weekdays = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  return `今天是 ${now.getFullYear()} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日（${weekdays[now.getDay()]}）。`;
}

export function parseAvailabilityDuration(input: string) {
  const durationMatch = input.match(
    /(\d+(?:\.\d+)?|[零一二兩三四五六七八九十]+)\s*(小時|小時鐘|鐘頭|分鐘|分)/,
  );
  if (!durationMatch) return 1;
  const duration = parseDuration(durationMatch[1], durationMatch[2]);
  return isValidDuration(duration) ? duration : null;
}

export function isAvailabilityQuestion(input: string) {
  return /還有|有哪些|哪些|哪一些|什麼時候|何時/.test(input)
    && /時間|時段|空檔/.test(input)
    && /安排|小組|大家|成員|空閒|有空|開會|時間/.test(input);
}

export function isAvailabilityFollowUp(input: string) {
  return /只有|其他天|別的時段|其他時間|還有嗎|還有呢/.test(input);
}

export function isGroupScheduleShortcut(input: string) {
  return /幫我|幫我們|安排|排/.test(input)
    && /大家|全員|小組|共同/.test(input)
    && /有空|空檔|時間|時段/.test(input);
}

export function findAvailableScheduleSlots(
  dateKeys: string[],
  busyRangesByDate: Record<string, TimeRange[][]>,
  durationHours: number,
  now = new Date(),
): AvailableScheduleSlot[] {
  if (!isValidDuration(durationHours)) return [];

  const todayKey = toDateKey(now);
  return dateKeys
    .filter((date) => date >= todayKey)
    .flatMap((date) => {
      const memberRanges = busyRangesByDate[date] ?? [];
      const window = date === todayKey
        ? {
          start: Math.max(8, now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600),
          end: 21,
        }
        : { start: 8, end: 21 };
      if (window.end <= window.start) return [];

      const available = memberRanges.length > 1
        ? findCommonAvailableRanges(memberRanges, window, durationHours)
        : findAvailableRanges(memberRanges[0] ?? [], window, durationHours);
      return available.map((range) => ({ date, ...range }));
    });
}

function resolveTitle(text: string, durationStart: number, durationEnd: number) {
  const afterDuration = text.slice(durationEnd).trim();
  const title = (afterDuration || text.slice(0, durationStart))
    .replace(/^[\s，,、：:。]*((?:幫我|幫我們|替我|安排|排入|排|找空檔|找時間|預留|的時間)\s*)+/u, "")
    .replace(/[\s，,、；;。.!！?？]+$/u, "")
    .trim();
  return title;
}

export function parseSchedulingRequest(
  input: string,
  weekDates: Date[],
): ParseResult {
  const text = input.trim();
  if (!text) return { success: false, reason: "insufficient-details" };

  const globalDateKey = resolveDateKey(text, weekDates);
  const isDeadline = /前(?:找|安排|排|完成|要)?/.test(text);
  const globalDeadlineKey = isDeadline ? globalDateKey : undefined;
  const segments = text.split(/[,，、;；\n]+|以及|然後|並且/).filter(Boolean);
  const durationPattern = /(\d+(?:\.\d+)?|[零一二兩三四五六七八九十]+)\s*(小時|小時鐘|鐘頭|分鐘|分)/g;
  const tasks: SchedulingTask[] = [];

  for (const segment of segments) {
    durationPattern.lastIndex = 0;
    const durationMatch = durationPattern.exec(segment);
    if (!durationMatch) continue;

    const durationHours = parseDuration(durationMatch[1], durationMatch[2]);
    if (!isValidDuration(durationHours)) {
      return { success: false, reason: "invalid-duration" };
    }

    let title = resolveTitle(
      segment,
      durationMatch.index,
      durationMatch.index + durationMatch[0].length,
    );
    if (!title) return { success: false, reason: "insufficient-details" };
    if (/小組/.test(text) && !title.includes("小組")) {
      title = `小組${title}`;
    }

    const dateKey = resolveDateKey(segment, weekDates) ?? globalDateKey;
    const deadlineKey = /前/.test(segment) ? dateKey : globalDeadlineKey;
    tasks.push({
      title,
      category: resolveCategory(title),
      durationHours,
      dateKey: deadlineKey ? undefined : dateKey,
      deadlineKey,
      window: resolveWindow(segment, durationHours)
        ?? resolveWindow(text, durationHours),
    });
  }

  return tasks.length > 0
    ? { success: true, tasks }
    : { success: false, reason: "insufficient-details" };
}

export function createScheduleProposals(
  tasks: SchedulingTask[],
  dateKeys: string[],
  busyRangesByDate: Record<string, TimeRange[][]>,
  now = new Date(),
): SchedulingProposal[] | null {
  const reservations = new Map<string, TimeRange[][]>();
  const proposals: SchedulingProposal[] = [];
  const todayKey = toDateKey(now);

  for (const task of tasks) {
    const candidateDates = dateKeys.filter((date) => (
      date >= todayKey && (task.dateKey ? date === task.dateKey
        : task.deadlineKey ? date < task.deadlineKey
          : true)
    ));
    let selected: SchedulingProposal | undefined;

    for (const date of candidateDates) {
      const memberRanges = reservations.get(date)
        ?? busyRangesByDate[date]
        ?? [];
      const requestedWindow = task.window ?? { start: 8, end: 21 };
      const window = date === todayKey
        ? { ...requestedWindow, start: Math.max(
          requestedWindow.start,
          now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600,
        ) }
        : requestedWindow;
      if (window.end <= window.start) continue;
      const available = memberRanges.length > 1
        ? findCommonAvailableRanges(memberRanges, window, task.durationHours)
        : findAvailableRanges(memberRanges[0] ?? [], window, task.durationHours);
      const range = available[0];
      if (!range) continue;

      const proposal = {
        title: task.title,
        category: task.category,
        date,
        start: range.start,
        end: range.start + task.durationHours,
      };
      if (isPastSchedule(date, proposal.start, now)) continue;
      selected = proposal;

      reservations.set(
        date,
        (memberRanges.length > 0 ? memberRanges : [[]]).map((ranges) => [
          ...ranges,
          { start: proposal.start, end: proposal.end },
        ]),
      );
      break;
    }

    if (!selected) return null;
    proposals.push(selected);
  }

  return proposals;
}
