# CLI AI Website Cloner

> A conversational, terminal-based AI agent that clones a Scaler-Academy-style ed-tech landing page from natural-language instructions — built in Node.js, powered by OpenAI (or Anthropic), with a real multi-step **agent loop**.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   AI WEBSITE AGENT  ·  Conversational Code Cloner
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

you ▸ clone the scaler academy homepage

▌ Iteration 1  ·  Think → Plan → Execute → Observe
  → Thinking & planning…
  · thought: User wants a fresh Scaler-style landing page clone.
  i goal:    Generate a complete responsive ed-tech landing page.

  i Plan has 4 step(s):
       1. [generate_html] Generate the full index.html scaffold.
       2. [generate_css]  Generate styles.css with modern responsive design.
       3. [generate_js]   Generate script.js with scroll/nav/reveal interactions.
       4. [validate]      Verify output files are present and well-formed.

  → Step 1/4: Generate the full index.html scaffold.
  ✓ Wrote index.html (8,142 bytes)
  → Step 2/4: Generate styles.css with modern responsive design.
  ✓ Wrote styles.css (12,408 bytes)
  → Step 3/4: Generate script.js with scroll/nav/reveal interactions.
  ✓ Wrote script.js (2,316 bytes)
  → Step 4/4: Verify output files are present and well-formed.
  ✓ Structural validation passed.

▌ Done
  ✓ Task complete. Files written to: output/index.html, output/styles.css, output/script.js
  i Run `npm run preview` to view the site in your browser.
```

---

## Project overview

This project implements a **CLI agent** in the spirit of Cursor / Windsurf terminal agents.
It accepts natural-language instructions, **thinks** about them, **plans** a sequence of actions,
**executes** those actions iteratively, **observes** the results, **updates its memory**, and
keeps looping until the task is complete.

The output is a real, polished, responsive landing page — `index.html`, `styles.css`, `script.js` —
written to the `output/` folder and openable in any browser.

The default target is a clone of the [Scaler Academy](https://www.scaler.com) landing page, but
because all generation is LLM-driven, the agent happily takes follow-up instructions like
*"make the hero more modern"*, *"add a testimonials section"*, or *"change the palette to dark
blue and gold"* in the same session.

---

## Features

- **Real agent loop** — `think → plan → execute → observe → update memory → re-evaluate`.
- **Conversational REPL** — keeps talking until you type `/exit`. Memory of prior turns informs the next plan.
- **Modular architecture** — reasoning, execution, generation, memory, and IO are each in their own module.
- **LLM-driven generation** — HTML, CSS, and JS are generated from prompts; nothing is hard-coded into the main script.
- **Provider-agnostic** — choose OpenAI or Anthropic via env var.
- **Graceful fallbacks** — if the API is unreachable or returns garbage, a hand-written, production-quality template ships instead, so the demo always works.
- **Polished terminal UX** — banner, coloured logs, spinners, step-by-step progress, slash commands.
- **Built-in preview server** — `npm run preview` opens the generated site at `http://localhost:4173/`.
- **Robust error handling** — invalid keys, API failures, empty prompts, and malformed model output are all handled cleanly.

---

## Agent workflow

The agent loop, implemented in [`src/agent/loop.js`](src/agent/loop.js):

```
                ┌──────────────────────────────────────┐
                │         User instruction             │
                └──────────────────────────────────────┘
                                │
                                ▼
           ┌──────────────────────────────────────────────┐
           │ 1. THINK + PLAN  (agent/planner.js)          │
           │   • LLM produces a JSON plan: thought,        │
           │     goal, ordered steps                       │
           └──────────────────────────────────────────────┘
                                │
                                ▼
           ┌──────────────────────────────────────────────┐
           │ 2. EXECUTE EACH STEP  (agent/executor.js)    │
           │   • generate_html   → htmlGenerator (LLM)     │
           │   • generate_css    → cssGenerator  (LLM)     │
           │   • generate_js     → jsGenerator   (LLM)     │
           │   • modify_section  → patch one block         │
           │   • validate        → structural check        │
           └──────────────────────────────────────────────┘
                                │
                                ▼
           ┌──────────────────────────────────────────────┐
           │ 3. OBSERVE  → file written? bytes? fallback? │
           └──────────────────────────────────────────────┘
                                │
                                ▼
           ┌──────────────────────────────────────────────┐
           │ 4. UPDATE MEMORY  (agent/memory.js)          │
           │   • action log + observations                 │
           │   • plan history                              │
           │   • full conversation                         │
           └──────────────────────────────────────────────┘
                                │
                                ▼
                      Validation passed?
                       ┌──────┴──────┐
                       no            yes
                       │              │
                       └─▶ re-plan    └─▶ DONE
                       (max N iterations)
```

