# Blueprint

**Live:** https://shafin2954.github.io/blueprint/

![Blueprint](public/screenshot.png)

An idea-to-action planner drawn on blueprint paper. Ideas go in on the left, goals sit on the right, and the plan always tells you the next small move.

```
SPARK ─► GOAL ─► MILESTONE ─► STEP (todo → doing → done)
           ▲          ▲
     SNIPPET / RISK feed in as raw material and counter-moves
```

A place for your own brain to play. It works fully offline and nothing leaves your browser. Optional AI can sort your notes, on your device or with your own key, and ask what you're missing; it never writes your thoughts for you. Use it to unravel an idea, work through a big question ("does God exist?"), solve a mystery from the clues you've found, or plan a project.

## What it does

**Write first, sort later.** Press **Write** and type the way you think — one thought per line, indented under what it's about:

```
Should I move to Berlin?
  Move (60%)
    because rent is cheaper
    but deposits are huge
  Stay
    because my friends are here
  ? can I keep my job remotely
```

Plain words do the sorting — *because* is a reason for, *but* a reason against, *so* a conclusion, *?* a question (lines under a question are its answers), *why:* a cause, *todo:* a step, *(80%)* how sure, *!* matters a lot, *!!* a dealbreaker. A line like *I keep missing deadlines* with lines under it is read as a problem and its causes (or fixes, for lines like *block my phone after 9*). You never need to know the type names: tap a type and pick from plain words (*Something's wrong*, *Why it happens*, *Something I could do*…). It all happens with a live preview that shows what each line becomes before anything is added. Or press **Start → Think it through** and answer a few plain questions (make a decision, find out why something goes wrong, plan, check if something is true); your answers become the notes.

**Type instead of click (desktop).** Press **/** and type into the command bar: `/evidence Rent is cheaper, conf: 70, from: Zillow, for: C-01`, `/claim Move, answers: Q-01`, `/step Book a week there, after: last, status: doing`, `/link E-01 C-02 contradicts`. A preview shows what Enter will do; cards are placed by what they link to.

**Think loosely.** Lines with no markers become plain thoughts — Write (or **D**) doubles as a brain dump. Double-click the paper for a single thought.

**Collect what you've found.** *Evidence* cards hold what you found or observed. Attach a picture (button, paste, or drop it on the paper) or a source link. Dropping a link onto the paper makes an evidence card for it.

**Say what you think, and how sure you are.** *Claims* are things you think might be true; *assumptions* are things you're taking for granted. Each has a "how sure am I?" slider.

**Put it together.** Link evidence to claims as **supports** or **contradicts**, and mark a link **weak** (×0.5), **strong** (×1.5) or **decisive** (×3). Each card shows a for/against bar: every linked card adds its confidence × the link's strength to that side. Shift-click several cards and hit **Combine → conclusion** to deduce what they mean together.

**Compare rival answers.** Link several claims into a *Question* and the *Big picture* tab ranks them by the weight of evidence. Your own confidence is shown beside each one, so you can see where they disagree. For a decision, say how much each reason *matters* (not just how sure you are of it): an option with a dealbreaker against it goes last, however many small pluses it has.

**Look back.** Save what you decided, how sure you were and when to check. Blueprint asks how it went, and over time shows whether you're surer than things turn out.

**Catch plot holes.** The checker only looks at how cards connect and how sure you said you are, never at what the words mean:

| Reasoning | Planning |
|---|---|
| **A leap**: a conclusion with nothing under it | **A wish, not a plan**: a goal with no steps |
| **More sure than your reasons** | **Untested assumption** (one click adds a test step) |
| **Belief vs. evidence**: you're sure, but the weight says otherwise | **That's not a 30-minute step** (one click splits it) |
| **Inconvenient evidence** cutting against a strong belief | **No "why" on record** |
| **Built only on beliefs**: no evidence anywhere underneath | Steps leading nowhere, risks without a counter-move |
| **Hangs on one thread**, **holding both sides**, **sure of rival answers**, evidence with no source | Floating cards, open questions |

**Group and tidy.** Draw a **frame** around related cards ("Suspects", "Money"); drag its label to move the group. **Tidy** lays the sheet out left to right by how cards connect.

**Plan.** *Next* shows the steps you can start right now; goal progress is worked out from the steps feeding it.

**Generate.** Offline prompts to push your own thinking: creative lenses (shrink, invert, collide, constrain…) and AI-era angles (new scarcity, trust, glue work, tools for agents…).

## Help

Press **?** (or the ? button) for a searchable guide to every card, link, plot-hole check and tool, each with a short explanation and a mini diagram. The **?** on any plot-hole flag opens that check's entry.

**Start** (shown on an empty sheet) offers a way in: three worked examples (a mystery, a decision, a project plan), a step-by-step **tour** of the mystery, and fill-in **templates** (weigh a decision, solve a mystery, test a belief, plan a project) whose `[placeholders]` you replace in your own words. If your sheet has cards, it opens as a new sheet instead.

## Share

**Share a link:** *Share → Create link* packs the whole sheet into the link itself (after the `#`, which browsers never send to a server — nothing is uploaded). Whoever opens it sees it read-only and can save their own copy. Images are left out.

### Share with AI (outside the app)

**Share with AI** turns the board into a Markdown file: every card with its confidence and source, every link, how the weights add up, and the flags already raised, with a consistency-check request on top. Copy it or download the `.md`, then paste it into any assistant for a second opinion on whether your thinking holds together. Images aren't included.

## AI (optional)

Off until you turn it on. "Sort this for me" in Write can run in two places:

- **On this device:** one 38 MB download, then free, private and offline. It names each line and marks the ones it isn't sure about. English only, right about two times in three, and it doesn't work out links; those come from your indenting. How it was made: [tools/sorter](tools/sorter/README.md).
- **Online, with your own key:** more accurate, and suggests links too.

### With your own key

Off until you add an [OpenRouter](https://openrouter.ai) key. Then:

- **Sort this for me** (in Write) suggests a type and links for each line, with a short reason. Types you picked and lines you indented are never overridden, and nothing is added until you press Add.
- **What am I missing?** (under Plot holes) reads the sheet and comes back only with questions.

Pressing a button sends those notes, or the sheet's cards without pictures, to OpenRouter and the model you chose; nothing is sent on its own. The key is kept for the tab's session only, because sites on the same `github.io` address share storage. Put a small spending limit on it. A content security policy stops the page from talking to anywhere but itself and OpenRouter.

## Install

Blueprint is an installable web app: on a phone use **Share → Add to Home Screen** (iPhone) or **⋮ → Install app** (Android); on desktop, the install icon in the address bar. It then opens full-screen and works offline.

## Safety

- **Undo / redo everything** with ↶ ↷ or Ctrl/⌘+Z, Ctrl/⌘+Shift+Z. Deleting shows a toast with an Undo button.
- **Keyboard only:** arrows move between cards, Enter edits, L links, N adds the next card, Space/C gather and combine, F frames. Screen readers announce the selected card.
- **Images** are stored in the browser's IndexedDB (plenty of room), separate from the sheets; Export embeds them so a backup file is complete.
- **Sheets:** keep as many boards as you like (new, open, rename, duplicate, delete). They save automatically in this browser; **Export** saves one; **Sheets → Back up all** saves everything in one file, and Import brings it back.

## Run

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # unit tests for the graph, weighing, plot-hole checks and export
npm run test:e2e # browser tests (after a build)
npm run build    # static site in ./out
```

## Deploy

It's a fully static site (no server; the only key is one you may add yourself), so any static host works.

**GitHub Pages:** push to a **public** repo's `main` branch, then in *Settings → Pages* set **Source: GitHub Actions**. The included workflow (`.github/workflows/pages.yml`) tests, builds with the right base path, and publishes to `https://<user>.github.io/<repo>/` on every push.

**Netlify / Vercel / Cloudflare Pages:** build command `npm run build`, publish directory `out` (see `netlify.toml`).

## License

MIT — see [LICENSE](LICENSE).
