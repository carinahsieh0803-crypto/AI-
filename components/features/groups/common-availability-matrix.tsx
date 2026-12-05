"use client";

import { useMemo } from "react";
import {
  findCommonAvailableRanges,
  type TimeRange,
} from "@/lib/schedules";

type CommonAvailabilityMatrixProps = {
  days: string[];
  busyRangesByDay: TimeRange[][][];
  onClose: () => void;
};

const START_HOUR = 6;
const END_HOUR = 24;

function formatHour(hour: number) {
  return `${String(hour).padStart(2, "0")}:00`;
}

export function CommonAvailabilityMatrix({
  days,
  busyRangesByDay,
  onClose,
}: CommonAvailabilityMatrixProps) {
  const rangesByDay = useMemo(
    () => days.map((_, index) => findCommonAvailableRanges(
      busyRangesByDay[index] ?? [],
      { start: START_HOUR, end: END_HOUR },
      1,
    )),
    [busyRangesByDay, days],
  );
  const hasAvailableHour = rangesByDay.some((ranges) => ranges.length > 0);

  return (
    <div className="matrix-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        aria-labelledby="availability-title"
        aria-modal="true"
        className="availability-matrix"
        role="dialog"
      >
        <header className="matrix-header">
          <div>
            <p className="matrix-eyebrow">小組時間總覽</p>
            <h2 id="availability-title">共同空檔矩陣</h2>
            <p className="matrix-description">紫色區塊代表目前沒有成員行程的完整時段。</p>
          </div>
          <button
            aria-label="關閉共同空檔矩陣"
            className="icon-button"
            onClick={onClose}
            type="button"
          >
            關閉
          </button>
        </header>

        {hasAvailableHour ? (
          <div aria-label="共同空檔時段" className="matrix-scroll" style={{ maxHeight: "60vh" }}>
            <div className="availability-grid" role="grid">
              <div className="availability-row availability-heading" role="row">
                <span aria-label="時間" role="columnheader">時間</span>
                {days.map((day) => (
                  <span key={day} role="columnheader">{day}</span>
                ))}
              </div>
              {Array.from(
                { length: END_HOUR - START_HOUR },
                (_, index) => START_HOUR + index,
              ).map((hour) => (
                <div className="availability-row" key={hour} role="row">
                  <span className="matrix-time" role="rowheader">{formatHour(hour)}</span>
                  {days.map((day, dayIndex) => {
                    const available = rangesByDay[dayIndex].some(
                      (range) => range.start <= hour && range.end >= hour + 1,
                    );
                    return (
                      <span
                        aria-label={`${day} ${formatHour(hour)}${available ? "，全員皆有空" : "，有行程或忙碌"}`}
                        className={`availability-cell ${available ? "available" : ""}`}
                        data-available={available}
                        key={`${day}-${hour}`}
                        role="gridcell"
                      >
                        {available ? "可約" : ""}
                      </span>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="matrix-empty" role="status">目前沒有共同空檔</p>
        )}
      </section>
    </div>
  );
}
