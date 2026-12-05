// AI 管家的排程解析（規則式，不需要 API 金鑰）
import { createScheduleProposals, type SchedulingProposal } from "./ai-scheduling";
import { getCalendarDates, getDateKey, parseDateKey } from "./calendar";
import type { TimeRange } from "./schedules";

const NUM = "(?:\\d+(?:\\.\\d+)?|[一二兩三四五六七八九十]+)";
const WEEKDAYS = "一二三四五六日天";

type When = { dates?: string[]; deadline?: string; period?: string; repeatDaily?: boolean };

function toNumber(value: string) {
  if (/^\d/.test(value)) return Number(value);
  const digit = (c: string) => (c === "兩" ? 2 : "一二三四五六七八九".indexOf(c) + 1);
  if (!value.includes("十")) return digit(value);
  const [tens, ones] = value.split("十");
  return (tens ? digit(tens) : 1) * 10 + (ones ? digit(ones) : 0);
}

function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function extractDate(input: string, now: Date): { rest: string; when: When; error?: string } {
  let rest = input;
  const when: When = {};
  const today = parseDateKey(getDateKey(now));
  const monday = getCalendarDates(today, "week")[0];
  const take = (pattern: RegExp) => {
    const match = rest.match(pattern);
    if (match) rest = rest.replace(match[0], " ");
    return match;
  };
  let match: RegExpMatchArray | null;

  if ((match = take(/(\d{1,2})\s*(?:月|\/)\s*(\d{1,2})\s*[日號]?/))) {
    const month = Number(match[1]);
    const day = Number(match[2]);
    let date = new Date(today.getFullYear(), month - 1, day, 12);
    // 超過半年以前的日期視為明年
    if (today.getTime() - date.getTime() > 180 * 86_400_000) date = new Date(today.getFullYear() + 1, month - 1, day, 12);
    if (date.getMonth() !== month - 1) return { rest, when, error: `沒有 ${month}/${day} 這個日期。` };
    when.dates = [getDateKey(date)];
  } else if ((match = take(/大後天|後天|明天|明早|明晚|今天|今日|今晚/))) {
    const word = match[0];
    const offset = word === "大後天" ? 3 : word === "後天" ? 2 : word.startsWith("明") ? 1 : 0;
    when.dates = [getDateKey(addDays(today, offset))];
    if (word.endsWith("晚")) when.period = "晚上";
    if (word.endsWith("早")) when.period = "早上";
  } else if ((match = take(new RegExp(`(下下|下個|下|這個|這|本)?(?:週|周|星期|禮拜)([${WEEKDAYS}])(?!末)`)))) {
    const prefix = match[1] ?? "";
    const index = Math.min(WEEKDAYS.indexOf(match[2]), 6);
    const weeks = prefix === "下下" ? 2 : prefix.startsWith("下") ? 1 : 0;
    let date = addDays(monday, weeks * 7 + index);
    // 只說「週三」且本週已過，就排下一個週三
    if (!prefix && getDateKey(date) < getDateKey(today)) date = addDays(date, 7);
    when.dates = [getDateKey(date)];
  } else if ((match = take(/(下下|下個|下|這個|這|本)?(週末|周末)/))) {
    const weeks = match[1] === "下下" ? 2 : match[1]?.startsWith("下") ? 1 : 0;
    when.dates = [5, 6].map((index) => getDateKey(addDays(monday, weeks * 7 + index)));
  } else if ((match = take(/(下下|下個|下|這個|這|本)(?:週|周|星期|禮拜)/))) {
    const weeks = match[1] === "下下" ? 2 : match[1].startsWith("下") ? 1 : 0;
    when.dates = Array.from({ length: 7 }, (_, index) => getDateKey(addDays(monday, weeks * 7 + index)));
  }

  if (when.dates && /^\s*(之前|以前|前)/.test(rest.slice(match?.index ?? 0))) {
    rest = rest.replace(/之前|以前|前/, " ");
    when.deadline = when.dates[0];
    when.dates = undefined;
  }
  return { rest, when };
}

function periodWindow(period: string | undefined): TimeRange | undefined {
  if (!period) return undefined;
  if (period === "凌晨") return { start: 0, end: 6 };
  if (period === "清晨" || period === "早上" || period === "上午") return { start: 6, end: 12 };
  if (period === "中午") return { start: 11, end: 14 };
  if (period === "下午") return { start: 12, end: 18 };
  if (period === "傍晚") return { start: 17, end: 20 };
  return { start: 18, end: 24 };
}

