import type { DayHeaderContentArg, EventContentArg } from "@fullcalendar/core";
import dayGridPlugin from "@fullcalendar/daygrid";
import listPlugin from "@fullcalendar/list";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import {
  addDays,
  addHours,
  differenceInCalendarDays,
  format,
  isSameDay,
  startOfDay,
} from "date-fns";
import { CalendarRange, ChevronLeft, ChevronRight, List } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import type { Workshop } from "@/constants/types";
import { cn } from "@/lib/utils";

type CalendarView = "timeGridProject" | "timeGridWeek" | "listProject";

const MAX_PROJECT_VIEW_DAYS = 7;

interface WorkshopsCalendarProps {
  workshops: Workshop[];
  projectStartingAt: string;
  projectEndingAt: string | null;
  getWorkshopAction: (w: Workshop) => { label: string; disabled: boolean; action?: () => void };
  onEventClick: (workshop: Workshop) => void;
}

function WorkshopDayHeader({ info }: { info: DayHeaderContentArg }) {
  const weekday = info.view.type.startsWith("list") ? format(info.date, "EEEE · MMMM") : info.text;
  const dateNum = info.date.getDate();

  return (
    <div className="flex w-full flex-col items-center space-y-0.5 py-1 text-xs">
      <span className="font-semibold uppercase tracking-wide text-muted-foreground">{weekday}</span>
      {info.isToday ? (
        <div className="flex size-6 items-center justify-center rounded-full bg-primary">
          <span className="text-xs font-medium text-primary-foreground">{dateNum}</span>
        </div>
      ) : (
        <div className="flex size-6 items-center justify-center">
          <span className="text-xs text-foreground">{dateNum}</span>
        </div>
      )}
    </div>
  );
}

function WorkshopEventItem({
  info,
  workshops,
  getWorkshopAction,
}: {
  info: EventContentArg;
  workshops: Workshop[];
  getWorkshopAction: (w: Workshop) => { label: string; disabled: boolean; action?: () => void };
}) {
  const isRegistered = info.event.extendedProps.myRegistration as boolean;

  if (info.view.type.startsWith("list")) {
    const w = workshops.find((wk) => wk.id === info.event.id);
    if (!w) return null;
    const action = getWorkshopAction(w);
    return (
      <div className="flex w-full flex-col items-start gap-2 pr-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-sm font-medium break-words">{w.title}</span>
          {w.myRegistration && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
              Registered
            </span>
          )}
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            action.action?.();
          }}
          disabled={action.disabled}
          className={cn(
            "shrink-0 rounded-md px-3 py-1 text-xs font-medium transition-colors",
            action.disabled
              ? "cursor-not-allowed opacity-50"
              : w.myRegistration
                ? "border border-border hover:bg-muted"
                : "bg-primary text-primary-foreground hover:bg-primary/90"
          )}
        >
          {action.label}
        </button>
      </div>
    );
  }

  const [startPart, endPart] = info.timeText.split(" - ");
  const timeRange = endPart ? `${startPart} – ${endPart}` : startPart;

  return (
    <div
      className={cn(
        "flex h-full w-full flex-col -space-y-0.5 overflow-hidden rounded-sm px-1 py-0.5",
        isRegistered
          ? "bg-primary text-primary-foreground"
          : "border border-primary/40 bg-primary/15 text-primary"
      )}
    >
      <span className="truncate text-[0.65rem] font-semibold leading-tight">
        {info.event.title}
      </span>
      <span className="truncate text-[0.6rem] leading-tight opacity-80">{timeRange}</span>
    </div>
  );
}

function getProjectRange(
  workshops: Workshop[],
  projectStartingAt: string,
  projectEndingAt: string | null
) {
  const starts = [projectStartingAt, ...workshops.map((w) => w.startingAt)].map((d) => new Date(d));
  const ends = [
    projectEndingAt ?? projectStartingAt,
    ...workshops.map((w) => w.endingAt ?? w.startingAt),
  ].map((d) => new Date(d));
  const start = startOfDay(new Date(Math.min(...starts.map((d) => d.getTime()))));
  const end = addDays(startOfDay(new Date(Math.max(...ends.map((d) => d.getTime())))), 1);
  return { start, end, days: differenceInCalendarDays(end, start) };
}

function getSlotTimeRange(workshops: Workshop[]) {
  const fullDay = { slotMinTime: "00:00:00", slotMaxTime: "24:00:00" };
  if (workshops.length === 0) return fullDay;

  let minMinutes = Infinity;
  let maxMinutes = -Infinity;
  for (const w of workshops) {
    const start = new Date(w.startingAt);
    const end = w.endingAt ? new Date(w.endingAt) : addHours(start, 1);
    if (!isSameDay(start, end)) return fullDay;
    minMinutes = Math.min(minMinutes, start.getHours() * 60 + start.getMinutes());
    maxMinutes = Math.max(maxMinutes, end.getHours() * 60 + end.getMinutes());
  }

  const toTime = (h: number) => `${String(h).padStart(2, "0")}:00:00`;
  return {
    slotMinTime: toTime(Math.floor(minMinutes / 60)),
    slotMaxTime: toTime(Math.min(24, Math.ceil(maxMinutes / 60))),
  };
}

