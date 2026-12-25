"use client";

/**
 * Several sheets per browser.
 *
 * The open sheet lives in the main store (persisted as before). Every other sheet
 * is parked in its own localStorage slot. Switching parks the current one and
 * unparks the target, so no sheet is ever stored twice (images are big).
 */
import { useSyncExternalStore } from "react";
import { flushSave, usePlan, withoutSaving } from "./store";
import { nextReview } from "./decide";
import { historyImageRefs, loadWithoutHistory } from "./history";
import { sheetTitle } from "./naming";
import { collectGarbage, internImages, listStoredRefs } from "./images";
import { KINDS, type Decision, type Edge, type Frame, type Kind, type PlanNode, type View } from "./types";

export interface SheetData {
  project: string;
  nodes: Record<string, PlanNode>;
  edges: Record<string, Edge>;
  frames?: Record<string, Frame>;
  counters: Record<Kind, number>;
  view?: View;
  dismissed?: string[];
}

export interface SheetMeta {
  id: string;
  name: string;
  cards: number;
  updatedAt: number;
  /** When a decision on it is next due a look back. */
  review?: number;
}

const INDEX = "blueprint-sheets-v1";
const PLAN_KEY = "blueprint-plan-v1";
const slot = (id: string) => `blueprint-sheet:${id}`;
const newId = () => Math.random().toString(36).slice(2, 10);
const BLANK_VIEW: View = { x: 80, y: 90, k: 0.85 };

let index: SheetMeta[] = [];
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
  version++;
  listeners.forEach((l) => l());
};

function readIndex(): SheetMeta[] {
  try {
    const raw = localStorage.getItem(INDEX);
    return raw ? (JSON.parse(raw) as SheetMeta[]) : [];
  } catch {
    return [];
  }
}

function writeIndex() {
  try {
    localStorage.setItem(INDEX, JSON.stringify(index));
  } catch {
    window.dispatchEvent(new CustomEvent("blueprint-storage-full"));
  }
  emit();
}

function currentData(): SheetData {
  const { project, nodes, edges, frames, counters, view, dismissed } = usePlan.getState();
  return { project, nodes, edges, frames, counters, view, dismissed };
}

/** Keep the open sheet's entry in the list current (name, size, last edit). */
function touchCurrent() {
  const s = usePlan.getState();
  if (s.viewing) return; // a shared sheet being viewed isn't one of yours
  const meta: SheetMeta = { id: s.sheetId, name: sheetTitle(s.project, s.nodes), cards: Object.keys(s.nodes).length, updatedAt: Date.now(), review: nextReview(s.nodes) };
  const i = index.findIndex((m) => m.id === s.sheetId);
  if (i >= 0) index[i] = meta;
  else index.unshift(meta);
  writeIndex();
}

let started = false;