function toHour(raw: string, minutes: string | undefined, half: boolean, period: string | undefined) {
  let hour = toNumber(raw);
  if (period === "下午" || period === "傍晚" || period === "晚上" || period === "晚間") {
    if (hour < 12) hour += 12;
    else if (hour === 12 && period !== "下午") hour = 24;
  } else if (period === "中午") {
    if (hour < 5) hour += 12;
  } else if (!period && hour >= 1 && hour <= 5) {
    hour += 12;
  }
  return hour + (half ? 0.5 : Number(minutes ?? 0) / 60);
}

function parseSegment(segment: string, now: Date, inherited: When) {
  const dated = extractDate(segment, now);
  let rest = dated.rest;
  const when: When = { ...dated.when };
  const repeatDaily = /每天|每日|天天/.test(rest);
  if (repeatDaily) rest = rest.replace(/每天|每日|天天/g, " ");
  when.repeatDaily = repeatDaily || inherited.repeatDaily;

  const periodMatch = rest.match(/凌晨|清晨|早上|上午|中午|下午|傍晚|晚上|晚間/);
  if (periodMatch) {
    when.period = periodMatch[0];
    rest = rest.replace(periodMatch[0], " ");
  }
  const period = when.period ?? inherited.period;

  let duration: number | undefined;
  const hourMatch = rest.match(new RegExp(`(?:(半)|(${NUM})\\s*個?(半)?)\\s*(?:小時|鐘頭)(半)?(?:鐘)?`));
  if (hourMatch) {
    duration = hourMatch[1] ? 0.5 : toNumber(hourMatch[2]) + (hourMatch[3] || hourMatch[4] ? 0.5 : 0);
    rest = rest.replace(hourMatch[0], " ");
  }
  const minuteMatch = rest.match(new RegExp(`(${NUM})\\s*分鐘`));
  if (minuteMatch) {
    duration = (duration ?? 0) + toNumber(minuteMatch[1]) / 60;
    rest = rest.replace(minuteMatch[0], " ");
  }

  const clock = `(${NUM})\\s*(?::(\\d{2})|點(?:(半)|(\\d{1,2})分?)?)`;
  const rangeMatch = rest.match(new RegExp(`(\\d{1,2}|[一二兩三四五六七八九十]+)\\s*(?::(\\d{2})|點(半)?)?\\s*(?:到|至|-|~)\\s*${clock}`));
  const timeMatch = rangeMatch ? null : rest.match(new RegExp(clock));
  let start: number | undefined;
  if (rangeMatch) {
    start = toHour(rangeMatch[1], rangeMatch[2], Boolean(rangeMatch[3]), period);
    let end = toHour(rangeMatch[4], rangeMatch[5] ?? rangeMatch[7], Boolean(rangeMatch[6]), period);
    if (end <= start && end + 12 > start) end += 12;
    duration = end - start;
    rest = rest.replace(rangeMatch[0], " ");
  } else if (timeMatch && !(timeMatch[0] === "一點" && !period)) {
    start = toHour(timeMatch[1], timeMatch[2] ?? timeMatch[4], Boolean(timeMatch[3]), period);
    rest = rest.replace(timeMatch[0], " ");
  }

  const filler = "請|麻煩|可以|能不能|能|幫我們|幫我|幫忙|幫|替我|我想要|我想|我要|想要|需要|安排|排程|排入|排(?!球|練|舞)|預留|新增|加入|找一個|找個|找一段|找|給|時間|時段|空檔|行事曆|行程|一下|一段|一個|在|的|去|要|有";
  const title = rest
    .replace(/\s+/g, " ")
    .replace(new RegExp(`^(?:${filler}|\\s|[。.!?:])+`), "")
    .replace(new RegExp(`(?:幫我安排|幫我排|安排|時間|時段|行程|的|吧|嗎|喔|一下|\\s|[。.!?:])+$`), "")
    .trim();

  const hasSignal = duration !== undefined || start !== undefined
    || Boolean(when.dates || when.deadline || when.period || when.repeatDaily)
    || /安排|排|預留|新增/.test(segment);
  return { title, duration, start, when, hasSignal, error: dated.error };
}

export const PERIOD_GUIDE = "上午 06:00–12:00、中午 11:00–14:00、下午 12:00–18:00、傍晚 17:00–20:00、晚上 18:00–24:00";

