import { useState, type ReactNode } from "react";
import {
  Briefcase,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  Cloud,
  Compass,
  Download,
  Factory,
  GitBranch,
  Layers,
  Lock,
  Play,
  Shield,
  ShieldCheck,
  Zap,
  Rocket,
  Timer,
  Activity,
} from "lucide-react";
import {
  AppLink,
  Button,
  IconEnter,
  IconExpand,
  IsoNode,
  Menu,
  ProgressRing,
  cn,
  type MenuEntry,
} from "@/ui";
import { DoneCheck, Tile, type TileTone } from "@/ui/kit";
import { ROLE_TRACKS } from "./curriculum";
import { statusOf, type ProgressState } from "./progress";
import type { MapColumn, Station } from "./pathMap";
import type { PathModule } from "./order";

/*
  The path page building blocks (kit K-15, D-05, P-08): a stage stepper across the width, module cards with a ring, and the
  lesson list. Progress is a ring or a green check, never a bar under the card. State is always an icon plus a word.
*/

export const STAGE_VIS: Record<string, { icon: ReactNode; tone: TileTone }> = {
  entry: { icon: <Compass />, tone: "blue" },
  source: { icon: <Factory />, tone: "purple" },
  ingestion: { icon: <Download />, tone: "orange" },
  storage: { icon: <Layers />, tone: "teal" },
  processing: { icon: <Zap />, tone: "indigo" },
  serving: { icon: <ChartNoAxesColumn />, tone: "green" },
  career: { icon: <Rocket />, tone: "pink" },
  cross: { icon: <Shield />, tone: "gray" },
};
/** Cross-cutting areas get their own icon, so the row of "נושאים חוצים" is not a wall of identical grey shields. */
const CROSS_VIS: Record<string, { icon: ReactNode; tone: TileTone }> = {
  m07: { icon: <ShieldCheck />, tone: "green" },
  m08: { icon: <Timer />, tone: "orange" },
  m10: { icon: <Lock />, tone: "red" },
  m11: { icon: <GitBranch />, tone: "indigo" },
  m12: { icon: <Activity />, tone: "teal" },
  m15: { icon: <Cloud />, tone: "blue" },
};
export const visOf = (m: PathModule) =>
  m.cross
    ? (CROSS_VIS[m.id] ?? STAGE_VIS.cross!)
    : (STAGE_VIS[m.stage] ?? STAGE_VIS.entry!);

export type StageState = "done" | "current" | "upcoming";

/** The node of a stage on the line. The shape tells the state without colour: a check (done), a filled dot with a halo (current), an empty ring (upcoming). */
function StageNode({
  state,
  selected,
}: {
  state: StageState;
  selected?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-full border-2",
        state === "done"
          ? "border-ok bg-ok text-on-sys"
          : state === "current"
            ? "border-pri bg-pri ring-4 ring-pri-m"
            : "border-t3 bg-s1",
        selected && state !== "current" && "ring-4 ring-pri-m",
      )}
    >
      {state === "done" && <Check className="size-4.5" strokeWidth={3.4} />}
      {state === "current" && (
        <span className="size-2.5 rounded-full bg-on-pri" />
      )}
    </span>
  );
}
export function stageState(
  c: MapColumn,
  currentModuleId: string | null,
): StageState {
  const built = c.stations.filter((s) => s.state !== "soon");
  if (built.length > 0 && built.every((s) => s.state === "done")) return "done";
  if (c.stations.some((s) => s.module.id === currentModuleId)) return "current";
  return "upcoming";
}

const pctOf = (s: Station) =>
  s.total ? Math.round((s.done / s.total) * 100) : 0;

/** Module progress at the end of a row: "הושלם" with a green check, a small ring with the percentage, or "בקרוב". */
export function ModuleProgress({ s }: { s: Station }) {
  if (s.state === "soon")
    return <span className="text-xs font-semibold text-t2">בקרוב</span>;
  return (
    <ProgressRing
      small
      value={pctOf(s)}
      label={`התקדמות ב${s.module.title_he}: ${pctOf(s)}%`}
    />
  );
}