/** Call once after the store has loaded. Migrates a pre-sheets board into sheet #1. */
export function startSheets() {
  if (started) return;
  started = true;
  index = readIndex();
  if (!usePlan.getState().sheetId) usePlan.setState({ sheetId: newId() });
  // Drop index entries whose slot vanished (cleared storage), except the open one.
  const open = usePlan.getState().sheetId;
  index = index.filter((m) => m.id === open || localStorage.getItem(slot(m.id)) !== null);
  touchCurrent();

  // Another tab of this app changed things: take its version, so neither tab overwrites the other.
  window.addEventListener("storage", (e) => {
    if (e.key === INDEX) {
      index = readIndex();
      emit();
    } else if (e.key === PLAN_KEY && e.newValue) {
      try {
        const d = (JSON.parse(e.newValue) as { state: Partial<SheetData> & { sheetId: string; viewing: { returnTo: string } | null } }).state;
        const s = usePlan.getState();
        const sameSheet = d.sheetId === s.sheetId;
        withoutSaving(() =>
          loadWithoutHistory(() =>
            usePlan.setState({
              project: d.project ?? s.project,
              nodes: d.nodes ?? {},
              edges: d.edges ?? {},
              frames: d.frames ?? {},
              counters: { ...s.counters, ...d.counters },
              dismissed: d.dismissed ?? [],
              sheetId: d.sheetId,
              viewing: d.viewing ?? null,
              // Keep this tab's own scroll and selection on the same sheet.
              ...(sameSheet
                ? { selection: s.selection && (d.nodes?.[s.selection.id] || d.edges?.[s.selection.id] || d.frames?.[s.selection.id]) ? s.selection : null }
                : { view: d.view ?? BLANK_VIEW, selection: null, gathered: [], linking: null }),
            }),
          ),
        );
      } catch {
        /* unreadable: ignore */
      }
    }
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  usePlan.subscribe((s, prev) => {
    if (s.nodes === prev.nodes && s.edges === prev.edges && s.project === prev.project && s.sheetId === prev.sheetId) return;
    clearTimeout(timer);
    timer = setTimeout(touchCurrent, 400);
  });
}

/** Park the open sheet in its slot. Returns false if storage is full. */
function park(): boolean {
  const s = usePlan.getState();
  // A shared sheet being viewed isn't yours to keep: leaving it just drops it
  // (your own sheet is already parked under viewing.returnTo).
  if (s.viewing) return true;
  try {
    localStorage.setItem(slot(s.sheetId), JSON.stringify(currentData()));
    return true;
  } catch {
    window.dispatchEvent(new CustomEvent("blueprint-storage-full"));
    return false;
  }
}

/** Make a sheet the open one. True once it's safely saved as such, so its parked copy can go. */
function open(id: string, data: SheetData, viewing: { returnTo: string } | null = null): boolean {
  loadWithoutHistory(() =>
    usePlan.setState({
      viewing,
      sheetId: id,
      project: data.project,
      nodes: data.nodes,
      edges: data.edges,
      frames: data.frames ?? {},
      counters: { ...(Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<Kind, number>), ...data.counters },
      view: data.view ?? BLANK_VIEW,
      dismissed: data.dismissed ?? [],
      selection: null,
      gathered: [],
      linking: null,
    }),
  );
  return flushSave();
}

export function switchSheet(id: string): boolean {
  const s = usePlan.getState();
  if (id === s.sheetId) return true;
  const raw = localStorage.getItem(slot(id));
  if (!raw) return false;
  touchCurrent();
  if (!park()) return false;
  if (open(id, JSON.parse(raw) as SheetData)) localStorage.removeItem(slot(id));
  touchCurrent();
  return true;
}

/** Open a new sheet (blank, or with the given content). The current one is kept. */
export function newSheet(data?: SheetData): boolean {
  touchCurrent();
  if (!park()) return false;
  const id = newId();
  open(id, data ?? { project: "Untitled", nodes: {}, edges: {}, counters: {} as Record<Kind, number> });
  touchCurrent();
  return true;
}

export function duplicateSheet(id: string): boolean {
  const data: SheetData | null = id === usePlan.getState().sheetId ? currentData() : JSON.parse(localStorage.getItem(slot(id)) ?? "null");
  if (!data) return false;
  const copy = { ...data, project: `${data.project || "Untitled"} (copy)` };
  const nid = newId();
  try {
    localStorage.setItem(slot(nid), JSON.stringify(copy));
  } catch {
    window.dispatchEvent(new CustomEvent("blueprint-storage-full"));
    return false;
  }
  const at = index.findIndex((m) => m.id === id);
  index.splice(at + 1, 0, { id: nid, name: copy.project, cards: Object.keys(copy.nodes).length, updatedAt: Date.now(), review: nextReview(copy.nodes) });
  writeIndex();
  return true;
}

/** Every sheet in this browser, the open one included. */
export function allSheets(): SheetData[] {
  const s = usePlan.getState();
  const out: SheetData[] = [];
  for (const m of index) {
    if (m.id === s.sheetId) {
      if (!s.viewing) out.push(currentData());
      continue;
    }
    try {
      const raw = localStorage.getItem(slot(m.id));
      if (raw) out.push(JSON.parse(raw) as SheetData);
    } catch {
      /* one unreadable sheet shouldn't stop the rest */
    }
  }
  return out;
}

/** Every decision recorded on any sheet. */
export const allDecisions = (): Decision[] => allSheets().flatMap((s) => Object.values(s.nodes).flatMap((n) => (n.decision ? [n.decision] : [])));

/** Park sheets beside yours (from a backup). Ones you already have, unchanged, are skipped. */
export function addSheets(sheets: SheetData[]): { added: number; skipped: number } {
  const have = new Set(allSheets().map((s) => `${s.project}\n${contentKey(s)}`));
  let added = 0;
  let skipped = 0;
  for (const data of sheets) {
    if (!Object.keys(data.nodes).length || have.has(`${data.project}\n${contentKey(data)}`)) {
      skipped++;
      continue;
    }
    const id = newId();
    try {
      localStorage.setItem(slot(id), JSON.stringify(data));
    } catch {
      window.dispatchEvent(new CustomEvent("blueprint-storage-full"));
      break;
    }
    index.push({ id, name: sheetTitle(data.project, data.nodes), cards: Object.keys(data.nodes).length, updatedAt: Date.now(), review: nextReview(data.nodes) });
    added++;
  }
  writeIndex();
  maintainImages().catch(() => {}); // embedded pictures move to the image store
  return { added, skipped };
}

export function renameSheet(id: string, name: string) {
  if (id === usePlan.getState().sheetId) {
    usePlan.getState().setProject(name);
    return;
  }
  const raw = localStorage.getItem(slot(id));
  if (!raw) return;
  const data = JSON.parse(raw) as SheetData;
  data.project = name;
  try {
    localStorage.setItem(slot(id), JSON.stringify(data));
  } catch {
    return;
  }
  const m = index.find((x) => x.id === id);
  if (m) m.name = name;
  writeIndex();
}

/** Delete a sheet. Deleting the open one switches to the most recent other (or a blank). */
export function deleteSheet(id: string) {
  if (id === usePlan.getState().sheetId) {
    const other = index.filter((m) => m.id !== id).sort((a, b) => b.updatedAt - a.updatedAt)[0];
    const data: SheetData = other
      ? (JSON.parse(localStorage.getItem(slot(other.id)) ?? "null") as SheetData)
      : { project: "Untitled", nodes: {}, edges: {}, counters: {} as Record<Kind, number> };
    const target = other?.id ?? newId();
    if (open(target, data) && other) localStorage.removeItem(slot(other.id));
  } else {
    localStorage.removeItem(slot(id));
  }
  index = index.filter((m) => m.id !== id);
  touchCurrent();
}

export function useSheets(): SheetMeta[] {
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
    () => 0,
  );
  return [...index].sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Move any inline (data:) images on the open sheet into the image store.
 * Patches only image fields, only if the same sheet is still open, and never as an
 * undo step — safe to run while the user keeps working.
 */
export async function internOpenSheet() {
  const sheetId = usePlan.getState().sheetId;
  const moved = await internImages(usePlan.getState().nodes);
  if (!moved || usePlan.getState().sheetId !== sheetId) return;
  loadWithoutHistory(() =>
    usePlan.setState((s) => {
      const nodes = { ...s.nodes };
      for (const [id, n] of Object.entries(moved)) {
        // Only replace an image that's still the same inline one we converted.
        if (nodes[id] && nodes[id].image?.startsWith("data:") && n.image !== nodes[id].image) nodes[id] = { ...nodes[id], image: n.image };
      }
      return { nodes };
    }),
  );
}

/**
 * Housekeeping, run once after startup:
 * 1. move inline (data:) images on every sheet into the image store, shrinking the sheets;
 * 2. delete stored images that nothing refers to any more.
 */
export async function maintainImages() {
  // Snapshot the candidates first: anything stored after this line is never deleted.
  const candidates = await listStoredRefs();

  await internOpenSheet();
  for (const m of index) {
    if (m.id === usePlan.getState().sheetId) continue;
    const raw = localStorage.getItem(slot(m.id));
    if (!raw) continue;
    const data = JSON.parse(raw) as SheetData;
    const moved = await internImages(data.nodes);
    if (moved) {
      data.nodes = moved;
      try {
        localStorage.setItem(slot(m.id), JSON.stringify(data));
      } catch {
        /* keep the old copy */
      }
    }
  }

  // Everything that could still show an image: every sheet (re-read now), and undo history.
  const inUse = new Set<string>(historyImageRefs());
  const note = (nodes: Record<string, PlanNode>) => Object.values(nodes).forEach((n) => n.image && inUse.add(n.image));
  note(usePlan.getState().nodes);
  for (const m of index) {
    const raw = localStorage.getItem(slot(m.id));
    if (raw) note((JSON.parse(raw) as SheetData).nodes);
  }
  const s = usePlan.getState();
  if (s.viewing) {
    const raw = localStorage.getItem(slot(s.viewing.returnTo));
    if (raw) note((JSON.parse(raw) as SheetData).nodes);
  }
  return collectGarbage(candidates, inUse);
}

// ── Viewing a shared link ──

/** Show a shared sheet read-only. Your open sheet is parked and comes back on close. */
export function enterViewer(data: SheetData): boolean {
  const s = usePlan.getState();
  if (s.viewing) {
    open(s.sheetId, data, s.viewing); // already viewing: just swap the content
    return true;
  }
  // An empty, untitled sheet (e.g. a first visit straight to a link) isn't worth keeping.
  // Anything you named or framed is, even with no cards yet.
  const untouched = !Object.keys(s.nodes).length && !Object.keys(s.frames).length && (!s.project || s.project === "Untitled");
  if (untouched) {
    index = index.filter((m) => m.id !== s.sheetId);
    writeIndex();
    open(`view-${newId()}`, data, { returnTo: "" });
    return true;
  }
  touchCurrent();
  if (!park()) return false;
  open(`view-${newId()}`, data, { returnTo: s.sheetId });
  return true;
}

/** Leave the shared sheet and reopen what you had before. */
export function exitViewer() {
  const s = usePlan.getState();
  if (!s.viewing) return;
  const back = s.viewing.returnTo;
  const raw = localStorage.getItem(slot(back));
  const data: SheetData = raw ? JSON.parse(raw) : { project: "Untitled", nodes: {}, edges: {}, counters: {} as Record<Kind, number> };
  if (open(raw ? back : newId(), data) && raw) localStorage.removeItem(slot(back));
  touchCurrent();
}

/** Keep the shared sheet: it becomes one of your own sheets (your previous one stays in the list). */
export function keepSharedCopy(): "saved" | "already" {
  const s = usePlan.getState();
  if (!s.viewing) return "saved";
  // Saved this exact sheet before (same name and the same content)? Open that copy instead of
  // making a duplicate. If your copy has been edited since, it's different: save a new one.
  const same = findSheetByName(s.project);
  const raw = same ? localStorage.getItem(slot(same.id)) : null;
  if (same && raw && contentKey(JSON.parse(raw) as SheetData) === contentKey(s)) {
    // The shared sheet was never parked, and the sheet you came from is safe in its slot.
    switchSheet(same.id);
    return "already";
  }
  usePlan.setState({ viewing: null, sheetId: newId(), project: s.project });
  touchCurrent();
  return "saved";
}

/** What a sheet says (cards and links), ignoring where it's scrolled to. */
function contentKey(d: Pick<SheetData, "nodes" | "edges">): string {
  const cards = Object.values(d.nodes)
    .map((n) => `${n.ref}|${n.kind}|${n.title}|${n.body}|${n.confidence ?? ""}|${n.status}`)
    .sort();
  const links = Object.values(d.edges)
    .map((e) => `${d.nodes[e.from]?.ref}>${d.nodes[e.to]?.ref}:${e.rel ?? ""}:${e.strength ?? ""}`)
    .sort();
  return JSON.stringify([cards, links]);
}

/** A sheet of yours with this exact name, if any (most recent first). */
export function findSheetByName(name: string): SheetMeta | undefined {
  return [...index].sort((a, b) => b.updatedAt - a.updatedAt).find((m) => m.name === name);
}
