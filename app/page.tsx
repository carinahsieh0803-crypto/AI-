"use client";

import { type FormEvent, type ReactNode, useMemo, useState, useSyncExternalStore } from "react";
import { hasTimeConflict, isValidTimeRange } from "@/lib/schedules";
import { MAX_GROUP_NAME_LENGTH, validateGroupName } from "@/lib/groups";
import { LogoutButton } from "@/components/common/logout-button";
import { CommonAvailabilityMatrix } from "@/components/features/groups/common-availability-matrix";
import {
  getCalendarDates,
  getDateKey,
  parseDateKey,
  shiftCalendarDate,
  type CalendarView,
} from "@/lib/calendar";

type Category = {
  id: string;
  name: string;
  color: string;
  softColor: string;
};

type ScheduleItem = {
  id: string;
  title: string;
  category: string;
  date: string;
  start: number;
  end: number;
  group?: boolean;
  groupId?: string;
  ownerId?: string;
  masked?: boolean;
};

type GroupMember = {
  id: string;
  name: string;
};

type GroupInfo = {
  id: string;
  name: string;
  members: GroupMember[];
};

type Proposal = Omit<ScheduleItem, "id">;
type ModalName = "event" | "category" | "group" | null;

const initialGroups: GroupInfo[] = [
  {
    id: "weekend",
    name: "週末探險隊",
    members: [
      { id: "self", name: "林予晴" },
      { id: "member-1", name: "陳柏宇" },
      { id: "member-2", name: "張雅婷" },
    ],
  },
  {
    id: "design",
    name: "產品設計小組",
    members: [
      { id: "self", name: "林予晴" },
      { id: "member-3", name: "周子涵" },
    ],
  },
];

const initialCategories: Category[] = [
  { id: "study", name: "學習", color: "#5577ec", softColor: "#edf0ff" },
  { id: "work", name: "工作", color: "#cf8a2e", softColor: "#fff3df" },
  { id: "fun", name: "娛樂", color: "#48a77a", softColor: "#e5f5ec" },
];

type SeedScheduleItem = Omit<ScheduleItem, "date"> & { weekday: number };

const initialItems: SeedScheduleItem[] = [
  { id: "s1", title: "晨間閱讀", category: "學習", weekday: 0, start: 9, end: 10 },
  { id: "s2", title: "產品週會", category: "工作", weekday: 0, start: 11, end: 12.5 },
  { id: "s3", title: "整理本週待辦", category: "工作", weekday: 1, start: 10, end: 11 },
  { id: "s4", title: "線上課程：設計思考", category: "學習", weekday: 1, start: 13, end: 14.5 },
  { id: "s5", title: "專案進度討論", category: "工作", weekday: 2, start: 9, end: 10 },
  { id: "s6", title: "午餐與散步", category: "娛樂", weekday: 2, start: 12, end: 13 },
  { id: "s7", title: "閱讀時間", category: "學習", weekday: 3, start: 14, end: 15 },
  { id: "s8", title: "瑜伽課", category: "運動", weekday: 4, start: 17, end: 18 },
  { id: "g1", title: "設計小組例會", category: "小組行程", weekday: 1, start: 16, end: 17, group: true, groupId: "design" },
  { id: "g2", title: "週末咖啡聚會", category: "小組行程", weekday: 4, start: 15, end: 16, group: true, groupId: "weekend" },
  { id: "b1", title: "忙碌中", category: "忙碌中", weekday: 0, start: 14, end: 16, masked: true, groupId: "weekend", ownerId: "member-1" },
  { id: "b2", title: "忙碌中", category: "忙碌中", weekday: 2, start: 15, end: 16.5, masked: true, groupId: "design", ownerId: "member-3" },
  { id: "b3", title: "忙碌中", category: "忙碌中", weekday: 3, start: 10, end: 12, masked: true, groupId: "weekend", ownerId: "member-2" },
];

const weekdays = ["週一", "週二", "週三", "週四", "週五", "週六", "週日"];
const hours = Array.from({ length: 13 }, (_, index) => index + 8);
const palette = ["#5577ec", "#cf8a2e", "#48a77a", "#b16bd4", "#e36c83", "#4c9caa"];