/** The stages as a stepper: a node per stage on one line, the current one navy with a halo, finished ones green. */
export function StageStepper({
  columns,
  current,
  selected,
  onSelect,
  bare = false,
}: {
  columns: MapColumn[];
  current: string | null;
  selected: string;
  onSelect: (stageId: string) => void;
  bare?: boolean;
}) {
  return (
    <ol
      className={cn(
        "m-0 flex list-none",
        !bare && "rounded-xl bg-s1 p-4 shadow-1 lg:p-5",
      )}
      aria-label="שלבי המסלול"
    >
      {columns.map((c, i) => {
        const st = stageState(c, current);
        const done = c.stations.filter((s) => s.state === "done").length;
        const isSel = c.stage.id === selected;
        return (
          <li
            key={c.stage.id}
            className="relative flex min-w-0 flex-1 flex-col items-center gap-2 text-center"
          >
            {i < columns.length - 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute start-1/2 top-4 h-1 w-full -translate-y-1/2 rounded-full",
                  st === "done" ? "bg-ok" : "bg-fill",
                )}
              />
            )}
            <button
              type="button"
              onClick={() => onSelect(c.stage.id)}
              aria-current={isSel ? "step" : undefined}
              className="relative z-10 grid justify-items-center gap-2 motion-spring"
            >
              <StageNode state={st} selected={isSel} />
              <span
                className={cn(
                  "text-md leading-tight",
                  isSel || st === "current"
                    ? "font-bold text-t1"
                    : "font-semibold text-t2",
                )}
              >
                שלב {c.index} · {c.stage.he}
              </span>
              <span className="text-sm text-t2">
                {st === "current"
                  ? `${done} מתוך ${c.stations.length} · עכשיו`
                  : `${c.stations.length} פרקים`}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The learning map as a vertical line (round 4, W2): a node per stage, top to bottom, the cross-cutting topics last. It sits on the
 * start side of the path dashboard, so you always see where you are. A stage button picks the stage whose chapters the next container lists.
 */
export function StageMap({
  columns,
  current,
  selected,
  onSelect,
  crossCount,
  crossSelected,
  onSelectCross,
}: {
  columns: MapColumn[];
  current: string | null;
  selected: string;
  onSelect: (stageId: string) => void;
  crossCount: number;
  crossSelected: boolean;
  onSelectCross: () => void;
}) {
  return (
    <ol className="m-0 grid list-none gap-0 p-3" aria-label="מפת הלמידה">
      {columns.map((c, i) => {
        const st = stageState(c, current);
        const done = c.stations.filter((s) => s.state === "done").length;
        const isSel = !crossSelected && c.stage.id === selected;
        return (
          <li key={c.stage.id} className="relative">
            {i < columns.length - 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute start-6 top-10 bottom-0 w-1 -translate-x-1/2 rounded-full rtl:translate-x-1/2",
                  st === "done" ? "bg-ok" : "bg-fill",
                )}
              />
            )}
            <button
              type="button"
              onClick={() => onSelect(c.stage.id)}
              aria-current={isSel ? "step" : undefined}
              className={cn(
                "relative z-10 flex min-h-16 w-full items-start gap-3 rounded-md border-0 px-2 py-2 text-start motion-spring",
                isSel ? "bg-pri-s sel-mark" : "bg-transparent hover:bg-fill-2",
              )}
            >
              <StageNode state={st} selected={isSel} />
              <span className="grid min-w-0 flex-1 gap-0.5 pt-0.5">
                <span
                  className={cn(
                    "text-base leading-tight",
                    isSel || st === "current"
                      ? "font-bold text-t1"
                      : "font-semibold text-t2",
                  )}
                >
                  שלב {c.index} · {c.stage.he}
                </span>
                <span className="text-sm text-t2">
                  {st === "current"
                    ? `${done} מתוך ${c.stations.length} · עכשיו`
                    : st === "done"
                      ? "הושלם"
                      : `${c.stations.length} פרקים`}
                </span>
              </span>
            </button>
          </li>
        );
      })}
      {crossCount > 0 && (
        <li className="relative mt-1 border-t border-bd pt-2">
          <button
            type="button"
            onClick={onSelectCross}
            aria-current={crossSelected ? "step" : undefined}
            className={cn(
              "flex min-h-14 w-full items-center gap-3 rounded-md border-0 px-2 py-2 text-start motion-spring",
              crossSelected
                ? "bg-pri-s sel-mark"
                : "bg-transparent hover:bg-fill-2",
            )}
          >
            <Tile
              icon={STAGE_VIS.cross!.icon}
              tone="gray"
              size="s"
              className="rounded-full"
            />
            <span className="grid min-w-0 flex-1">
              <span className="text-base font-semibold">נושאים חוצים</span>
              <span className="text-sm text-t2">
                {crossCount} פרקים בכל השלבים
              </span>
            </span>
          </button>
        </li>
      )}
    </ol>
  );
}

