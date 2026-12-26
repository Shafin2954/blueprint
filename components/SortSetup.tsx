"use client";

import { useEffect, useRef, useState } from "react";
import { useHasKey } from "@/lib/ai";
import { cancelDownload, chooseSorter, downloadSorter, removeSorter, SORTER_MB, useSorter } from "@/lib/sorter";
import { AiSetup } from "./AiSetup";

/** Choosing where notes get sorted: on this device, or online with your own key. */
export function SortSetup({ onDone }: { onDone: (via: "device" | "online") => void }) {
  const sorter = useSorter();
  const hasKey = useHasKey();
  const [error, setError] = useState("");
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const sortHere = async () => {
    setError("");
    try {
      if (!(await downloadSorter())) return;
      chooseSorter(true);
      if (here.current) onDone("device");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const online = () => {
    chooseSorter(false);
    onDone("online");
  };
  const percent = Math.round(sorter.done * 100);

  return (
    <div className="my-2 grid gap-2 text-[11px] leading-relaxed text-[var(--ink-dim)]">
      <section aria-label="On this device" className="rounded-sm border border-[var(--line)] p-3">
        <h3 className="text-[12px] text-[var(--ink)]">On this device</h3>
        <p>
          Free and private: your notes never leave this browser, and it works offline after one {SORTER_MB} MB download. English
          only. It names each line, right about two times in three; links come from your indenting.
        </p>
        {sorter.status === "loading" ? (
          <div className="mt-2 flex items-center gap-2">
            <progress aria-label="Download" value={percent} max={100} className="h-1.5 flex-1 accent-[var(--milestone)]" />
            <span className="bp-mono">{percent}%</span>
            <button onClick={cancelDownload} className="bp-tool px-2 py-0.5">Cancel</button>
          </div>
        ) : (
          <div className="mt-2 flex gap-2">
            <button disabled={sorter.status === "unknown"} onClick={() => void sortHere()} className="bp-btn bp-btn-primary text-[11px]">
              {sorter.status === "ready" ? "Sort on this device" : `Download and sort (${SORTER_MB} MB)`}
            </button>
            {sorter.status === "ready" && <button onClick={() => void removeSorter()} className="bp-tool px-2 py-0.5">Remove download</button>}
          </div>
        )}
        {error && <p role="alert" className="mt-1.5 text-[var(--warn)]">{error}</p>}
      </section>
      <section aria-label="Online, with your own key" className="rounded-sm border border-[var(--line)] p-3">
        <h3 className="text-[12px] text-[var(--ink)]">Online, with your own key</h3>
        <p>More accurate, and works out which line is about which.</p>
        {hasKey ? (
          <button onClick={online} className="bp-btn mt-2 text-[11px]">Sort online</button>
        ) : (
          <details>
            <summary className="mt-1 cursor-pointer text-[var(--milestone)]">Add a key</summary>
            <AiSetup sends="the notes in this box" onDone={online} />
          </details>
        )}
      </section>
    </div>
  );
}
