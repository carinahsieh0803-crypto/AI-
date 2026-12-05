export type CalendarView = "week" | "month";

export function getDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function parseDateKey(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function getWeekStart(date: Date) {
  const result = new Date(date);
  result.setHours(12, 0, 0, 0);
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  return result;
}

export function getCalendarDates(anchor: Date, view: CalendarView) {
  if (view === "week") {
    const monday = getWeekStart(anchor);
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + index);
      return date;
    });
  }

  const firstDay = new Date(anchor.getFullYear(), anchor.getMonth(), 1, 12);
  const lastDay = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0, 12);
  const start = getWeekStart(firstDay);
  const end = new Date(lastDay);
  end.setDate(end.getDate() + (6 - ((end.getDay() + 6) % 7)));
  const dayCount = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;

  return Array.from({ length: dayCount }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
}

export function shiftCalendarDate(
  anchor: Date,
  view: CalendarView,
  direction: -1 | 1,
) {
  if (view === "week") {
    const shifted = new Date(anchor);
    shifted.setDate(shifted.getDate() + direction * 7);
    return shifted;
  }

  const targetMonth = new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1, 12);
  const lastDay = new Date(
    targetMonth.getFullYear(),
    targetMonth.getMonth() + 1,
    0,
    12,
  ).getDate();
  targetMonth.setDate(Math.min(anchor.getDate(), lastDay));
  return targetMonth;
}