Each iteration of the inner agent loop is logged in the terminal. Each user message starts a
fresh agent loop; conversation memory persists across loops within a single session so
follow-up instructions know what was built before.

---

## Setup instructions

### 1. Prerequisites

- **Node.js ≥ 18** (`node -v` to check)
- An **OpenAI API key** (or an Anthropic key)

### 2. Clone & install

```bash
git clone <your-fork-url>
cd "CLI AI Website Cloner"
npm install
```

### 3. Configure your environment

Copy the example file and add your key:

```bash
cp .env.example .env
```

Then open `.env` and set:

```dotenv
OPENAI_API_KEY=sk-proj-...your-real-key...
AI_PROVIDER=openai
AI_MODEL=gpt-4o-mini
OUTPUT_DIR=output
MAX_AGENT_ITERATIONS=8
AI_TEMPERATURE=0.4
```

> **Never commit your `.env`** — it's already listed in `.gitignore`.

### Environment variables

| Variable                | Required | Default        | Description                                        |
| ----------------------- | -------- | -------------- | -------------------------------------------------- |
| `OPENAI_API_KEY`        | yes\*    | —              | OpenAI key (\*required if `AI_PROVIDER=openai`).   |
| `ANTHROPIC_API_KEY`     | yes\*    | —              | Anthropic key (\*required if `AI_PROVIDER=anthropic`). |
| `AI_PROVIDER`           | no       | `openai`       | `openai` or `anthropic`.                           |
| `AI_MODEL`              | no       | `gpt-4o-mini`  | Model id for the chosen provider.                  |
| `OUTPUT_DIR`            | no       | `output`       | Where generated files are written.                 |
| `MAX_AGENT_ITERATIONS`  | no       | `8`            | Hard cap on the inner agent loop.                  |
| `AI_TEMPERATURE`        | no       | `0.4`          | Sampling temperature for code generation.          |
| `PREVIEW_PORT`          | no       | `4173`         | Port for `npm run preview`.                        |

> The agent works **even without an API key** — it will print a warning and use the bundled
> fallback templates so you can still see the full pipeline run end-to-end.

---

## Usage

### Start the agent

```bash
npm start
```

You'll get an interactive prompt. Type instructions in plain English:

```text
you ▸ clone the scaler academy homepage
you ▸ make the hero section more modern
you ▸ add a testimonials section with 4 cards
you ▸ change the palette to dark blue and gold
you ▸ regenerate the footer with social media links
```

### Slash commands

| Command     | What it does                                          |
| ----------- | ----------------------------------------------------- |
| `/help`     | Print all commands and usage examples.                |
| `/history`  | Print the entire conversation so far.                 |
| `/status`   | Show iteration count and the contents of `output/`.   |
| `/clear`    | Forget the conversation (keeps generated files).      |
| `/reset`    | Forget conversation **and** delete `output/`.         |
| `/preview`  | Hint how to launch the preview server.                |
| `/exit`     | Quit the REPL.                                        |

### Preview the generated site

In a second terminal (or after `/exit`):

```bash
npm run preview
```

This boots a tiny zero-dependency static server at **http://localhost:4173/** and tries to
open your default browser.

### Other scripts

| Script              | What it does                              |
| ------------------- | ----------------------------------------- |
| `npm start`         | Launch the conversational agent.          |
| `npm run dev`       | Same as `npm start` (alias).              |
| `npm run preview`   | Serve `output/` at `localhost:4173`.      |
| `npm run clean`     | Delete the `output/` folder.              |

---

## Project structure