export function WorkshopsCalendar({
  workshops,
  projectStartingAt,
  projectEndingAt,
  getWorkshopAction,
  onEventClick,
}: WorkshopsCalendarProps) {
  const calendarRef = useRef<FullCalendar>(null);

  const range = useMemo(
    () => getProjectRange(workshops, projectStartingAt, projectEndingAt),
    [workshops, projectStartingAt, projectEndingAt]
  );
  const { slotMinTime, slotMaxTime } = useMemo(() => getSlotTimeRange(workshops), [workshops]);
  const gridView: CalendarView =
    range.days <= MAX_PROJECT_VIEW_DAYS ? "timeGridProject" : "timeGridWeek";
  const visibleRange = useMemo(() => ({ start: range.start, end: range.end }), [range]);
  const views = useMemo(
    () => ({
      timeGridProject: { type: "timeGrid", visibleRange },
      listProject: { type: "list", visibleRange },
    }),
    [visibleRange]
  );

  const [view, setView] = useState<CalendarView>(gridView);
  const [periodTitle, setPeriodTitle] = useState("");
  const showNav = view === "timeGridWeek";

  const initialDate = useMemo(() => {
    if (workshops.length === 0) return undefined;
    return [...workshops].sort(
      (a, b) => new Date(a.startingAt).getTime() - new Date(b.startingAt).getTime()
    )[0]?.startingAt;
  }, [workshops]);

  function handleViewChange(newView: CalendarView) {
    setView(newView);
    calendarRef.current?.getApi().changeView(newView);
  }

  // backgroundColor/borderColor/textColor are omitted — colors are applied
  // inside the custom eventContent to avoid CSS variable resolution issues
  // (FullCalendar inline styles don't resolve oklch-based design tokens)
  const calendarEvents = workshops.map((w) => ({
    id: w.id,
    title: w.title,
    start: w.startingAt,
    end: w.endingAt ?? undefined,
    backgroundColor: "transparent",
    borderColor: "transparent",
    extendedProps: { myRegistration: w.myRegistration },
  }));

  return (
    <div className="flex flex-col gap-3">
      {/* Custom nav bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {showNav && (
            <button
              onClick={() => calendarRef.current?.getApi().prev()}
              className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ChevronLeft className="size-4" />
            </button>
          )}
          <span
            className={cn("text-sm font-medium", showNav ? "min-w-[10rem] text-center" : "px-1")}
          >
            {periodTitle}
          </span>
          {showNav && (
            <button
              onClick={() => calendarRef.current?.getApi().next()}
              className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ChevronRight className="size-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border p-0.5">
            <button
              onClick={() => handleViewChange(gridView)}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                view === gridView
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <CalendarRange className="size-3.5" />
              Week
            </button>
            <button
              onClick={() => handleViewChange("listProject")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                view === "listProject"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <List className="size-3.5" />
              Agenda
            </button>
          </div>
        </div>
      </div>

      {/* Calendar */}
      <div className="overflow-hidden rounded-xl border max-sm:[&_.fc-list-event-graphic]:hidden max-sm:[&_.fc-list-event-time]:whitespace-normal! max-sm:[&_.fc-list-event-time]:text-xs">
        <FullCalendar
          ref={calendarRef}
          plugins={[timeGridPlugin, dayGridPlugin, listPlugin]}
          views={views}
          initialView={gridView}
          initialDate={initialDate}
          validRange={visibleRange}
          events={calendarEvents}
          headerToolbar={false}
          height={600}
          expandRows={true}
          allDaySlot={false}
          slotMinTime={slotMinTime}
          slotMaxTime={slotMaxTime}
          scrollTime={slotMinTime}
          dayHeaderFormat={{ weekday: "short" }}
          firstDay={1}
          nowIndicator={true}
          eventDisplay="block"
          datesSet={(info) => setPeriodTitle(info.view.title)}
          dayHeaderContent={(info) => <WorkshopDayHeader info={info} />}
          eventContent={(info) => (
            <WorkshopEventItem
              info={info}
              workshops={workshops}
              getWorkshopAction={getWorkshopAction}
            />
          )}
          eventClick={(info) => {
            if (info.view.type.startsWith("timeGrid")) {
              const w = workshops.find((wk) => wk.id === info.event.id);
              if (w) onEventClick(w);
            }
          }}
        />
      </div>
    </div>
  );
}
