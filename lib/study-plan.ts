import { getDateKey, parseDateKey } from "./calendar";
import {
  findAvailableRanges,
  hasTimeConflict,
  isPastSchedule,
  isValidDuration,
  isValidTimeRange,
  type TimeRange,
} from "./schedules";

// chill：爽爽模式（往回推、平均分散）；parent：爸媽模式（各章節盡早排、娛樂最後再說）
export type PlanMode = "chill" | "parent";

export const PLAN_MODE_LABELS: Record<PlanMode, string> = {
  chill: "爽爽模式",
  parent: "爸媽模式",
};

export type StudyGoal = {
  subject: string;
  mode?: PlanMode;
  examDateKey: string;
  topics: string[];
  sessionHours?: number;
  maxHoursPerDay?: number;
  dailyWindow?: TimeRange;
};

export type BusyByDate = Record<string, TimeRange[]>;

export type StudySession = TimeRange & {
  id: string;
  title: string;
  category: "學習";
  dateKey: string;
  locked: boolean;
};

export type StudyPlanFailure =
  | "invalid-subject"
  | "no-topics"
  | "invalid-duration"
  | "invalid-exam-date"
  | "exam-not-in-future"
  | "insufficient-time";

export type StudyPlanResult =
  | { success: true; sessions: StudySession[]; totalHours: number }
  | { success: false; reason: StudyPlanFailure; shortfallHours?: number };

const DEFAULT_SESSION_HOURS = 2;
const DEFAULT_MAX_HOURS_PER_DAY = 4;
const DEFAULT_WINDOW: TimeRange = { start: 8, end: 22 };

function isValidDateKey(dateKey: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateKey)
    && getDateKey(parseDateKey(dateKey)) === dateKey;
}

function addDays(dateKey: string, days: number) {
  const date = parseDateKey(dateKey);
  date.setDate(date.getDate() + days);
  return getDateKey(date);
}

function daysBetween(fromKey: string, toKey: string) {
  return Math.round(
    (parseDateKey(toKey).getTime() - parseDateKey(fromKey).getTime()) / 86_400_000,
  );
}

function currentHour(now: Date) {
  return now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
}

type Slot = TimeRange & { dateKey: string };

type PlacementContext = {
  dateKeys: string[];
  busyByDate: BusyByDate;
  window: TimeRange;
  sessionHours: number;
  maxHoursPerDay: number;
  todayKey: string;
  now: Date;
};

function findSlotOnDay(dateKey: string, placed: Slot[], context: PlacementContext) {
  const placedToday = placed.filter((slot) => slot.dateKey === dateKey);
  const usedHours = placedToday.reduce((sum, slot) => sum + (slot.end - slot.start), 0);
  if (usedHours + context.sessionHours > context.maxHoursPerDay) return undefined;

  const busy: TimeRange[] = [
    ...(context.busyByDate[dateKey] ?? []),
    ...placedToday.map(({ start, end }) => ({ start, end })),
  ];
  if (dateKey === context.todayKey) {
    // 今天只能排在「現在之後」，並進位到下一個半小時。
    busy.push({ start: 0, end: Math.ceil(currentHour(context.now) * 2) / 2 });
  }

  const ranges = findAvailableRanges(busy, context.window, context.sessionHours);
  if (ranges.length === 0) return undefined;
  return {
    dateKey,
    start: ranges[0].start,
    end: ranges[0].start + context.sessionHours,
  };
}

// direction 為 backward：從考試前一天往回放；forward：從今天往後放。
// step 是相鄰兩次複習之間隔幾天（0 代表同一天可再放）。
// seed 是已經放好的時段（只用來避免重疊，不會出現在回傳的 placed）。
function placeSessions(
  count: number,
  context: PlacementContext,
  options: { step: number; direction: "backward" | "forward"; seed?: Slot[] },
) {
  const placed: Slot[] = [...(options.seed ?? [])];
  const seedCount = placed.length;
  const lastIndex = context.dateKeys.length - 1;
  const delta = options.direction === "backward" ? -1 : 1;
  let pointer = options.direction === "backward" ? lastIndex : 0;

  for (let remaining = count; remaining > 0; remaining -= 1) {
    let slot: Slot | undefined;
    let dayIndex = pointer;
    while (dayIndex >= 0 && dayIndex <= lastIndex) {
      slot = findSlotOnDay(context.dateKeys[dayIndex], placed, context);
      if (slot) break;
      dayIndex += delta;
    }
    if (!slot) return { placed: placed.slice(seedCount), unplaced: remaining };
    placed.push(slot);
    pointer = dayIndex + delta * options.step;
  }

  return { placed: placed.slice(seedCount), unplaced: 0 };
}

