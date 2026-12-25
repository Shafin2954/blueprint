"use client";

/** One file with every sheet in it, images included, and a nudge when that hasn't happened in a while. */
import { embedImages } from "./images";
import { toast } from "./history";
import { addSheets, allSheets, type SheetData } from "./sheets";

const LAST = "blueprint-last-backup";
const NUDGED = "blueprint-backup-nudge";
const DAY = 86_400_000;

const read = (k: string) => {
  try {
    return Number(localStorage.getItem(k)) || 0;
  } catch {
    return 0;
  }
};
const write = (k: string, v: number) => {
  try {
    localStorage.setItem(k, String(v));
  } catch {}
};

export const lastBackup = () => read(LAST);

export function download(name: string, data: unknown) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  a.download = name;
  a.click();
  // Not straight away: some browsers are still reading the file when click() returns.
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export async function backupAll(): Promise<number> {
  const sheets: SheetData[] = [];
  for (const s of allSheets()) sheets.push({ ...s, nodes: await embedImages(s.nodes) });
  download(`blueprint-backup-${new Date().toISOString().slice(0, 10)}.json`, { blueprint: "backup", version: 1, sheets });
  write(LAST, Date.now());
  return sheets.length;
}

const isSheet = (d: unknown): d is SheetData => {
  const s = d as SheetData | null;
  return !!s && typeof s === "object" && !!s.nodes && typeof s.nodes === "object" && !!s.edges && typeof s.edges === "object";
};

/** The sheets in a file made by "Back up all sheets", or null if it isn't one. */
export function backupSheets(d: unknown): SheetData[] | null {
  const b = d as { blueprint?: string; sheets?: unknown } | null;
  return b?.blueprint === "backup" && Array.isArray(b.sheets) ? b.sheets.filter(isSheet) : null;
}

/** Bring back every sheet from a backup, beside the ones you have. Nothing is overwritten. */
export function restoreBackup(sheets: SheetData[]) {
  const { added, skipped } = addSheets(sheets);
  const s = (n: number) => `${n} sheet${n === 1 ? "" : "s"}`;
  toast(
    added + skipped < sheets.length
      ? `Added ${s(added)}, then the browser's storage filled up — ${s(sheets.length - added - skipped)} left out.`
      : `Added ${s(added)}${skipped ? `; ${skipped} you already have ${skipped === 1 ? "was" : "were"} skipped` : ""} — see Sheets`,
  );
}

/** At most weekly: if there's real work here and no recent backup, say so once. */
export function nudgeBackup(cards: number) {
  const now = Date.now();
  if (cards < 15 || now - lastBackup() < 14 * DAY || now - read(NUDGED) < 7 * DAY) return;
  write(NUDGED, now);
  toast(`Your sheets exist only in this browser${lastBackup() ? "" : " and have never been backed up"} — Sheets → Back up all saves a copy.`);
}