function categoryOf(title: string, names: string[]) {
  // 句子裡直接提到使用者自訂的類別名稱時，以它為準
  const named = names.find((name) => title.includes(name));
  if (named) return named;
  if (/複習|讀|看書|閱讀|學習|課|作業|考試|念書|唸書|練|舞蹈|聲樂|鋼琴/.test(title)) return "學習";
  if (/打電動|遊戲|休息|娛樂|電影|聚會|聚餐|逛街|運動|打球|唱歌|追劇/.test(title)) return "娛樂";
  return "工作";
}

export type ButlerResult =
  | { success: true; proposals: SchedulingProposal[]; usedDefaultDuration: boolean }
  | { success: false; reply: string };

function clockText(hour: number) {
  const minutes = Math.round(hour * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

const EXAMPLE = "例如「下週三下午排 2 小時複習微積分」或「明天 3 點到 5 點寫報告」。";

export function planFromMessage(
  input: string,
  options: {
    viewDateKeys: string[];
    busyFor: (dateKey: string) => TimeRange[][];
    defaultTitle?: string;
    categoryNames?: string[];
    now?: Date;
  },
): ButlerResult {
  const now = options.now ?? new Date();
  // 往後進位到半點，避免使用者按「確認」時提案已經變成過去時間
  const earliest = new Date(now);
  earliest.setMinutes(Math.ceil((now.getMinutes() + 5) / 30) * 30, 0, 0);
  const todayKey = getDateKey(now);
  const segments = input.normalize("NFKC").split(/[,、;。\n]+|以及|然後|並且|還有/).filter((s) => s.trim());

  let inherited: When = {};
  const proposals: SchedulingProposal[] = [];
  const extraBusy = new Map<string, TimeRange[]>();
  let usedDefaultDuration = false;
  let sawSignal = false;

  for (const segment of segments) {
    const parsed = parseSegment(segment, now, inherited);
    if (parsed.error) return { success: false, reply: parsed.error };
    sawSignal ||= parsed.hasSignal;
    const hasOwnDate = Boolean(parsed.when.dates || parsed.when.deadline);
    const when: When = {
      dates: hasOwnDate ? parsed.when.dates : inherited.dates,
      deadline: hasOwnDate ? parsed.when.deadline : inherited.deadline,
      period: parsed.when.period ?? (parsed.start === undefined ? inherited.period : undefined),
      repeatDaily: parsed.when.repeatDaily ?? inherited.repeatDaily,
    };
    // 「幫大家找有空的時間」這類句子沒有實際任務名稱，改用預設標題
    if (options.defaultTitle && /^(大家|全員|小組|共同|我們|有空|空閒|都|的|時間)+$/.test(parsed.title)) parsed.title = "";
    if (!parsed.title) {
      inherited = when;
      continue;
    }
    if (!parsed.hasSignal && !sawSignal) continue;
    inherited = { dates: when.dates, deadline: when.deadline, repeatDaily: when.repeatDaily };

    const duration = parsed.duration ?? 1;
    if (parsed.duration === undefined) usedDefaultDuration = true;
    if (!(duration > 0 && duration <= 16)) return { success: false, reply: "時長需大於 0 且不超過 16 小時，請調整後再試。" };
    const fullWindow = parsed.start !== undefined
      ? { start: parsed.start, end: parsed.start + duration }
      : periodWindow(when.period) ?? { start: 6, end: 24 };
    if (fullWindow.start < 6) return { success: false, reply: "行事曆的時間是早上 06:00 到晚上 24:00，請換一個時段。" };
    if (fullWindow.end > 24) return { success: false, reply: "這個時段會超過晚上 12 點，請拆開安排。" };

    let dateKeys = when.dates;
    if (!dateKeys) {
      // 沒指定日期：從今天起找兩週
      dateKeys = Array.from({ length: 14 }, (_, index) => getDateKey(addDays(parseDateKey(todayKey), index)))
        .filter((key) => !when.deadline || key < when.deadline);
      // 使用者正在看未來的某一週時，優先排在那一週
      const viewed = options.viewDateKeys.filter((key) => key > todayKey && (!when.deadline || key < when.deadline));
      if (viewed.length === 7) dateKeys = viewed;
    }
    if (dateKeys.every((key) => key < todayKey)) {
      return { success: false, reply: `「${parsed.title}」指定的日期已經過了，可以改說「下週…」。` };
    }

    // 沒指定確切時間時，先找 08:00 以後，找不到才用到清晨
    const windows = parsed.start === undefined && fullWindow.start === 6
      ? [{ start: 8, end: fullWindow.end }, fullWindow]
      : [fullWindow];
    const task = {
      title: parsed.title,
      category: categoryOf(parsed.title, options.categoryNames ?? []),
      durationHours: duration,
    };

    // 「下週每天」等重複指令必須逐日建立提案，不能只取整週第一個空檔。
    // 每天各自檢查忙碌時段，並把已選時段加入 extraBusy，避免同一天的其他任務重疊。
    const targetDates = when.repeatDaily
      ? dateKeys.filter((key) => key >= todayKey)
      : [undefined];
    if (when.repeatDaily && targetDates.length === 0) {
      return { success: false, reply: `「${parsed.title}」指定的日期已經過了，可以改說「下週…」。` };
    }

    const segmentProposals: SchedulingProposal[] = [];
    for (const targetDate of targetDates) {
      const candidateDates = targetDate ? [targetDate] : dateKeys;
      const busy = Object.fromEntries(candidateDates.map((key) => {
        const members = options.busyFor(key);
        return [key, (members.length ? members : [[]]).map((ranges) => [...ranges, ...(extraBusy.get(key) ?? [])])];
      }));

      let result: SchedulingProposal[] | null = null;
      for (const window of windows) {
        result = createScheduleProposals(
          [{ ...task, window }],
          candidateDates,
          busy,
          earliest,
        );
        if (result) break;
      }

      if (!result) {
        const range = `${when.period ?? "可安排時段"}（${clockText(fullWindow.start)}–${clockText(fullWindow.end)}）`;
        return {
          success: false,
          reply: when.repeatDaily
            ? `「${parsed.title}」並非每天都有${range}的連續 ${Math.round(duration * 100) / 100} 小時空檔，請調整時間或改短時長後再試。`
            : `「${parsed.title}」在${range}找不到連續 ${Math.round(duration * 100) / 100} 小時的空檔，可以縮短時間或換個時段。`,
        };
      }

      const proposal = result[0];
      segmentProposals.push(proposal);
      extraBusy.set(proposal.date, [
        ...(extraBusy.get(proposal.date) ?? []),
        { start: proposal.start, end: proposal.end },
      ]);
    }

    proposals.push(...segmentProposals);
  }

  if (proposals.length === 0 && options.defaultTitle && sawSignal) {
    return planFromMessage(`${input},${options.defaultTitle}`, options);
  }
  if (proposals.length === 0) {
    return { success: false, reply: `${sawSignal ? "要安排什麼事情呢？" : "我可以幫你排行程或查空檔。"}${EXAMPLE}` };
  }
  return { success: true, proposals, usedDefaultDuration };
}

export function isDeleteRequest(input: string) {
  return /刪除|刪掉|刪了|移除|取消|隱藏/.test(input);
}

// 依句子裡的名稱、日期、時段找出可能要刪除的行程（只找候選，不直接刪除）
export function findEventsToDelete<T extends { title: string; date: string; start: number }>(
  input: string,
  items: T[],
  now = new Date(),
): T[] {
  const dated = extractDate(input.normalize("NFKC"), now);
  let rest = dated.rest;
  const period = rest.match(/凌晨|清晨|早上|上午|中午|下午|傍晚|晚上|晚間/)?.[0];
  if (period) rest = rest.replace(period, " ");
  const keyword = rest
    .replace(/刪除|刪掉|刪了|移除|取消|隱藏|自己|幫我|幫忙|請|麻煩|可以|我想要|我想|我要|我的|個人|小組|行事曆|行程|安排|裡面|裡的|裡|中的|所有|全部|那個|這個|一下|在|把|將|從|的|吧|嗎|[\s,。.!?、]/g, "")
    .trim();
  const window = periodWindow(period);
  if (!keyword && !dated.when.dates && !window) return [];

  const todayKey = getDateKey(now);
  return items
    .filter((item) => {
      // 「小組釣魚」也能用「釣魚」找到；句子裡有多餘的字也不影響
      const name = item.title.replace(/小組/g, "") || item.title;
      return !keyword || input.includes(name) || item.title.includes(keyword);
    })
    .filter((item) => !dated.when.dates || dated.when.dates.includes(item.date))
    .filter((item) => !window || (item.start >= window.start && item.start < window.end))
    // 即將到來的排前面
    .sort((left, right) => Number(left.date < todayKey) - Number(right.date < todayKey)
      || left.date.localeCompare(right.date) || left.start - right.start);
}
