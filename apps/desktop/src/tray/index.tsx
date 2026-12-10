import { format, parseISO } from "date-fns";
import {
  CalendarDaysIcon,
  CheckIcon,
  CircleCheckIcon,
  CornerDownLeftIcon,
  FileTextIcon,
  ListTodoIcon,
  MailIcon,
  MoreHorizontalIcon,
  PenLineIcon,
  PlusIcon,
  SquarePenIcon,
  VideoIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  commands as trayCommands,
  type TrayEventItem,
  type TrayNoteItem,
  type TraySummary,
  type TrayTaskItem,
} from "@notiz/plugin-tray";
import { cn } from "@notiz/utils";

const EMPTY: TraySummary = { title: null, next: null, agenda: [], unread: 0 };

function useTraySummary() {
  const [summary, setSummary] = useState<TraySummary>(EMPTY);

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | null = null;

    void trayCommands.getTraySummary().then((result) => {
      if (!cancelled && result.status === "ok") setSummary(result.data);
    });

    void import("@tauri-apps/api/event").then(({ listen }) =>
      listen<TraySummary>("notiz://tray-summary", ({ payload }) =>
        setSummary(payload),
      ).then((fn) => {
        if (cancelled) fn();
        else unlisten = fn;
      }),
    );

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  return summary;
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = setInterval(tick, 10_000);
    // A hidden panel's timers can be paused, so catch up the moment it is shown.
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return now;
}

function act(kind: string, value: string | null = null) {
  void trayCommands.trayAction(kind, value);
}

