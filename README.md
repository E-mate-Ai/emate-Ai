<div align="center">

<a href="https://emate.live"><img src="./public/android-chrome-192x192.png" width="76" height="76" alt="e-Mate AI" /></a>

# e-Mate AI

**Turn your notes into flashcards, practice quizzes and a study plan.**

[Open e-Mate ↗](https://emate.live) &nbsp; · &nbsp; [Product tour](#product-tour) &nbsp; · &nbsp; [Run locally](#run-locally) &nbsp; · &nbsp; [Contact](https://emate.live/contact)

</div>

[![The e-Mate flashcard workspace with a sample deck, topic input and PDF upload](./docs/screenshots/flashcards.png)](./docs/screenshots/flashcards.png)

## Product tour

Start with a question, a PDF or a chapter of notes. Use **Sprint** for a quick explanation or **Deep Dive** to work through a difficult concept. Save sources in a subject notebook so you can return to them during revision.

<details>
<summary><strong>Explore the chat workspace</strong> · Light and dark themes</summary>

<p align="center">
  <a href="./docs/screenshots/chat-light.png"><img src="./docs/screenshots/chat-light.png" width="49%" alt="Light theme with suggested study prompts and the notebook sidebar" /></a>
  <a href="./docs/screenshots/chat-dark.png"><img src="./docs/screenshots/chat-dark.png" width="49%" alt="Dark theme with Sprint, Flashcards, Exam Prep and Deep Dive shortcuts" /></a>
</p>

</details>

### From one question to a revision plan

The same optics lesson appears in both views. Answer a question about refraction in chat, then open the planner to see what to practice next.

| **01 &nbsp; Practice in chat** | **02 &nbsp; Plan your review** |
| :--- | :--- |
| [![A multiple-choice question about light entering glass at a 45-degree angle](./docs/screenshots/optics-quiz.png)](./docs/screenshots/optics-quiz.png) | [![The two-day optics plan with scheduled study sessions and progress tracking](./docs/screenshots/study-planner.png)](./docs/screenshots/study-planner.png) |
| Check your answer and read the explanation. Rate your flashcards to flag difficult concepts. | Follow daily tasks, track your progress and revisit topics you missed. |

<sub>Captured from the local app with sample study data. Select any screenshot to view it at full size.</sub>

## Try the study agent

> [!NOTE]
> The combined study workflow shown here is available in this checkout and has not yet been deployed to [emate.live](https://emate.live).

Attach your optics notes and try this request.

> /agent Create a two-day study plan, a quiz and flashcards on reflection and refraction. Export a PDF.

Take the quiz in chat, open the deck in **Flashcards** and download the PDF from the **Library**. If you already have an active plan, e-Mate keeps it and displays the new schedule in chat.

| Command | Example | Purpose |
| --- | --- | --- |
| `/agent` | `/agent Make a quiz and flashcards on cell division` | Create several study materials in one request. |
| `/verify` | `/verify Does light slow down in glass?` | Ask for a second review of a claim or a previous answer. |
| `/web` | `/web Find the latest SAT test dates` | Search public sources when Brave Search is configured. |

The agent checks question counts, answer choices and quoted passages. It also requests a second model review. If the review is unavailable, the draft is marked unverified. A matching quote confirms the words appear in a source. Check the original passage before relying on the conclusion.

**Exports** include PDF, Word (.docx), PowerPoint (.pptx), Excel XML (.xls), CSV and Markdown. Files in the Library are stored in the current browser. Download a copy before clearing site data or switching devices.

## Run locally

Use **Node.js 22** and npm. You’ll need a development Supabase project and an OpenRouter key for AI responses.

### 1. Install dependencies

```bash
git clone https://github.com/E-mate-Ai/emate-Ai.git
cd emate-Ai
npm ci --legacy-peer-deps
cp .env.example .env.local
```

### 2. Configure the workspace

Apply the [Supabase migrations](./supabase/migrations) in filename order to your development project. The migrations set up profiles, notebooks, chat history, document search and flashcard progress.

Edit `.env.local` and replace the example values below. Leave unused optional keys empty.

```dotenv
NEXT_PUBLIC_APP_URL=http://localhost:4028
NEXT_PUBLIC_SITE_URL=http://localhost:4028
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
OPENROUTER_API_KEY=your-openrouter-key
```

Keep provider credentials and the Supabase service role key on the server. Never put them in a `NEXT_PUBLIC_` variable or commit `.env.local`.

### 3. Start the app

```bash
npm run dev
```

Open [localhost:4028](http://localhost:4028) and start a guest session. To check the full workflow, try the optics example above and open the generated PDF.

<details>
<summary><strong>Optional integrations</strong></summary>

| Setting | Enables |
| --- | --- |
| `OPENROUTER_SERVER_FREE_KEY` | A dedicated server key for free-model requests. Chat falls back to `OPENROUTER_API_KEY` when this is unset. |
| `GEMINI_API_KEY` | Gemini embeddings for document retrieval. Local embeddings are available as a fallback. |
| `BRAVE_SEARCH_API_KEY` | Web research for explicit `/web` queries without attachments. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side administration and guest accounting. |
| `EMATE_GUEST_LEDGER=true` | Server-side guest credit tracking after the [guest usage migration](./supabase/migrations/20261227000100_guest_usage.sql) is installed. |

See the [agent rollout guide](./docs/agent-rollout.md) for feature flags, provider limits and verification steps.

</details>

## Installer distribution

[Download Manager setup and API reference](docs/download-manager.md) covers private installer storage, verification, publishing, rollback and permanent Windows, macOS and Android download links.

## Development

e-Mate uses Next.js 15 with the App Router, React 19, TypeScript and Tailwind CSS. Supabase provides authentication and PostgreSQL storage with pgvector. OpenRouter handles model access and fallback routing.

| Directory | Responsibility |
| --- | --- |
| [src/app](./src/app) | Product screens and [API routes](./src/app/api) |
| [src/components](./src/components) | Shared interface components and study tools |
| [src/lib/study-agent](./src/lib/study-agent) | Request planning, review, learning history and file creation |
| [src/lib/ingestion](./src/lib/ingestion) and [src/lib/retrieval](./src/lib/retrieval) | Document parsing, indexing and search |
| [tests](./tests) | Agent, streaming, storage and browser regression tests |

Run the same application checks used by [continuous integration](./.github/workflows/verify.yml).

```bash
npm run type-check
npm run lint
npm run test:agent-skills
npm run test:chat-stream
npm run build
```

The [admin guide](./docs/admin-workspace.md) covers access and model configuration. The [rollout guide](./docs/agent-rollout.md) includes the optional browser test and database checks.

## Support and contributions

[Report a bug or suggest a feature](https://github.com/E-mate-Ai/emate-Ai/issues). For bugs, include the steps to reproduce, the expected result and what happened. Remove private notes, account details and API keys from examples.

For security reports, contact [support@emate.live](mailto:support@emate.live) privately.