export function createStudyPlan(
  goal: StudyGoal,
  busyByDate: BusyByDate = {},
  now = new Date(),
): StudyPlanResult {
  const subject = goal.subject.trim();
  const topics = goal.topics.map((topic) => topic.trim()).filter(Boolean);
  if (!subject) return { success: false, reason: "invalid-subject" };
  if (topics.length === 0) return { success: false, reason: "no-topics" };

  const sessionHours = goal.sessionHours ?? DEFAULT_SESSION_HOURS;
  const maxHoursPerDay = goal.maxHoursPerDay ?? DEFAULT_MAX_HOURS_PER_DAY;
  const window = goal.dailyWindow ?? DEFAULT_WINDOW;
  if (
    !isValidTimeRange(window)
    || !isValidDuration(sessionHours, window.end - window.start)
    || !Number.isFinite(maxHoursPerDay)
    || maxHoursPerDay < sessionHours
  ) {
    return { success: false, reason: "invalid-duration" };
  }

  if (!isValidDateKey(goal.examDateKey)) {
    return { success: false, reason: "invalid-exam-date" };
  }
  const todayKey = getDateKey(now);
  if (goal.examDateKey <= todayKey) {
    return { success: false, reason: "exam-not-in-future" };
  }

  // 可複習的日子：今天到考試前一天（考試當天不排）。
  const dayCount = daysBetween(todayKey, goal.examDateKey);
  const dateKeys = Array.from({ length: dayCount }, (_, index) => addDays(todayKey, index));
  const titles = [
    ...topics.map((topic) => `${subject}：${topic}`),
    `${subject}：總複習`,
  ];
  const context: PlacementContext = {
    dateKeys,
    busyByDate,
    window,
    sessionHours,
    maxHoursPerDay,
    todayKey,
    now,
  };

  const mode = goal.mode ?? "chill";
  let result: { placed: Slot[]; unplaced: number };

  if (mode === "parent") {
    // 爸媽模式：總複習固定放在考試前最後一個排得下的日子，各章節從今天起盡早、每天一個。
    const placeParent = (step: number) => {
      const review = placeSessions(1, context, { step: 0, direction: "backward" });
      if (review.unplaced > 0) return { placed: [], unplaced: titles.length };
      const chapters = placeSessions(topics.length, context, {
        step,
        direction: "forward",
        seed: review.placed,
      });
      return {
        placed: [...review.placed, ...chapters.placed],
        unplaced: chapters.unplaced,
      };
    };
    result = placeParent(1);
    if (result.unplaced > 0) result = placeParent(0);
  } else {
    // 爽爽模式：先盡量平均分散；排不下時，再允許同一天排多次。
    const spreadStep = Math.max(1, Math.floor(dayCount / titles.length));
    result = placeSessions(titles.length, context, { step: spreadStep, direction: "backward" });
    if (result.unplaced > 0) {
      result = placeSessions(titles.length, context, { step: 0, direction: "backward" });
    }
  }
  if (result.unplaced > 0) {
    return {
      success: false,
      reason: "insufficient-time",
      shortfallHours: result.unplaced * sessionHours,
    };
  }

  const slots = [...result.placed].sort(
    (left, right) => left.dateKey.localeCompare(right.dateKey) || left.start - right.start,
  );
  const sessions: StudySession[] = slots.map((slot, index) => ({
    id: `${goal.examDateKey}-${index + 1}`, // 示範用；寫入資料庫時改用資料庫產生的 id
    title: titles[index],
    category: "學習",
    dateKey: slot.dateKey,
    start: slot.start,
    end: slot.end,
    locked: true,
  }));

  return { success: true, sessions, totalHours: sessions.length * sessionHours };
}