function countdown(start: Date, now: Date) {
  const minutes = Math.ceil((start.getTime() - now.getTime()) / 60_000);
  if (minutes <= 0) return "Happening now";
  if (minutes < 60) return `In ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 === 0
    ? `In ${hours} hr`
    : `In ${hours} hr ${minutes % 60} min`;
}

function timeRange(item: TrayEventItem) {
  if (!item.start || !item.end) return "";
  return `${format(parseISO(item.start), "h:mm")} – ${format(parseISO(item.end), "h:mm a")}`;
}

function NextCard({ item, now }: { item: TrayEventItem; now: Date }) {
  const start = item.start ? parseISO(item.start) : now;
  const live = start <= now;

  return (
    <div className="border-border bg-card flex items-center gap-3 rounded-xl border p-3">
      <button
        type="button"
        onClick={() => act("open_event", item.id)}
        className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
      >
        <span
          className="mt-0.5 h-9 w-1 shrink-0 rounded-full"
          style={{ backgroundColor: item.color || "var(--primary)" }}
        />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-foreground truncate text-sm font-medium">
            {item.title}
          </span>
          <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <span
              className={cn([
                "rounded px-1 font-medium",
                live
                  ? "bg-primary text-primary-foreground"
                  : "bg-primary/10 text-foreground",
              ])}
            >
              {countdown(start, now)}
            </span>
            <span className="tabular-nums">{timeRange(item)}</span>
          </span>
        </span>
      </button>
      {item.join_url && (
        <button
          type="button"
          onClick={() => act("join", item.join_url)}
          className="bg-primary text-primary-foreground flex h-7 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-medium transition-opacity hover:opacity-90"
        >
          <VideoIcon className="size-3.5" />
          Join
        </button>
      )}
    </div>
  );
}

function Section({
  title,
  aside,
  onTitleClick,
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  onTitleClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between px-2 pb-1">
        <button
          type="button"
          onClick={onTitleClick}
          disabled={!onTitleClick}
          className="text-muted-foreground enabled:hover:text-foreground text-[11px] font-medium tracking-wider uppercase"
        >
          {title}
        </button>
        {aside}
      </div>
      {children}
    </section>
  );
}

/**
 * One line for anything on your mind. It goes into today's note, or into
 * Tasks when the task toggle is on or the line starts with [].
 */
function CaptureBox() {
  const [value, setValue] = useState("");
  const [asTask, setAsTask] = useState(false);
  const [saved, setSaved] = useState<"task" | "note" | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const looksLikeTask = asTask || /^(\[\s?\]|todo:?|task:?)\s+/i.test(value);

  useEffect(() => {
    const focus = () => inputRef.current?.focus();
    focus();
    window.addEventListener("focus", focus);
    return () => window.removeEventListener("focus", focus);
  }, []);

  useEffect(() => {
    if (!saved) return;
    const id = setTimeout(() => setSaved(null), 1800);
    return () => clearTimeout(id);
  }, [saved]);

  const submit = () => {
    const text = value.trim();
    if (!text) return;
    act("capture", `${looksLikeTask ? "task" : "note"}:${text}`);
    setSaved(looksLikeTask ? "task" : "note");
    setValue("");
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="border-border bg-card focus-within:border-foreground/25 flex items-center gap-2 rounded-xl border py-1.5 pr-1.5 pl-3 transition-colors"
    >
      {looksLikeTask ? (
        <ListTodoIcon className="text-primary size-4 shrink-0" />
      ) : (
        <PenLineIcon className="text-muted-foreground size-4 shrink-0" />
      )}
      <input
        ref={inputRef}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={
          saved === "task"
            ? "Task added ✓"
            : saved === "note"
              ? "Saved to today's note ✓"
              : looksLikeTask
                ? "New task… try “call Sam fri”"
                : "Capture a thought…"
        }
        aria-label="Quick capture"
        className={cn([
          "min-w-0 flex-1 bg-transparent text-sm outline-hidden",
          saved
            ? "placeholder:text-primary"
            : "placeholder:text-muted-foreground/70",
        ])}
      />
      {value.trim() ? (
        <span className="text-muted-foreground flex shrink-0 items-center gap-1 pr-1 text-[11px]">
          {looksLikeTask ? "Task" : "Note"}
          <CornerDownLeftIcon className="size-3" />
        </span>
      ) : (
        <button
          type="button"
          onClick={() => {
            setAsTask((v) => !v);
            inputRef.current?.focus();
          }}
          title={asTask ? "Capture as a note" : "Capture as a task"}
          className={cn([
            "flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium transition-colors",
            asTask
              ? "bg-primary/10 text-primary"
              : "text-muted-foreground hover:bg-accent",
          ])}
        >
          <ListTodoIcon className="size-3.5" />
          Task
        </button>
      )}
    </form>
  );
}

function TaskRow({
  task,
  onComplete,
}: {
  task: TrayTaskItem;
  onComplete: (id: string) => void;
}) {
  return (
    <div className="group hover:bg-accent flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors">
      <button
        type="button"
        aria-label="Mark done"
        onClick={() => onComplete(task.id)}
        className="border-muted-foreground/50 hover:border-primary hover:bg-primary/10 flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors"
      >
        <CheckIcon className="text-primary size-2.5 opacity-0 group-hover:opacity-60" />
      </button>
      <button
        type="button"
        onClick={() => act("open_note", task.note_id)}
        className="flex min-w-0 flex-1 flex-col text-left"
      >
        <span className="text-foreground truncate text-sm">{task.text}</span>
        <span className="text-muted-foreground truncate text-[11px]">
          {task.note_title}
        </span>
      </button>
      {task.due && (
        <span
          className={cn([
            "shrink-0 text-[11px] tabular-nums",
            task.overdue ? "text-red-500" : "text-muted-foreground",
          ])}
        >
          {task.due}
        </span>
      )}
    </div>
  );
}

function NoteRow({ note }: { note: TrayNoteItem }) {
  return (
    <button
      type="button"
      onClick={() => act("open_note", note.id)}
      className="hover:bg-accent flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors"
    >
      <FileTextIcon className="text-muted-foreground size-3.5 shrink-0" />
      <span className="text-foreground min-w-0 flex-1 truncate text-sm">
        {note.title}
      </span>
    </button>
  );
}

function AgendaRow({ item }: { item: TrayEventItem }) {
  return (
    <button
      type="button"
      onClick={() => act("open_event", item.id)}
      className="hover:bg-accent flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors"
    >
      <span className="text-muted-foreground w-[4.25rem] shrink-0 text-xs whitespace-nowrap tabular-nums">
        {item.start ? format(parseISO(item.start), "h:mm a") : ""}
      </span>
      <span
        className="h-4 w-0.5 shrink-0 rounded-full"
        style={{ backgroundColor: item.color || "var(--primary)" }}
      />
      <span className="text-foreground min-w-0 flex-1 truncate text-sm">
        {item.title}
      </span>
    </button>
  );
}

function ActionButton({
  icon: Icon,
  label,
  badge,
  onClick,
}: {
  icon: typeof PlusIcon;
  label: string;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="hover:bg-accent text-foreground relative flex flex-1 flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium transition-colors"
    >
      <Icon className="size-4" />
      {label}
      {badge ? (
        <span className="bg-primary text-primary-foreground absolute top-1 right-3 min-w-4 rounded-full px-1 text-center text-[10px] leading-4">
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </button>
  );
}

function MoreMenu() {
  const [open, setOpen] = useState(false);
  const items = [
    ["Open Notiz", "app_open"],
    ["Settings", "app_settings"],
    ["Check for updates", "app_update"],
    ["Quit Notiz", "app_quit"],
  ] as const;

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="More"
        onClick={() => setOpen((v) => !v)}
        className="text-muted-foreground hover:bg-accent hover:text-foreground flex size-7 items-center justify-center rounded-full transition-colors"
      >
        <MoreHorizontalIcon className="size-4" />
      </button>
      {open && (
        <div className="border-border bg-popover absolute top-8 right-0 z-10 flex w-44 flex-col rounded-xl border p-1 shadow-lg">
          {items.map(([label, kind]) => (
            <button
              key={kind}
              type="button"
              onClick={() => act(kind)}
              className="hover:bg-accent text-foreground rounded-lg px-3 py-1.5 text-left text-sm transition-colors"
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function TrayPanel() {
  const summary = useTraySummary();
  const now = useNow();

  useEffect(() => {
    const root = document.documentElement;
    const previous = [root.style.background, document.body.style.background];
    root.style.background = "transparent";
    document.body.style.background = "transparent";

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") act("close");
    };
    window.addEventListener("keydown", onKey);

    return () => {
      root.style.background = previous[0];
      document.body.style.background = previous[1];
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // Filtered against the live clock, so a meeting that has ended disappears
  // right away even if the next summary from the main window is late.
  const upcoming = useMemo(() => {
    const seen = new Set<string>();
    const items = [
      ...(summary.next ? [summary.next] : []),
      ...summary.agenda,
    ].filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return !item.end || parseISO(item.end) > now;
    });
    return items.sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""));
  }, [summary, now]);
  const next = upcoming[0] ?? null;
  const later = upcoming.slice(1, 4);

  // Ticked tasks leave the list at once; the main window confirms shortly.
  const [completed, setCompleted] = useState<Set<string>>(() => new Set());
  useEffect(() => setCompleted(new Set()), [summary]);
  const tasks = (summary.tasks ?? []).filter((task) => !completed.has(task.id));
  const complete = (id: string) => {
    setCompleted((prev) => new Set(prev).add(id));
    act("complete_task", id);
  };
  const dueCount = summary.due_count ?? 0;
  const overdueCount = summary.overdue_count ?? 0;
  const openTotal = Math.max(0, dueCount + overdueCount - completed.size);
  const recent = (summary.recent ?? []).slice(0, 4);

  return (
    <div className="bg-background border-border flex h-screen flex-col overflow-hidden rounded-2xl border select-none [&_button]:outline-none [&_button]:focus-visible:ring-0 [&_button]:focus-visible:outline-none">
      <div className="flex items-start justify-between px-4 pt-4 pb-3">
        <div>
          <div className="text-muted-foreground text-[11px] font-medium tracking-wider uppercase">
            {format(now, "EEEE")}
          </div>
          <div className="font-display text-foreground text-2xl">
            {format(now, "MMMM d")}
          </div>
        </div>
        <div className="flex items-center gap-1 pt-1">
          <span className="text-muted-foreground text-xs">
            {openTotal === 0
              ? "All clear"
              : `${openTotal} task${openTotal === 1 ? "" : "s"} today`}
          </span>
          <MoreMenu />
        </div>
      </div>

      <div className="px-3 pb-3">
        <CaptureBox />
      </div>

      <div className="scrollbar-hide flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 pb-3">
        <Section
          title="Schedule"
          onTitleClick={() => act("open_calendar")}
        >
          {next ? (
            <div className="flex flex-col gap-0.5">
              <NextCard item={next} now={now} />
              {later.map((item) => (
                <AgendaRow key={item.id} item={item} />
              ))}
            </div>
          ) : (
            <div className="text-muted-foreground flex items-center gap-2 px-2 py-1 text-sm">
              <CalendarDaysIcon className="size-3.5" />
              No more meetings today
            </div>
          )}
        </Section>

        <Section
          title="Tasks"
          onTitleClick={() => act("open_tasks")}
          aside={
            overdueCount > 0 ? (
              <span className="text-[11px] font-medium text-red-500">
                {overdueCount} overdue
              </span>
            ) : null
          }
        >
          {tasks.length > 0 ? (
            tasks.map((task) => (
              <TaskRow key={task.id} task={task} onComplete={complete} />
            ))
          ) : (
            <div className="text-muted-foreground flex items-center gap-2 px-2 py-1 text-sm">
              <CircleCheckIcon className="size-3.5" />
              Nothing due today
            </div>
          )}
          {openTotal > tasks.length && (
            <button
              type="button"
              onClick={() => act("open_tasks")}
              className="text-muted-foreground hover:text-foreground px-2 pt-1 text-left text-xs"
            >
              {openTotal - tasks.length} more in Tasks
            </button>
          )}
        </Section>

        {recent.length > 0 && (
          <Section title="Recent notes">
            {recent.map((note) => (
              <NoteRow key={note.id} note={note} />
            ))}
          </Section>
        )}
      </div>

      <div className="border-border flex gap-1 border-t px-2 py-2">
        <ActionButton
          icon={SquarePenIcon}
          label="New note"
          onClick={() => act("new_note")}
        />
        <ActionButton
          icon={PlusIcon}
          label="New task"
          onClick={() => act("new_task")}
        />
        <ActionButton
          icon={CalendarDaysIcon}
          label="Calendar"
          onClick={() => act("open_calendar")}
        />
        <ActionButton
          icon={MailIcon}
          label="Inbox"
          badge={summary.unread}
          onClick={() => act("open_inbox")}
        />
      </div>
    </div>
  );
}