function Icon({
  name,
  size = 18,
}: {
  name: "calendar" | "users" | "settings" | "plus" | "chevron" | "sparkles" | "check" | "close" | "clock" | "search" | "bell" | "arrow" | "dots" | "filter" | "copy" | "sun" | "menu";
  size?: number;
}) {
  const paths: Record<typeof name, ReactNode> = {
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    sparkles: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" /><path d="m5 15 .7 1.3L7 17l-1.3.7L5 19l-.7-1.3L3 17l1.3-.7L5 15Z" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    dots: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
    filter: <><path d="M4 6h16M7 12h10M10 18h4" /></>,
    copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
  };
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

function dateLabel(date: Date) {
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

function weekdayLabel(date: Date) {
  return weekdays[(date.getDay() + 6) % 7];
}

function createInitialItems(anchor: Date): ScheduleItem[] {
  const weekDates = getCalendarDates(anchor, "week");
  return initialItems.map(({ weekday, ...item }) => ({
    ...item,
    date: getDateKey(weekDates[weekday]),
  }));
}

function getTodayKey() {
  return getDateKey(new Date());
}

function subscribeToClock(onChange: () => void) {
  const interval = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(interval);
}

function itemColor(item: ScheduleItem, categories: Category[]) {
  if (item.masked) return { color: "#8a8e98", softColor: "#f0f1f3" };
  if (item.group) return { color: "#a476c6", softColor: "#f4ebfa" };
  return categories.find((category) => category.name === item.category) ?? {
    color: "#5577ec",
    softColor: "#edf0ff",
  };
}

export default function Home() {
  const [mode, setMode] = useState<"personal" | "group">("personal");
  const [groups, setGroups] = useState(initialGroups);
  const [activeGroupId, setActiveGroupId] = useState("weekend");
  const [calendarView, setCalendarView] = useState<CalendarView>("week");
  const [calendarAnchorKey, setCalendarAnchorKey] = useState<string | null>(null);
  const [categories, setCategories] = useState(initialCategories);
  const [visibleCategories, setVisibleCategories] = useState<string[]>(initialCategories.map((item) => item.name).concat("運動"));
  const [userItems, setUserItems] = useState<ScheduleItem[]>([]);
  const [modal, setModal] = useState<ModalName>(null);
  const [assistantOpen, setAssistantOpen] = useState(true);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<string[]>([]);
  const [proposal, setProposal] = useState<Proposal[] | null>(null);
  const [toast, setToast] = useState("");
  const [eventTitle, setEventTitle] = useState("");
  const [eventCategory, setEventCategory] = useState("學習");
  const [eventDay, setEventDay] = useState("");
  const [eventStart, setEventStart] = useState("09:00");
  const [eventEnd, setEventEnd] = useState("10:00");
  const [categoryName, setCategoryName] = useState("");
  const [categoryColor, setCategoryColor] = useState(palette[3]);
  const [groupName, setGroupName] = useState("");
  const [commonAvailabilityOpen, setCommonAvailabilityOpen] = useState(false);

  const todayKey = useSyncExternalStore(subscribeToClock, getTodayKey, () => "2026-11-16");

  const calendarItems = useMemo(
    () => [...createInitialItems(parseDateKey(todayKey)), ...userItems],
    [todayKey, userItems],
  );
  const anchorDate = useMemo(
    () => parseDateKey(calendarAnchorKey ?? todayKey),
    [calendarAnchorKey, todayKey],
  );
  const dates = useMemo(
    () => getCalendarDates(anchorDate, calendarView),
    [anchorDate, calendarView],
  );
  const weekDates = useMemo(
    () => getCalendarDates(anchorDate, "week"),
    [anchorDate],
  );
  const activeGroup = groups.find((group) => group.id === activeGroupId);
  const activeGroupName = activeGroup?.name ?? "小組模式";
  const groupBusyRangesByDay = useMemo(() => weekDates.map((date) =>
    (activeGroup?.members ?? []).map((member) => calendarItems
      .filter((item) => item.groupId === activeGroup?.id
        && item.date === getDateKey(date)
        && (item.group || (item.masked && item.ownerId === member.id)))
      .map(({ start, end }) => ({ start, end })),
    ),
  ), [activeGroup, calendarItems, weekDates]);
  const visibleItems = calendarItems.filter((item) => {
    if (mode === "group") {
      return item.groupId === activeGroup?.id && (item.group || item.masked);
    }
    if (item.masked) return false;
    if (item.group) return groups.some((group) => group.id === item.groupId);
    return visibleCategories.includes(item.category);
  });

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }

  function toggleCategory(name: string) {
    setVisibleCategories((current) => current.includes(name)
      ? current.filter((category) => category !== name)
      : [...current, name]);
  }

  function openEventModal() {
    setEventDay(getDateKey(anchorDate));
    setModal("event");
  }

  function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = eventTitle.trim();
    const [startHour, startMinute] = eventStart.split(":").map(Number);
    const [endHour, endMinute] = eventEnd.split(":").map(Number);
    const start = startHour + startMinute / 60;
    const end = endHour + endMinute / 60;
    if (!title) {
      showToast("請輸入標題");
      return;
    }
    if (!isValidTimeRange({ start, end })) {
      showToast("結束時間必須晚於開始時間");
      return;
    }
    const selectedDate = eventDay || getDateKey(anchorDate);
    const conflictingItems = calendarItems
      .filter((item) => item.date === selectedDate
        && (mode === "group"
          ? item.group && item.groupId === activeGroup?.id
          : !item.group && !item.masked))
      .map(({ start: itemStart, end: itemEnd }) => ({ start: itemStart, end: itemEnd }));
    const conflict = hasTimeConflict({ start, end }, conflictingItems);
    if (conflict) {
      showToast("這個時段已有行程，請調整時間");
      return;
    }
    setUserItems((current) => [...current, {
      id: `event-${Date.now()}`,
      title,
      category: mode === "group" ? "小組行程" : eventCategory,
      date: selectedDate,
      start,
      end,
      group: mode === "group",
      groupId: mode === "group" ? activeGroup?.id : undefined,
    }]);
    setEventTitle("");
    setModal(null);
    showToast(mode === "group"
      ? "展示模式：小組行程尚未同步到成員行事曆"
      : "行程已新增");
  }

  function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = categoryName.trim();
    if (!name) {
      showToast("請輸入類別名稱");
      return;
    }
    if (categories.some((category) => category.name === name) || ["運動"].includes(name)) {
      showToast("類別名稱已存在");
      return;
    }
    const newCategory = { id: `custom-${Date.now()}`, name, color: categoryColor, softColor: `${categoryColor}1c` };
    setCategories((current) => [...current, newCategory]);
    setVisibleCategories((current) => [...current, name]);
    setEventCategory(name);
    setCategoryName("");
    setModal(null);
    showToast("新類別已加入");
  }

  function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateGroupName(groupName);
    if (!validation.valid) {
      showToast(validation.message);
      return;
    }
    const group: GroupInfo = {
      id: crypto.randomUUID(),
      name: validation.name,
      members: [{ id: "self", name: "林予晴" }],
    };
    setGroups((current) => [...current, group]);
    setActiveGroupId(group.id);
    setGroupName("");
    setModal(null);
    setMode("group");
    showToast("展示模式：小組尚未儲存至伺服器");
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setMessages((current) => [...current, text]);
    setDraft("");
    if (/你好|嗨|早安|晚安/.test(text) || text.length < 9) {
      setMessages((current) => [...current, "請告訴我想安排的任務、日期與大約時長，我才能幫你整理成排程提案。"]);
      setProposal(null);
      return;
    }
    const proposals: Proposal[] = mode === "group"
      ? [{ title: "小組專題討論", category: "小組行程", date: getDateKey(weekDates[3]), start: 19, end: 21, group: true, groupId: activeGroup?.id }]
      : [
        { title: "複習微積分", category: "學習", date: getDateKey(weekDates[2]), start: 15, end: 17 },
        { title: "放鬆打電動", category: "娛樂", date: getDateKey(weekDates[2]), start: 20, end: 21 },
      ];
    setProposal(proposals);
    setMessages((current) => [...current, "我整理了一份排程提案，確認前不會新增到行事曆。"]);
  }

  function confirmProposal() {
    if (!proposal) return;
    const hasConflict = proposal.some((suggestion) => hasTimeConflict(
      { start: suggestion.start, end: suggestion.end },
      calendarItems.filter((item) => item.date === suggestion.date
        && (suggestion.group
          ? item.group && item.groupId === suggestion.groupId
          : !item.group && !item.masked))
        .map(({ start, end }) => ({ start, end })),
    ));
    if (hasConflict) {
      showToast("提案時段已有新行程，請重新調整");
      setProposal(null);
      return;
    }
    setUserItems((current) => [...current, ...proposal.map((item) => ({ ...item, id: `proposal-${Date.now()}-${item.date}-${item.start}` }))]);
    setProposal(null);
    showToast("排程提案已確認並加入行事曆");
  }

  function copyInvite() {
    showToast("邀請連結功能待小組 API 串接，尚未建立可用連結");
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="日日首頁">
          <span className="brand-mark"><Icon name="sun" size={20} /></span>
          <span>日日<span className="brand-period">.</span></span>
        </a>
        <div className="workspace-label">工作空間</div>
        <nav className="main-nav" aria-label="主要導覽">
          <button className={`nav-item ${mode === "personal" ? "selected" : ""}`} onClick={() => setMode("personal")}>
            <Icon name="calendar" /><span>個人行事曆</span>
          </button>
          <button className={`nav-item ${mode === "group" ? "selected" : ""}`} onClick={() => setMode("group")}>
            <Icon name="users" /><span>小組模式</span><span className="nav-count">{groups.length}</span>
          </button>
        </nav>

        {mode === "personal" ? (
          <section className="side-section">
            <div className="section-heading">
              <span>我的類別</span>
              <button className="icon-button subtle" onClick={() => setModal("category")} aria-label="新增類別"><Icon name="plus" size={16} /></button>
            </div>
            <div className="category-list">
              {categories.concat(visibleCategories.includes("運動") ? [{ id: "exercise", name: "運動", color: "#d16d85", softColor: "#fcecf0" }] : []).map((category) => (
                <label className="category-option" key={category.id}>
                  <input type="checkbox" checked={visibleCategories.includes(category.name)} onChange={() => toggleCategory(category.name)} />
                  <span className="category-dot" style={{ backgroundColor: category.color }} />
                  <span>{category.name}</span>
                  <span className="category-total">{calendarItems.filter((item) => item.category === category.name).length}</span>
                </label>
              ))}
            </div>
            <button className="add-category" onClick={() => setModal("category")}><Icon name="plus" size={15} />新增類別</button>
          </section>
        ) : (
          <section className="side-section">
            <div className="section-heading"><span>我的小組</span><button className="icon-button subtle" onClick={() => setModal("group")} aria-label="建立小組"><Icon name="plus" size={16} /></button></div>
            <div className="group-list">
              {groups.length === 0 && <p className="group-empty-hint">尚未加入任何小組</p>}
              {groups.map((group, index) => (
                <button key={group.id} className={`group-option ${activeGroupId === group.id ? "active" : ""}`} onClick={() => setActiveGroupId(group.id)}>
                  <span className={`group-avatar avatar-${index % 3}`}>{group.name.slice(0, 1)}</span><span>{group.name}</span>
                  {activeGroupId === group.id && <span className="group-current-dot" />}
                </button>
              ))}
              <button className="add-category" onClick={() => setModal("group")}><Icon name="plus" size={15} />建立小組</button>
            </div>
          </section>
        )}

        <div className="sidebar-spacer" />
        <div className="sidebar-tip">
          <span className="tip-icon"><Icon name="sparkles" size={17} /></span>
          <p>讓每一天，都有剛好的安排。</p>
        </div>
        <button className="profile-button">
          <span className="profile-avatar">林</span>
          <span className="profile-copy"><strong>林予晴</strong><small>個人規劃者</small></span>
          <Icon name="dots" size={18} />
        </button>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="breadcrumb"><span>工作空間</span><Icon name="chevron" size={14} /><strong>{mode === "group" ? activeGroupName : "個人行事曆"}</strong></div>
          <div className="topbar-actions">
            <span className="demo-badge"><span />展示模式</span>
            <button className="icon-button top-icon" aria-label="搜尋"><Icon name="search" /></button>
            <button className="icon-button top-icon notification-button" aria-label="通知"><Icon name="bell" /><i /></button>
            <span className="top-divider" />
            <button className="profile-avatar top-avatar" aria-label="個人設定">林</button>
            <LogoutButton />
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">{mode === "group" ? "一起安排，剛剛好的相聚" : "把時間留給重要的事"}</div>
              <h1>{mode === "group" ? activeGroupName : "我的行事曆"}<span className="heading-period">.</span></h1>
              <p>{mode === "group" ? "目前顯示展示資料；連接小組服務後才會同步成員行程。" : "早安，予晴。準備好迎接充實的一週了嗎？"}</p>
            </div>
            <div className="heading-buttons">
              {mode === "group" && activeGroup && <button className="button secondary" onClick={copyInvite}><Icon name="copy" size={16} />邀請成員</button>}
              {(mode === "personal" || activeGroup) && <button className="button primary" onClick={openEventModal}><Icon name="plus" size={17} />新增行程</button>}
            </div>
          </div>

          <div className="calendar-toolbar">
            <div className="view-switch" aria-label="行事曆檢視">
              <button
                aria-pressed={calendarView === "week"}
                className={calendarView === "week" ? "view-current" : ""}
                onClick={() => setCalendarView("week")}
                type="button"
              >
                週
              </button>
              <button
                aria-pressed={calendarView === "month"}
                className={calendarView === "month" ? "view-current" : ""}
                onClick={() => setCalendarView("month")}
                type="button"
              >
                月
              </button>
            </div>
            <button
              className="today-button"
              onClick={() => setCalendarAnchorKey(null)}
              type="button"
            >
              今天
            </button>
            <div className="calendar-navigation">
              <button
                aria-label={calendarView === "week" ? "上一週" : "上個月"}
                className="icon-button"
                onClick={() => setCalendarAnchorKey(getDateKey(shiftCalendarDate(anchorDate, calendarView, -1)))}
                type="button"
              >
                <svg className="flip-icon"><Icon name="chevron" size={17} /></svg>
              </button>
              <span aria-live="polite" className="week-range">
                {calendarView === "week"
                  ? `${dateLabel(dates[0])} — ${dateLabel(dates[6])}`
                  : `${anchorDate.getFullYear()}年${anchorDate.getMonth() + 1}月`}
              </span>
              <button
                aria-label={calendarView === "week" ? "下一週" : "下個月"}
                className="icon-button"
                onClick={() => setCalendarAnchorKey(getDateKey(shiftCalendarDate(anchorDate, calendarView, 1)))}
                type="button"
              >
                <Icon name="chevron" size={17} />
              </button>
            </div>
            <div className="toolbar-spacer" />
            {mode === "group" && activeGroup && <button className="button quiet-button" onClick={() => setCommonAvailabilityOpen(true)}><Icon name="filter" size={16} />檢視共同空檔</button>}
            <button className="icon-button toolbar-filter" aria-label="顯示篩選器" onClick={() => showToast("可使用左側類別篩選行程")}><Icon name="filter" size={17} /></button>
          </div>

          {mode === "group" && activeGroup && (
            <div className="privacy-banner"><span className="privacy-lock">✓</span><span><strong>隱私保護已開啟</strong>　成員的私人行程只會顯示為「忙碌中」</span><button onClick={() => showToast("小組成員的私人行程不會分享標題與類別")}>了解更多</button></div>
          )}

          {mode === "group" && !activeGroup ? (
            <section className="group-empty-state">
              <span className="group-empty-icon"><Icon name="users" size={24} /></span>
              <h2>還沒有加入小組</h2>
              <p>建立小組後，就能和朋友共享行程並尋找共同空檔。</p>
              <button className="button primary" onClick={() => setModal("group")}><Icon name="plus" size={16} />建立小組</button>
            </section>
          ) : (
          <>
          {mode === "group" && activeGroup && (
            <section aria-label="小組成員" className="group-members">
              <strong>小組成員 <span>{activeGroup.members.length}</span></strong>
              <div className="member-list">
                {activeGroup.members.map((member, index) => (
                  <span className="member-chip" key={`${activeGroup.id}-${member.id}`}>
                    <span className={`member-avatar avatar-${index % 3}`}>{member.name.slice(0, 1)}</span>
                    {member.name}
                  </span>
                ))}
              </div>
            </section>
          )}
          <div className="calendar-card">
            <div className="calendar-scroll">
              {calendarView === "week" ? (
              <div aria-label="週行事曆" className="calendar-grid" role="grid">
                <div className="calendar-corner"><span>GMT+8</span></div>
                {dates.map((date) => (
                  <div className={`day-heading ${getDateKey(date) === todayKey ? "is-today" : ""}`} key={getDateKey(date)}>
                    <span>{weekdayLabel(date)}</span><strong>{String(date.getDate()).padStart(2, "0")}</strong>
                    {getDateKey(date) === todayKey && <i />}
                  </div>
                ))}
                <div className="time-column">
                  {hours.map((hour) => <div className="hour-label" key={hour}>{String(hour).padStart(2, "0")}:00</div>)}
                </div>
                {dates.map((date) => (
                  <div className="day-column" key={getDateKey(date)}>
                    {hours.map((hour) => <div className="hour-cell" key={hour} />)}
                    {visibleItems.filter((item) => item.date === getDateKey(date)).map((item) => {
                      const color = itemColor(item, categories);
                      return (
                        <button
                          key={item.id}
                          className={`event-card ${item.masked ? "masked-card" : ""} ${item.group ? "group-card" : ""}`}
                          style={{
                            top: `${(item.start - 8) * 66 + 2}px`,
                            height: `${Math.max((item.end - item.start) * 66 - 4, 36)}px`,
                            backgroundColor: color.softColor,
                            borderLeftColor: color.color,
                            color: item.masked ? "#747984" : "#33394a",
                          }}
                          onClick={() => item.masked ? showToast("為保護隱私，不會顯示這段行程的詳細資訊") : showToast(`${item.title}・${String(Math.floor(item.start)).padStart(2, "0")}:${item.start % 1 ? "30" : "00"}`)}
                        >
                          <span className="event-title">{item.title}</span>
                          <span className="event-time">{String(Math.floor(item.start)).padStart(2, "0")}:{item.start % 1 ? "30" : "00"} – {String(Math.floor(item.end)).padStart(2, "0")}:{item.end % 1 ? "30" : "00"}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
              ) : (
                <div className="month-grid" role="grid" aria-label="月行事曆">
                  {weekdays.map((day) => (
                    <div className="month-weekday" key={day} role="columnheader">{day}</div>
                  ))}
                  {dates.map((date) => {
                    const dateItems = visibleItems.filter((item) => item.date === getDateKey(date));
                    const isOutsideMonth = date.getMonth() !== anchorDate.getMonth();
                    return (
                      <div
                        aria-label={`${weekdayLabel(date)} ${dateLabel(date)}`}
                        className={`month-day ${isOutsideMonth ? "outside-month" : ""} ${getDateKey(date) === todayKey ? "is-today" : ""}`}
                        key={getDateKey(date)}
                        role="gridcell"
                      >
                        <span className="month-day-number">{date.getDate()}</span>
                        <div className="month-day-events">
                          {dateItems.slice(0, 3).map((item) => (
                            <span
                              className={`month-event ${item.masked ? "masked" : ""} ${item.group ? "group" : ""}`}
                              key={item.id}
                              title={`${item.title}・${dateLabel(date)} ${String(Math.floor(item.start)).padStart(2, "0")}:${item.start % 1 ? "30" : "00"}`}
                            >
                              {item.title}
                            </span>
                          ))}
                          {dateItems.length > 3 && (
                            <span className="month-more">另有 {dateItems.length - 3} 個行程</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="calendar-footnote"><span><i className="footnote-dot" />共 {visibleItems.length} 個行程</span><span>所有時間皆為台北時間</span></div>
          </div>

          <div className="below-calendar">
            <div className="upcoming-title"><span className="upcoming-icon"><Icon name="clock" size={16} /></span><strong>接下來</strong><span>本週值得期待的時刻</span></div>
            <div className="upcoming-items">
              {visibleItems.slice(0, 3).map((item) => (
                <div className="upcoming-item" key={`next-${item.id}`}><span className="upcoming-dot" style={{ backgroundColor: itemColor(item, categories).color }} /><span className="upcoming-name">{item.title}</span><span className="upcoming-date">{dateLabel(parseDateKey(item.date))}・{String(Math.floor(item.start)).padStart(2, "0")}:{item.start % 1 ? "30" : "00"}</span></div>
              ))}
            </div>
          </div>
          </>
          )}
        </div>
      </section>

      {assistantOpen ? (
        <aside className="assistant-panel">
          <div className="assistant-head">
            <div className="assistant-title"><span className="assistant-mark"><Icon name="sparkles" size={19} /></span><div><strong>AI 管家</strong><small>你的時間規劃夥伴</small></div></div>
            <button className="icon-button subtle" onClick={() => setAssistantOpen(false)} aria-label="關閉 AI 管家"><Icon name="close" size={18} /></button>
          </div>
          <div className="assistant-content">
            <div className="assistant-welcome">
              <div className="welcome-sparkle"><Icon name="sparkles" size={21} /></div>
              <h2>嗨，予晴！<br />今天想安排些什麼？</h2>
              <p>告訴我你的計畫，我會整理成清楚的排程提案，等你確認後才加入行事曆。</p>
            </div>
            {messages.map((message, index) => <div className={index % 2 === 0 ? "chat-user" : "chat-assistant"} key={`${index}-${message}`}>{message}</div>)}
            {proposal && (
              <div className="proposal-card">
                <div className="proposal-heading"><span><Icon name="sparkles" size={16} />排程提案</span><button onClick={() => setProposal(null)} aria-label="取消提案"><Icon name="close" size={15} /></button></div>
                <p className="proposal-note">確認前不會新增行程</p>
                {proposal.map((item, index) => (
                  <div className="proposal-row" key={`${item.title}-${index}`}>
                    <span className="proposal-color" style={{ backgroundColor: itemColor({ ...item, id: "proposal" }, categories).color }} />
                    <div><strong>{item.title}</strong><small>{dateLabel(parseDateKey(item.date))}・{String(item.start).padStart(2, "0")}:00 – {String(item.end).padStart(2, "0")}:00</small></div>
                    <span className="proposal-category">{item.category}</span>
                  </div>
                ))}
                <div className="proposal-actions"><button className="proposal-cancel" onClick={() => setProposal(null)}>取消</button><button className="proposal-confirm" onClick={confirmProposal}><Icon name="check" size={15} />確認排程</button></div>
              </div>
            )}
            <div className="suggestions">
              <span>試試這樣問</span>
              <button onClick={() => setDraft("幫我這週三下午排 2 小時複習微積分，晚上排 1 小時打電動")}>安排本週學習與休息 <Icon name="arrow" size={14} /></button>
              <button onClick={() => setDraft("幫我找一個週三下午的時間，安排兩小時讀書")}>幫我找一段讀書時間 <Icon name="arrow" size={14} /></button>
            </div>
          </div>
          <form className="assistant-input-area" onSubmit={sendMessage}>
            <label className="sr-only" htmlFor="assistant-prompt">輸入排程需求</label>
            <textarea id="assistant-prompt" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="輸入你想安排的事情…" rows={2} onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }} />
            <div className="input-bottom"><span>Shift + Enter 換行</span><button type="submit" disabled={!draft.trim()} aria-label="送出訊息"><Icon name="arrow" size={17} /></button></div>
          </form>
          <div className="assistant-disclaimer">AI 提案僅供參考，確認後才會加入行事曆</div>
        </aside>
      ) : (
        <button className="assistant-fab" onClick={() => setAssistantOpen(true)}><Icon name="sparkles" size={18} />AI 管家</button>
      )}

      {modal && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null); }}>
          <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <div className="modal-header">
              <div><div className="modal-eyebrow">{modal === "event" ? "留一段時間給自己" : modal === "category" ? "整理你的生活節奏" : "把朋友聚在一起"}</div><h2 id="modal-title">{modal === "event" ? "新增行程" : modal === "category" ? "新增類別" : "建立小組"}</h2></div>
              <button className="icon-button subtle" onClick={() => setModal(null)} aria-label="關閉"><Icon name="close" /></button>
            </div>
            {modal === "event" && (
              <form className="modal-form" onSubmit={saveEvent}>
                <label>行程標題<input autoFocus value={eventTitle} onChange={(event) => setEventTitle(event.target.value)} placeholder="例如：準備設計提案" /></label>
                {mode === "personal" && <label>類別<select value={eventCategory} onChange={(event) => setEventCategory(event.target.value)}>{categories.map((category) => <option key={category.id} value={category.name}>{category.name}</option>)}<option value="運動">運動</option></select></label>}
                <label>日期<select value={eventDay} onChange={(event) => setEventDay(event.target.value)}>{dates.map((date) => <option value={getDateKey(date)} key={getDateKey(date)}>{weekdayLabel(date)}・{dateLabel(date)}</option>)}</select></label>
                <div className="form-time-row"><label>開始時間<input type="time" value={eventStart} onChange={(event) => setEventStart(event.target.value)} /></label><label>結束時間<input type="time" value={eventEnd} onChange={(event) => setEventEnd(event.target.value)} /></label></div>
                <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setModal(null)}>取消</button><button type="submit" className="button primary">儲存行程</button></div>
              </form>
            )}
            {modal === "category" && (
              <form className="modal-form" onSubmit={saveCategory}>
                <label>類別名稱<input autoFocus value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="例如：運動、社團" /></label>
                <div className="color-picker-label">選擇代表色彩</div>
                <div className="color-picker">{palette.map((color) => <button type="button" aria-label={`選擇色彩 ${color}`} aria-pressed={categoryColor === color} className={`color-choice ${categoryColor === color ? "color-selected" : ""}`} style={{ backgroundColor: color }} onClick={() => setCategoryColor(color)} key={color} />)}</div>
                <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setModal(null)}>取消</button><button type="submit" className="button primary">儲存類別</button></div>
              </form>
            )}
            {modal === "group" && (
              <form className="modal-form" onSubmit={createGroup}>
                <p className="modal-description">建立小組後就能和朋友共享行程，一起找到適合大家的時間。</p>
                <label>小組名稱<input autoFocus aria-describedby="group-name-hint" value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder="例如：週末登山夥伴" maxLength={MAX_GROUP_NAME_LENGTH} /><small id="group-name-hint">最多 {MAX_GROUP_NAME_LENGTH} 個字；展示模式建立的資料不會保存。</small></label>
                <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setModal(null)}>取消</button><button type="submit" className="button primary">建立小組</button></div>
              </form>
            )}
          </section>
        </div>
      )}

      {commonAvailabilityOpen && activeGroup && (
        <CommonAvailabilityMatrix
          busyRangesByDay={groupBusyRangesByDay}
          days={weekDates.map((date) => `${weekdayLabel(date)} ${dateLabel(date)}`)}
          onClose={() => setCommonAvailabilityOpen(false)}
        />
      )}

      {toast && <div role="status" className="toast"><span className="toast-check"><Icon name="check" size={14} /></span>{toast}</div>}
    </main>
  );
}