export function getStudyPlanFailureMessage(
  reason: StudyPlanFailure,
  shortfallHours?: number,
) {
  switch (reason) {
    case "invalid-subject":
      return "請輸入科目名稱";
    case "no-topics":
      return "請至少輸入一個複習章節或主題";
    case "invalid-duration":
      return "每次複習時長或每日上限無效";
    case "invalid-exam-date":
      return "考試日期格式無效";
    case "exam-not-in-future":
      return "考試日期必須晚於今天";
    case "insufficient-time":
      return `考試前的空檔不足，還缺 ${shortfallHours ?? 0} 小時`;
  }
}

export type StudySessionChange = TimeRange & { dateKey: string };

// 已確認（locked）的複習行程：AI 只能提案，必須使用者明確同意才能變更；
// 而且無論是否同意，都不能移到考試當天或之後（考試日期固定）。
export function applyStudySessionChange(
  sessions: StudySession[],
  sessionId: string,
  change: StudySessionChange,
  options: {
    examDateKey: string;
    userConfirmed: boolean;
    busyByDate?: BusyByDate;
  },
) {
  const target = sessions.find((session) => session.id === sessionId);
  if (!target) throw new Error("NOT_FOUND");
  if (!isValidTimeRange(change)) throw new Error("VALIDATION_ERROR");
  if (change.dateKey >= options.examDateKey) throw new Error("EXAM_DATE_FIXED");
  if (target.locked && !options.userConfirmed) throw new Error("NEEDS_CONFIRMATION");

  const sameDayRanges: TimeRange[] = [
    ...sessions
      .filter((session) => session.id !== sessionId && session.dateKey === change.dateKey),
    ...(options.busyByDate?.[change.dateKey] ?? []),
  ];
  if (hasTimeConflict(change, sameDayRanges)) throw new Error("CONFLICT");

  return sessions.map((session) =>
    session.id === sessionId
      ? { ...session, dateKey: change.dateKey, start: change.start, end: change.end }
      : session);
}

export function analyzeStudyProgress(
  sessions: StudySession[],
  completedIds: string[],
  now = new Date(),
) {
  const completed = new Set(completedIds);
  const hoursOf = (session: StudySession) => session.end - session.start;
  const totalHours = sessions.reduce((sum, session) => sum + hoursOf(session), 0);
  const completedHours = sessions
    .filter((session) => completed.has(session.id))
    .reduce((sum, session) => sum + hoursOf(session), 0);
  const overdueSessions = sessions.filter(
    (session) => !completed.has(session.id) && isPastSchedule(session.dateKey, session.end, now),
  );

  return {
    totalHours,
    completedHours,
    remainingHours: totalHours - completedHours,
    overdueSessions,
    onTrack: overdueSessions.length === 0,
  };
}

export type EntertainmentCheck =
  | { allowed: true }
  | { allowed: false; reason: "study-first"; blockingTitles: string[] };

// 爸媽模式：還有沒念完的複習排在這個娛樂時段之後（或同時進行）時，不提議娛樂。
// 爽爽模式：不限制。
export function canScheduleEntertainment(
  mode: PlanMode,
  sessions: StudySession[],
  completedIds: string[],
  candidate: StudySessionChange,
): EntertainmentCheck {
  if (mode !== "parent") return { allowed: true };

  const completed = new Set(completedIds);
  const blocking = sessions.filter(
    (session) =>
      !completed.has(session.id)
      && (session.dateKey > candidate.dateKey
        || (session.dateKey === candidate.dateKey && session.end > candidate.start)),
  );
  if (blocking.length === 0) return { allowed: true };
  return {
    allowed: false,
    reason: "study-first",
    blockingTitles: blocking.map((session) => session.title),
  };
}

export function getEntertainmentBlockedMessage(blockingTitles: string[]) {
  return `先把「${blockingTitles[0]}」念完再玩！`;
}