```
project-root/
├── src/
│   ├── index.js                          # CLI entry point + REPL
│   │
│   ├── agent/
│   │   ├── aiClient.js                   # Provider-agnostic LLM client
│   │   ├── memory.js                     # Conversation + action memory
│   │   ├── planner.js                    # Asks the LLM for a JSON plan
│   │   ├── executor.js                   # Runs one step at a time
│   │   └── loop.js                       # The agent loop (think→plan→execute→observe)
│   │
│   ├── generators/
│   │   ├── htmlGenerator.js              # LLM-driven HTML generation
│   │   ├── cssGenerator.js               # LLM-driven CSS generation
│   │   ├── jsGenerator.js                # LLM-driven JS generation
│   │   └── fallbacks/
│   │       ├── html.fallback.js          # Safety-net markup
│   │       ├── css.fallback.js           # Safety-net stylesheet
│   │       └── js.fallback.js            # Safety-net JS
│   │
│   └── utils/
│       ├── logger.js                     # Coloured terminal output
│       ├── fileUtils.js                  # fs/promises helpers
│       ├── prompts.js                    # All LLM prompt templates
│       └── preview.js                    # Tiny static server (npm run preview)
│
├── output/                                # Generated site lives here
│   ├── index.html
│   ├── styles.css
│   └── script.js
│
├── .env                                  # Your secrets (gitignored)
├── .env.example                          # Template
├── .gitignore
├── package.json
└── README.md
```

---

## Architecture explained

### Three layers of separation

1. **Reasoning layer** — `agent/planner.js` is the only place that asks the LLM
   *"what should we do next?"*. It returns a structured JSON plan.
2. **Execution layer** — `agent/executor.js` is dumb on purpose. It just dispatches
   plan steps to handlers and writes files.
3. **Generation layer** — each `generators/*Generator.js` knows the prompt format
   for one asset type and produces clean, parsed output. Each one has a fallback
   so the agent never produces a broken site.

### Memory model

`AgentMemory` holds three things:

- **conversation** — every user/agent turn in the session.
- **actions** — every executed step + its observation (file size, fallback?, etc.).
- **lastPlan** — the most recent JSON plan from the planner.

Memory is in-memory only — the source of truth for "the website" is the actual
files in `output/`, which the planner re-reads at the start of each iteration.

### Conversation vs agent loops

There are two nested loops:

- **Outer loop** — the conversational REPL (`src/index.js`). One iteration = one user message.
- **Inner loop** — the agent loop (`src/agent/loop.js`). One iteration = one round of
  think → plan → execute → observe. Capped by `MAX_AGENT_ITERATIONS`.

This separation is what makes the agent feel both *iterative* (it self-corrects) and
*conversational* (you can keep refining).

---

## Example commands

```text
# Build the site
clone scaler academy homepage

# Iterate — the agent uses memory of what's already there
make the hero section more modern with a bolder gradient
the footer feels cluttered, redo it with just three columns
add a "frequently asked questions" section after testimonials
swap the colour palette to a dark navy + gold accent
regenerate the css to use a more rounded, friendly aesthetic

# Inspect
/status
/history

# Start fresh
/reset
```

---

## Screenshots

> Add real screenshots after you run the agent. Suggested shots:
>
> - `screenshots/cli.png` — the agent loop running in the terminal.
> - `screenshots/site-desktop.png` — the generated landing page on desktop.
> - `screenshots/site-mobile.png` — the generated landing page on mobile.

```
docs/
└── screenshots/
    ├── cli.png
    ├── site-desktop.png
    └── site-mobile.png
```

---

## Future improvements

- **Tool-use mode** — let the planner emit fine-grained tool calls (read_file, write_file, run_test) instead of pre-typed step kinds.
- **Persistent memory** — write conversation/action logs to disk (`.cache/sessions/<id>.jsonl`) so you can resume a session later.
- **Multi-page sites** — extend planner/executor to scaffold multiple HTML pages with shared CSS/JS.
- **Live diff preview** — watch `output/` and hot-reload the preview server.
- **Self-critique step** — after generation, the agent could load the HTML in a headless browser, screenshot it, and ask the LLM to critique the result before stopping.
- **Image generation** — integrate an image API for hero illustrations and avatars.
- **Lighthouse score** — add an automated accessibility / performance check as a `validate` step.
- **Plugin system** — allow other generator types (e.g. React component, Tailwind config, Astro page).

---

## Troubleshooting

| Symptom                                                  | Likely cause / fix                                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------- |
| `OPENAI_API_KEY is missing or still set to the placeholder` | Edit `.env` with a real key, then restart `npm start`.            |
| Agent uses fallback templates every iteration             | API key invalid, no internet, or model name unknown — check `.env`. |
| Preview shows 404                                         | Run the agent once first so `output/index.html` exists.             |
| `inquirer` is unhappy on Windows PowerShell              | Use Windows Terminal or Git Bash; legacy `cmd.exe` has TTY quirks.  |

---

## License

MIT — generated as part of an AI-engineering assignment.
This project is **not affiliated with Scaler Academy**; the cloned page is a learning artefact.
# CLI-websiteAgent-genAI