/** One module in the side menu: icon, title, lesson count and the progress ring. The open module is tinted. */
function ModuleMenuRow({ s, selected }: { s: Station; selected: boolean }) {
  const v = visOf(s.module);
  return (
    <AppLink
      to={`/path/${s.module.id}`}
      aria-current={selected ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-lg px-3 py-2.5 text-t1 no-underline motion-spring",
        selected ? "bg-pri-s" : "hover:bg-fill-2",
      )}
    >
      <Tile icon={v.icon} tone={v.tone} size="m" />
      <span className="min-w-0 flex-1">
        <b className="line-clamp-2 text-base leading-snug">
          <IsoNode>{s.module.title_he}</IsoNode>
        </b>
        <span className="block text-sm text-t2">
          {s.module.built && s.total ? `${s.total} שיעורים` : "בקרוב"}
        </span>
      </span>
      <ModuleProgress s={s} />
    </AppLink>
  );
}

function MenuGroup({
  id,
  title,
  hint,
  stations,
  selId,
}: {
  id: string;
  title: string;
  hint?: string;
  stations: Station[];
  selId: string;
}) {
  return (
    <section aria-labelledby={title ? id : undefined} className="grid content-start gap-1">
      {title && (
        <div className="px-3 pt-1">
          <h2 id={id} className="text-base font-bold">
            {title}
          </h2>
          {hint && <p className="text-sm text-t2">{hint}</p>}
        </div>
      )}
      <ul className="m-0 grid list-none gap-0.5 p-0">
        {stations.map((s) => (
          <li key={s.module.id}>
            <ModuleMenuRow s={s} selected={s.module.id === selId} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The side menu of the path screen (desktop): the chapters of the stage chosen in the stepper, then the cross-cutting topics,
 * always in reach and never a section at the bottom of the page. It stays on screen while the chapter's lessons scroll.
 */
export function ModuleSideMenu({
  column,
  cross,
  selId,
  bare = false,
}: {
  column: MapColumn | undefined;
  cross: Station[];
  selId: string;
  bare?: boolean;
}) {
  return (
    <nav
      aria-label="תפריט הפרקים"
      className={cn(
        "grid content-start gap-3 p-2",
        !bare &&
          "rounded-xl bg-s1 shadow-1 lg:sticky lg:top-sticky lg:max-h-pane-h lg:overflow-y-auto",
      )}
    >
      {column && (
        <MenuGroup
          id="menu-stage"
          title={`שלב ${column.index} · ${column.stage.he}`}
          stations={column.stations}
          selId={selId}
        />
      )}
      {column && cross.length > 0 && (
        <hr className="mx-3 border-0 border-t border-bd" />
      )}
      {cross.length > 0 && (
        <MenuGroup
          id="menu-cross"
          title="נושאים חוצים"
          hint="עוברים דרך כל השלבים"
          stations={cross}
          selId={selId}
        />
      )}
    </nav>
  );
}

/** The lessons of a module as one card: a round state mark, the title, the length. The lesson to do next carries a play mark. */
export function LessonList({
  module: m,
  p,
  nextLessonId,
}: {
  module: PathModule;
  p: ProgressState;
  nextLessonId: string | null;
}) {
  return (
    <ol className="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-px overflow-hidden rounded-xl bg-bd p-0 shadow-1 @q-sm:grid-cols-2">
      {m.lessons.map((l, i) => {
        const st = statusOf(p.lessons[l.id]);
        const isNext = l.id === nextLessonId;
        return (
          <li key={l.id} className="bg-s1 @q-sm:last:odd:col-span-2">
            <AppLink
              to={`/lesson/${l.id}`}
              className="flex min-h-touch items-center gap-3.5 px-4 py-3 text-t1 no-underline hover:bg-fill-2"
            >
              <LessonMark state={st} next={isNext} index={i + 1} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 block text-base leading-snug font-medium">
                  <IsoNode>{l.title_he}</IsoNode>
                </span>
                <span className="block text-sm text-t2">
                  {l.minutes} דק׳{isNext ? " · אתה כאן" : ""}
                </span>
              </span>
              <IconEnter className="size-5 shrink-0 text-t3" />
            </AppLink>
          </li>
        );
      })}
    </ol>
  );
}

function LessonMark({
  state,
  next,
  index,
}: {
  state: "new" | "inprogress" | "done";
  next: boolean;
  index: number;
}) {
  if (state === "done") return <DoneCheck className="size-7 bg-pri" />;
  if (next)
    return (
      <span
        aria-hidden="true"
        className="grid size-7 shrink-0 place-items-center rounded-full bg-pri text-on-pri"
      >
        <Play className="size-3.5 fill-current" />
      </span>
    );
  return (
    <span
      aria-hidden="true"
      className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-t3 text-sm font-semibold text-t2"
    >
      {index}
    </span>
  );
}

/** Phone: a module as an accordion card (K-15). */
export function ModuleAccordion({
  s,
  p,
  nextLessonId,
  open,
  onToggle,
}: {
  s: Station;
  p: ProgressState;
  nextLessonId: string | null;
  open: boolean;
  onToggle: () => void;
}) {
  const v = visOf(s.module);
  const panel = `mod-${s.module.id}`;
  return (
    <div className="min-w-0 overflow-hidden rounded-xl bg-s1 shadow-1">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panel}
        className="flex min-h-touch w-full items-center gap-3 px-4 py-3 text-start"
      >
        <Tile icon={v.icon} tone={v.tone} />
        <span className="min-w-0 flex-1">
          <b className="line-clamp-2 leading-snug">
            <IsoNode>{s.module.title_he}</IsoNode>
          </b>
          <span className="block text-sm text-t2">
            {s.module.built && s.total ? `${s.total} שיעורים` : "בקרוב"}
          </span>
        </span>
        <ModuleProgress s={s} />
        <IconExpand open={open} className="size-5 shrink-0 text-t3" />
      </button>
      {open && s.module.built && (
        <div id={panel} className="border-t border-bd">
          <ol className="m-0 grid list-none grid-cols-[minmax(0,1fr)] divide-y divide-bd p-0">
            {s.module.lessons.map((l, i) => (
              <li key={l.id}>
                <AppLink
                  to={`/lesson/${l.id}`}
                  className="flex min-h-touch items-center gap-3.5 px-4 py-2 text-t1 no-underline"
                >
                  <LessonMark
                    state={statusOf(p.lessons[l.id])}
                    next={l.id === nextLessonId}
                    index={i + 1}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 block font-medium leading-snug">
                      <IsoNode>{l.title_he}</IsoNode>
                    </span>
                    {l.id === nextLessonId && (
                      <span className="block text-sm text-t2">אתה כאן</span>
                    )}
                  </span>
                  <IconEnter className="size-5 shrink-0 text-t3" />
                </AppLink>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/** Phone: one stage on the vertical line. Finished stages fold to a header; the current one is open. */
export function StageTimeline({
  columns,
  cross,
  current,
  p,
  nextLessonId,
  selectedModule,
}: {
  columns: MapColumn[];
  cross: Station[];
  current: string | null;
  p: ProgressState;
  nextLessonId: string | null;
  selectedModule: string;
}) {
  const [openStage, setOpenStage] = useState<Record<string, boolean>>({});
  const [openMod, setOpenMod] = useState<string | null>(selectedModule);
  const [openCross, setOpenCross] = useState(() =>
    cross.some((s) => s.module.id === selectedModule),
  );
  return (
    <ol className="m-0 grid list-none gap-4 p-0" aria-label="שלבי המסלול">
      {columns.map((c) => {
        const st = stageState(c, current);
        const open = openStage[c.stage.id] ?? st === "current";
        const done = c.stations.filter((s) => s.state === "done").length;
        return (
          <li key={c.stage.id} className="relative grid gap-3 ps-0">
            <button
              type="button"
              aria-expanded={open}
              onClick={() =>
                setOpenStage((o) => ({ ...o, [c.stage.id]: !open }))
              }
              className="flex min-h-touch items-center gap-3 text-start"
            >
              <StageNode state={st} />
              <span className="min-w-0 flex-1">
                <b className={cn("text-md", st === "upcoming" && "text-t2")}>
                  שלב {c.index} · {c.stage.he}
                </b>
                <span className="block text-sm text-t2">
                  {st === "current"
                    ? `${done} מתוך ${c.stations.length} · עכשיו`
                    : `${c.stations.length} פרקים`}
                </span>
              </span>
              <ChevronDown
                aria-hidden="true"
                className={cn(
                  "size-5 text-t3 transition-transform duration-300 ease-spring",
                  open ? "rotate-0" : "rotate-90",
                )}
              />
            </button>
            {open && (
              <div className="grid gap-3">
                {c.stations.map((s) => (
                  <ModuleAccordion
                    key={s.module.id}
                    s={s}
                    p={p}
                    nextLessonId={nextLessonId}
                    open={openMod === s.module.id}
                    onToggle={() =>
                      setOpenMod(openMod === s.module.id ? null : s.module.id)
                    }
                  />
                ))}
              </div>
            )}
          </li>
        );
      })}
      {cross.length > 0 && (
        <li className="relative grid gap-3">
          <button
            type="button"
            aria-expanded={openCross}
            onClick={() => setOpenCross(!openCross)}
            className="flex min-h-touch items-center gap-3 text-start"
          >
            <Tile
              icon={STAGE_VIS.cross!.icon}
              tone="gray"
              size="s"
              className="rounded-full"
            />
            <span className="min-w-0 flex-1">
              <b className="text-md">נושאים חוצים</b>
              <span className="block text-sm text-t2">
                {cross.length} פרקים שעוברים דרך כל השלבים
              </span>
            </span>
            <ChevronDown
              aria-hidden="true"
              className={cn(
                "size-5 text-t3 transition-transform duration-300 ease-spring",
                openCross ? "rotate-0" : "rotate-90",
              )}
            />
          </button>
          {openCross && (
            <div className="grid gap-3">
              {cross.map((s) => (
                <ModuleAccordion
                  key={s.module.id}
                  s={s}
                  p={p}
                  nextLessonId={nextLessonId}
                  open={openMod === s.module.id}
                  onToggle={() =>
                    setOpenMod(openMod === s.module.id ? null : s.module.id)
                  }
                />
              ))}
            </div>
          )}
        </li>
      )}
    </ol>
  );
}

/** The role picker: "המסלול: Data Engineer" as one grey pill button with a menu. */
export function RoleMenu({
  track,
  onChange,
}: {
  track: string;
  onChange: (id: (typeof ROLE_TRACKS)[number]["id"]) => void;
}) {
  const current = ROLE_TRACKS.find((t) => t.id === track) ?? ROLE_TRACKS[0]!;
  const entries: MenuEntry[] = ROLE_TRACKS.map((t) => ({
    type: "item",
    label: t.label,
    icon:
      t.id === track ? (
        <Check className="size-4" aria-hidden="true" />
      ) : (
        <span className="size-4" aria-hidden="true" />
      ),
    onSelect: () => onChange(t.id),
  }));
  return (
    <Menu
      label="בחירת תפקיד"
      entries={entries}
      trigger={
        <button
          type="button"
          aria-label={`המסלול: ${current.label}`}
          className="inline-flex h-ctl items-center gap-2 rounded-full bg-fill px-4 text-base font-semibold motion-spring lg:h-ctl"
        >
          <Briefcase className="size-4 text-t2" aria-hidden="true" />
          <span>
            המסלול: <IsoNode>{current.label}</IsoNode>
          </span>
          <ChevronDown className="size-4 text-t2" aria-hidden="true" />
        </button>
      }
    />
  );
}

export { Button };
