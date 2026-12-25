"use client";

import { useState } from "react";
import { DEFAULT_MODEL, getModel, setKey, setModel } from "@/lib/ai";

/** Adding your own AI key, shown the first time you press an AI button. */
export function AiSetup({ sends, onDone }: { sends: string; onDone: () => void }) {
  const [key, setDraft] = useState("");
  const [model, setM] = useState(getModel);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!key.trim()) return;
        setModel(model);
        setKey(key);
        onDone();
      }}
      className="my-2 rounded-sm border border-[var(--line)] p-3 text-[11px] leading-relaxed text-[var(--ink-dim)]"
    >
      <p>
        Uses your own key from{" "}
        <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer" className="text-[var(--milestone)] underline">OpenRouter</a>{" "}
        (set a small spending limit on it). Pressing the button sends {sends} to OpenRouter and the model you choose; nothing is
        ever sent on its own. The key is forgotten when you close this tab.
      </p>
      <input
        type="password"
        autoComplete="off"
        spellCheck={false}
        value={key}
        onChange={(e) => setDraft(e.target.value)}
        aria-label="OpenRouter key"
        placeholder="sk-or-…"
        className="bp-input bp-mono mt-2 w-full px-2 py-1.5 text-[12px]"
      />
      <details className="mt-1.5">
        <summary className="cursor-pointer text-[var(--ink-faint)] hover:text-[var(--ink)]">Model</summary>
        <input
          value={model}
          onChange={(e) => setM(e.target.value)}
          aria-label="Model"
          placeholder={DEFAULT_MODEL}
          spellCheck={false}
          className="bp-input bp-mono mt-1 w-full px-2 py-1 text-[11px]"
        />
      </details>
      <button disabled={!key.trim()} className="bp-btn bp-btn-primary mt-2 text-[11px] disabled:opacity-40">Use this key</button>
    </form>
  );
}

AiSetup.Forget = function Forget() {
  return <button onClick={() => setKey("")} className="underline hover:text-[var(--ink)]">Change key</button>;
};
