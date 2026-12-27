# Agent changes and rollout

Use a preview deployment with a separate database. Run the two npm test suites, lint, type checking and a production build. The GitHub workflow reports failures. Configure required checks in the repository if pushes to the production branch deploy automatically.

## Guest chat

Apply `supabase/migrations/20261227000100_guest_usage.sql` to the preview database and run `tests/guest-usage.sql`. Check that the server has the Supabase URL and service role key. Enable `EMATE_GUEST_LEDGER=true` only after that. Test the last available turn in two tabs, a provider failure before any text, a partial answer and a successful answer. Missing storage returns 503 while enforcement is on. Disable the flag to revert to the legacy client guard without dropping data.

The ledger counts guest chat responses with readable output, including partial answers. Failed attempts release the reservation. Abandoned reservations expire on the next operation after ten minutes. The opaque browser cookie lasts a year. Clearing it or using another browser can start a new trial. Older browser balances cannot be independently validated or imported. This is not a per-person quota. Signed-in credits, BYOK, payments and other generation endpoints have separate accounting. Monitor aggregate provider usage.

## Models and documents

The default free engine uses the task classifier and keeps the existing fallback list. In-memory model health expires after one minute for failures and resets on worker restart. Verify text, coding, vision and custom model choices in preview. Compare chat uploads with Add Sources. Only the latter requests durable notebook storage for signed-in users. Test retrieval with a known document and one that has no supporting material. Passage IDs must match retrieved chunks to create cards. This does not prove a factual claim. Incompatible vectors are filtered after a bounded search. A lexical fallback covers empty results for signed-in users. The existing populateMissingChunkEmbeddings helper can refresh fallback vectors per document. No bulk reindex is scheduled.

## Research and study workflows

Set the server-only `BRAVE_SEARCH_API_KEY` to make the search skill available. Send `/web history of the periodic table` without attachments. Only the explicit query is sent to Brave. Search excerpts and the prompt go to the configured chat model. Test disabled permission, unavailable search and invalid references. Remove the key to disable search.

### Agent requests

Try `/agent Create 5 flashcards, a 5-question quiz, a 7-day study plan and a PDF about optics`. Combined requests enter this path automatically in the new chat UI. Existing clients can continue to request ordinary chat. Use `/verify` with a claim or the Verify answer action for an additional review without file creation. Web search requires the explicit `/web` command, a configured provider and enabled permission. Attaching files prevents outbound web search.

The agent plans up to 40 cards, 30 quiz questions, 31 days and six export formats. It batches larger sets, validates counts, question options, answer indices and duplicates, then requests an independent review through the free model cascade. It checks quoted evidence against provided text, allows one corrected draft and checks it again. Each request has a 52-second overall route budget and at most nine agent model calls. A guest gets charged once per readable response. The optional EMATE_STUDY_REPAIR flag controls the older plain-text workflow only.

Review is fallible. A second model can make the same factual mistake. The verification context includes up to ten excerpts of 4,000 characters each. A matched quotation proves that the quoted words occur in a source, without establishing that every claim follows. Unavailable and uncertain reviews are marked on the draft. An unresolved contradiction blocks the study items and exports. Do not rely on the model to verify current information without supplying relevant current sources.

### Saved work

Chat displays a playable quiz and cards. The deck is saved through the existing Flashcards store, which attempts authenticated sync. The planner is populated only when empty. Existing schedules remain intact. New schedules default to one hour a day and an intermediate level, with the end date inferred from the requested duration. Saved chat, quiz results and flashcard reviews provide learning history. The latest eight answered questions per topic influence revision priority. The planner uses matching subjects. Card review dates use the most recent 20 decks with 0, 1, 3 and 7 day intervals for again, hard, good and easy. These recommendations leave prior review records unchanged.

Actual files are stored in browser IndexedDB and listed in Library. They are device-local even when the transcript syncs. Use the download buttons to keep a copy before clearing browser storage or removing a Library item. The original Library limit of 60 items still applies. Export from the quiz, deck or planner to generate another copy. The formats are Markdown, PDF, DOCX, PowerPoint, CSV and Excel XML (.xls). The built-in PDF font has limited Unicode coverage. Failed formats fall back to Markdown where browser storage allows. CSV cells beginning with spreadsheet formula characters are escaped.

### Local verification

Run `npm run test:agent-skills`, `npm run test:chat-stream`, `npm run type-check`, `npm run lint` and `npm run build`. The test suite exercises model outages, malformed events, correction and re-review, source matching, quotas, database-independent learning logic, binary read-back and storage using mock providers. Use the CI Supabase fixtures for an offline build. Never deploy fixture values. Verify signed-in data isolation and provider latency in a separate environment before release.

For the optional browser regression test, use a local production build with the CI placeholder configuration. The command starts its own server on 127.0.0.1 port 41291 and closes it at the end. Run from the project root, with DIST_DIR matching the build if customized. Playwright is installed separately from app dependencies.

```sh
qa_dir=$(mktemp -d)
npm install --prefix "$qa_dir" playwright@1.66.1
PLAYWRIGHT_BROWSERS_PATH="$qa_dir/browsers" "$qa_dir/node_modules/.bin/playwright" install chromium --only-shell
NODE_PATH="$qa_dir/node_modules" PLAYWRIGHT_BROWSERS_PATH="$qa_dir/browsers" node tests/browser/study-agent.cjs
```

The browser fixture uses a fresh guest profile, substitutes deterministic model replies, and blocks outbound provider fetches. A guest cloud-sync rejection and unavailable database retrieval are expected with this configuration. The test checks visible results, downloads, quiz marking, persistence across reload, mobile width, section exports and a verification turn. It cannot verify production access or provider quality.
