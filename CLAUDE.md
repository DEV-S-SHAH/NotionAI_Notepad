# CLAUDE.md — NotionAI Notepad

> Condensed. Each rule below keeps its headline; the full reasoning, incident history and test names are in `docs/claude-notes.md` (the previous CLAUDE.md, unchanged).

This file provides guidance for Claude Code when working on this repository.

---

## Project Overview

NotionAI Notepad is a full-stack, local-first note-taking web application inspired by Notion. It features client-side AES-GCM encryption, AI-powered writing assistance, real-time collaboration over WebSockets, and server-side note persistence via tRPC + Drizzle ORM.

---

## Tech Stack

| Layer           | Technology                           |
| --------------- | ------------------------------------ |
| Frontend        | React 19, TypeScript, Vite 7         |
| UI              | shadcn/ui, Tailwind CSS v4, Radix UI |
| Routing         | Wouter                               |
| Backend         | Node.js, Express, tRPC v11           |
| Database ORM    | Drizzle ORM (MySQL)                  |
| Real-Time       | WebSockets (native)                  |
| State / Data    | TanStack Query v5                    |
| Package Manager | pnpm                                 |
| Testing         | Vitest                               |
| Formatting      | Prettier                             |

---

## Repository Structure

```
NotionAI_Notepad/
├── client/
│   ├── dev/             # Development-only tooling; never copied into a build
│   ├── public/          # Copied verbatim into dist/public — publish nothing else here
│   └── src/
│       ├── _core/       # Auth hook (useAuth)
│       ├── components/  # All UI components
│       │   └── ui/      # shadcn/ui primitives
│       ├── contexts/    # React contexts (theme, etc.)
│       ├── hooks/       # Custom hooks (useCollaboration, useKeyboardShortcuts, …)
│       ├── lib/         # Utilities: storage, encryption, collaboration, shortcuts, exports
│       ├── pages/       # Top-level pages (NotesApp, Landing, …)
│       └── main.tsx     # React entry point
├── server/
│   ├── _core/           # Express server, tRPC context, OAuth, LLM, voice, env
│   ├── db.ts            # Drizzle DB connection + CRUD queries
│   ├── routers.ts       # tRPC routers (notes, system, …)
│   └── storage.ts       # File/S3 storage helpers
├── shared/
│   ├── chat.ts          # Chat size limits, shared by the box and the procedure
│   ├── crdt.ts          # CRDT helpers for collaborative editing
│   ├── templates.ts     # Note templates + placeholder fill-in logic
│   └── _core/           # Shared core types
├── drizzle/
│   ├── schema.ts        # DB schema (users, notes, …)
│   └── relations.ts     # Drizzle relation definitions
├── deploy/nginx/        # Reverse-proxy config for self-hosting (not used on Render)
├── docs/                # Screenshots and the project TODO
├── drizzle.config.ts
├── vite.config.ts
├── vitest.config.ts
└── package.json
```

---

## Common Commands

```bash
# Install dependencies
pnpm install

# Start dev server (client + server with hot reload)
pnpm dev

# Type-check (no emit)
pnpm check

# Run all tests
pnpm test

# Format code
pnpm format

# Build for production
pnpm build

# Start production server
pnpm start

# Push DB schema + run migrations
pnpm db:push
```

---

## Development Guidelines

### General

- **TypeScript everywhere** — no `any` without a comment explaining why.
- **Keep it simple** — avoid over-engineering. Three similar lines > a premature abstraction.
- Do not add comments unless the logic is genuinely non-obvious.
- Do not add error handling for impossible states — trust TypeScript and tRPC.

### Frontend

- Components live in `client/src/components/`. UI primitives (shadcn/ui) live in `components/ui/`.
- `components/ui/` holds **only the primitives the app imports**. *(more: docs/claude-notes.md)*
- Use `TanStack Query` for server state; local ephemeral state with `useState`/`useReducer`.
- Routing is handled by **Wouter** (not React Router).
- Theme tokens are Tailwind CSS v4 variables — do not hardcode colours.
- Animations use Tailwind `animate-*` utilities and `tw-animate-css`.
- **Every rule in `index.css` belongs to a `@layer`.** An unlayered rule beats every utility whatever the specificity, so a class written outside a layer silently discards the `text-2xl` or `pl-10` someone writes at the call site — and the only way to notice is to measure the computed style. *(more: docs/claude-notes.md)*
- **A control is one thing, not two fighting.** These classes are complete components rendered on plain elements, not a look layered onto a shadcn primitive that already styles itself — that fight is what made the unlayered rules look necessary. *(more: docs/claude-notes.md)*
- **A deployment with no API is a smaller app, not a broken one.** The static builds of this repo serve the client and answer `/api/*` with 404, and the login page used to report that and stop — every control on it goes through the server, so there was no way into a workspace that needs nothing from it. *(more: docs/claude-notes.md)*

- **A full-height shell that scrolls inside itself is `h-dvh`, never `h-screen`.** `h-screen` is `100vh`, which on mobile Safari and Chrome Android is the viewport with the URL bar retracted, so while the bar is showing the layout is taller than what is visible and its bottom edge — the editor's footer, the last row… *(more: docs/claude-notes.md)*
- A panel waiting on a cancellable request keeps its `AbortController` in `createInFlight()` (`lib/inFlight.ts`) rather than a bare ref. *(more: docs/claude-notes.md)*
- **A copy button goes through `copyToClipboard` (`lib/clipboard.ts`), never `navigator.clipboard.writeText` directly.** `writeText` is `undefined` on a non-secure origin and can reject even where it exists — no direct user gesture, a permission prompt dismissed, a document that lost focus. *(more: docs/claude-notes.md)*
- **A `URL.createObjectURL` result is revoked wherever the thing it names is discarded, not just dereferenced.** `exportService.ts`'s `downloadBlob` and `TwoFactorSettings.tsx`'s recovery-code download both revoke immediately — the URL only exists to drive one `<a>` click. *(more: docs/claude-notes.md)*
- **`VoiceMemo.tsx` labels a recording by what `mediaRecorder.mimeType` actually reports, never by assuming `audio/webm`.** Chrome and Firefox do record webm, but Safari has no webm support and records `audio/mp4` instead; *(more: docs/claude-notes.md)*
- **"Clear the recording" has to name which one.** `handleTranscribe`'s success path used to call `clearRecording()` unconditionally, trusting that whatever is loaded when the request resolves is still the recording it transcribed. *(more: docs/claude-notes.md)*
- **An unmount mid-recording has to stop the recording, not just the leftovers of a finished one.** The unmount effect's revoke only ever had a URL to act on once `onstop` had already run; *(more: docs/claude-notes.md)*
- **`Sidebar.tsx`'s drag handlers call `dataTransfer.setData`, not only `effectAllowed`.** Firefox refuses to start an HTML5 drag at all without that call during `dragstart` — a spec requirement Chrome does not enforce, so a Chromium-only sandbox never surfaces it. *(more: docs/claude-notes.md)*
- **A shortcut's key label goes through `formatKeys` (`lib/shortcuts.ts`), never a literal string.** It reads `navigator.platform` so "Cmd" renders as `⌘` on a Mac and `Ctrl` everywhere else, and every row in `ShortcutsModal.tsx`'s shortcut list already went through it — except the footer's own tip, which hardcoded… *(more: docs/claude-notes.md)*
- **A shortcut `lib/shortcuts.ts` declares and `ShortcutsModal` advertises has to actually run somewhere, not just format correctly.** The entire Formatting category — Bold, Italic, Underline, Code, Heading 1/2/3, Bullet List, Numbered List, Quote — was listed in the help dialog with a correct, platform-aware key… *(more: docs/claude-notes.md)*
- **The Command Palette (`CommandPalette.tsx`, Cmd+/) is a new feature, not a wiring fix** — unlike Bold/Italic above, nothing on the other end of that shortcut existed anywhere in the codebase; *(more: docs/claude-notes.md)*

- **"The selected text" is reported by the editor's own textarea, and belongs to one note.** `NotesApp.tsx` took it from a page-wide `mouseup` through `window.getSelection()`, and the assistant works on it instead of the whole note (`selectedText || noteContent`). *(more: docs/claude-notes.md)*

- **`ShareModal` lists, creates and revokes links for the note it was handed, and each reply is checked against the note open now.** It is handed a `noteId` that can change while it is up, and `loadShares` and `handleCreateShare` wrote their replies into state without asking: *(more: docs/claude-notes.md)*

- **An insertion goes where the editor says the cursor is, not where a page-wide query finds a textarea.** `handleAIInsert` used `document.querySelector("textarea")` and read its `selectionStart`, which is the first textarea on the page: *(more: docs/claude-notes.md)*

- **`VersionHistory`'s preview belongs to the version that is selected, and a failed restore says so.** Opening a snapshot is a decryption, so it lands a moment after the click, and `showPreview` painted whatever finished last: *(more: docs/claude-notes.md)*

- **Permanently deleting a note takes its version history with it.** `permanentlyDeleteNote` and `cleanupExpiredDeletedNotes` removed the row in the bin and nothing else, so a note the person had confirmed — "this cannot be undone" — was gone from every list while every autosave snapshot of it stayed in the… *(more: docs/claude-notes.md)*

- **An empty list is an answer while a search is on, not a workspace waiting to load.** `NotesApp.tsx` reloads every note whenever the list is empty and there are folders, which is right on a cold start and wrong after a search with no matches: *(more: docs/claude-notes.md)*

- **Anything that arrives late builds its change from the note as it is then, and says which note it is for.** A transcription takes seconds, and `handleVoiceTranscription` built its new content from `currentNote.content` as it was when Transcribe was clicked. *(more: docs/claude-notes.md)*

- **`RichTextEditor` is told which note it is showing (`noteId`), and reads its counts off `content`.** The editor is mounted once and shown for whichever note is open — nothing remounts it on a switch — so its undo history, kept as state, belonged to the first note it ever showed. *(more: docs/claude-notes.md)*

- **Cmd+S flushes the autosave debounce and reports what happened.** `save` used to be a bare `toast.success("Note saved")`; *(more: docs/claude-notes.md)*

- **A text field keeps only the chords it already uses; every other shortcut reaches the app from inside it.** `useKeyboardShortcuts` ignored a keydown whose target was an input or textarea unless the shortcut was one of three (`help`, `command-palette`, `open-search`). *(more: docs/claude-notes.md)*
- **Heading, list and quote markers go at the start of the line.** The editor's `insertMarkdown` put every marker at the cursor, which is right for `**bold**` and wrong for `# `, `- `, `1. *(more: docs/claude-notes.md)*
- **Everything a note carries is escaped in the HTML export, tags included.** `exportAsHTML` escaped the title and the content and wrote `note.tags` into the page as it was, so a tag of `<script>…</script>` ran when the downloaded file was opened. *(more: docs/claude-notes.md)*
- **A preference in `localStorage` goes through `getStored` / `setStored` (`lib/safeStorage.ts`), never the bare call.** Browsers that block site storage throw on both the read and the write. *(more: docs/claude-notes.md)*
- **The sidebar row of the open note shows the title being typed.** The note list is only rewritten when the autosave writes, up to two seconds after a keystroke, so the title box and the sidebar disagreed for that long — the row kept the old name, or "Untitled" for a title just emptied. *(more: docs/claude-notes.md)*
- **The tag list and the tag filter follow the notes that carry the tag.** `availableTags` was refreshed on load and on an autosave and by nothing else, so deleting the last note with a tag left it in the sidebar. *(more: docs/claude-notes.md)*
- **A search and a tag filter do not both claim the list.** Each replaced the notes on screen and neither knew about the other. *(more: docs/claude-notes.md)*
- **A new note ends the search or tag filter it was made under (`createNote` in `useNotes.ts`, the wrapper in `NotesApp.tsx`).** `createNote` appended the note to whatever list was on screen, so with `#work` as the filter a note with no tags sat under a badge naming `#work`, and in a search a note that matched nothing… *(more: docs/claude-notes.md)*

- **The share dialog's "Create Link" row wraps instead of widening the dialog (`ShareModal.tsx`).** `DialogContent` is a CSS grid, and a grid track sizes itself to the widest unshrinkable content in it. *(more: docs/claude-notes.md)*

- **The shortcuts dialog's rows do not shrink under a long list (`ShortcutsModal.tsx`).** The dialog is a `flex-col` with `max-h-[80vh]`, and its category-tab row is a flex child with `overflow-x-auto`, which sets its automatic minimum height to 0, so flexbox squeezed it below its content whenever the list underneath… *(more: docs/claude-notes.md)*

- **Share and Version History are closed whenever no note is open (`NotesApp.tsx`).** Both dialogs are drawn only `&& currentNote`, but `showShare` and `showVersionHistory` outlive the note: *(more: docs/claude-notes.md)*
- **A folder's "No notes" means the folder is empty, not that a search found nothing.** `Sidebar.tsx` renders that per-folder, from whatever `notes` it was handed — and during a search `notes` is the (possibly empty) result set, not this folder's own contents, so a search with no matches made every folder in the… *(more: docs/claude-notes.md)*

- **A request to the API has a deadline (`withDeadline` in `lib/requestDeadline.ts`).** The tRPC link's `fetch` had no signal, so a request the server accepted and never answered (a stalled proxy, a captive portal) waited as long as the browser allowed. *(more: docs/claude-notes.md)*
- **A row's action buttons are shown for the pointer and for focus separately (`hoveredItemId` and `focusedItemId` in `Sidebar.tsx`).** Both wrote the same id, so focus leaving a row cleared it while the pointer was still there, and `mouseenter` does not fire again for a pointer that has not left. *(more: docs/claude-notes.md)*
- **An icon-only button has an `aria-label`.** Three had none: *(more: docs/claude-notes.md)*
- **Closing a dialog puts focus back where it was (`Dialog` in `components/ui/dialog.tsx`).** Radix returns focus to the dialog's trigger, and the command palette, the shortcuts list and the others are opened from the keyboard with no trigger, so on close focus fell to `<body>`: *(more: docs/claude-notes.md)*
- **The editor footer says "1 word", and stays on one line on a phone (`RichTextEditor.tsx`).** It printed `{wordCount} words` and `{charCount} characters` whatever the number, so a note with one word said "1 words", and `RichTextEditor.test.tsx` had been asserting `/1 characters/` as the expected text, which is how… *(more: docs/claude-notes.md)*
- **Every link the server puts in an email is a route the client has (`server/emailLinks.test.ts`).** The password-changed notice says "If this was not you, reset your password now" and links to `appUrl("/forgot-password")`, and the client had no such route: *(more: docs/claude-notes.md)*
- **A page names itself in the tab (`usePageTitle` in `hooks/usePageTitle.ts`).** `index.html` has one `<title>`, "Notepad AI", and nothing changed it, so every page the app has was called that: *(more: docs/claude-notes.md)*

- **A download is named by `exportFilename` (`lib/exportService.ts`), not by the raw title.** `handleExport` built `${title || "note"}.${ext}`, and a title is free text: *(more: docs/claude-notes.md)*

- **A PDF export replaces what its font cannot draw, and says so (`pdfText`, `countPdfUnsupported` in `lib/exportService.ts`, `handleExport` in `NotesApp.tsx`).** jsPDF's standard fonts draw Windows-1252 only, and a line holding anything outside it (an emoji, CJK, Cyrillic, a check mark, the digits of an Arabic… *(more: docs/claude-notes.md)*

- **A folder's name opens the folder, not only its chevron (`Sidebar.tsx`).** The name sat in a `cursor-pointer` box with no handler, so the pointer said "click me" over something that did nothing; *(more: docs/claude-notes.md)*

- **The Recently Deleted panel names its permanent-delete button and counts days properly (`RecentlyDeleted.tsx`).** The trash-can button beside Restore was icon-only with no label, so a screen reader said "button" for the one control here that cannot be undone; *(more: docs/claude-notes.md)*

- **The chat box says "1 character" for a one-character selection (`AIChatBox.tsx`).** The "Actions will use your selection (n characters)" line printed the unit as a literal, so selecting a single letter read "1 characters", the same slip the editor footer had. *(more: docs/claude-notes.md)*

- **The folder rename box has a name, and an emptied one lets go (`Sidebar.tsx`).** The `<Input>` that replaces a folder's name while it is renamed had no label and no placeholder, so a screen reader met an unnamed text field; *(more: docs/claude-notes.md)*

- **A note link with an id that is not a number says so (`SharedNoteView.tsx`).** `/note/:noteId` and `/shared/:shareToken` share one page. *(more: docs/claude-notes.md)*

- **The list on screen answers the last question asked of it (`listQuestion` in `useNotes.ts`).** A search decrypts every note, so its answer lands some time after it was asked, and `performSearch` wrote whatever came back into `notes` without asking whether the person had moved on. *(more: docs/claude-notes.md)*

- **Leaving a locally shared note saves the last edit (`persistLocalEdit` in `SharedNoteView.tsx`).** An edit through a local share link waited 1.5s after the last keystroke, and the effect's cleanup only cleared the timer, which it does on every keystroke and on leaving: *(more: docs/claude-notes.md)*

- **A version is restored only into the note it was taken of (`restoreNoteVersion` in `lib/storage.ts`, `listFor` in `VersionHistory.tsx`).** `restoreNoteVersion(noteId, versionId)` read the version by id and wrote its title and text over `noteId` without ever comparing `version.noteId` with `noteId`, so any caller… *(more: docs/claude-notes.md)*

- **A drag and drop whose write fails says so (`reportFailedMove` in `hooks/useDragDrop.ts`).** `reorderNotesInFolder`, `moveNoteToNewFolder` and `moveFolder` write to the local store before they tell the screen, and none of them caught a failed write (a quota refusal, IndexedDB unavailable). *(more: docs/claude-notes.md)*

- **A convenience read after an action does not get to say the action failed (`refreshActivity` in `ShareModal.tsx`).** `handleCreateShare` and `handleRevokeShare` did the action and then, inside the same `try`, awaited `getShareActivity` to refresh the log. *(more: docs/claude-notes.md)*

- **The reload that ends a tag filter is a question like the others (`listQuestion` in `useNotes.ts`).** The list-race bullet above says three writers of the list share one counter. *(more: docs/claude-notes.md)*

- **An invitation's reply is about the address that was sent, not the one in the box now (`invite.onSuccess` in `CollaboratorsPanel.tsx`).** The handler read `inviteEmail` from the render it was created in and then called `setInviteEmail("")`. *(more: docs/claude-notes.md)*

- **Reordering notes in a folder leaves them where they were dropped (`reorderNotesInFolder` in `hooks/useDragDrop.ts`, `handleNoteDrop` in `Sidebar.tsx`).** Two errors stacked on the same gesture, so the order after a drag was often not the order on the line. *(more: docs/claude-notes.md)*

- **The reorder fix is pinned in real Chromium (`e2e/local-notes.spec.ts`).** `Sidebar.reorder.test.tsx` drives synthetic drag events in jsdom, which is where the two reorder errors were found, so the browser test drops the top note on the lower half of the last one and expects it at the end, before and after a reload. *(more: docs/claude-notes.md)*

- **A saved chat's title is never cut inside an emoji (`titleFrom` in `server/chat.ts`).** The title is the first line of the question, cut at 60 UTF-16 units. *(more: docs/claude-notes.md)*

- **A shared note's edit never splits a character made of two UTF-16 units (`applyTextToYText` in `shared/crdt.ts`).** The diff finds the common prefix and suffix one UTF-16 unit at a time, which is how Yjs counts, and sends one delete and one insert between them. *(more: docs/claude-notes.md)*

- **A download's name is never cut inside an emoji (`exportFilename` in `lib/exportService.ts`).** The base is cut at 100 UTF-16 units, and a character made of two units straddling the cut left a lone high surrogate at the end of the name, which has no UTF-8 form and reaches the file system as U+FFFD (or is refused). *(more: docs/claude-notes.md)*

- **A new chat whose turns cannot be stored does not stay in the list (`save` in `server/chat.ts`).** A conversation is written in two statements, the row and then its turns, and `save` swallows a failure so the answer already paid for still reaches the screen. *(more: docs/claude-notes.md)*

- **The tag list is in alphabetical order, not character-code order (`loadAvailableTags` in `useNotes.ts`).** It ended in a bare `.sort()`, which compares UTF-16 units: *(more: docs/claude-notes.md)*

- **A version's number is one past the highest, not one past the count (`createNoteVersion` in `lib/storage.ts`).** It was `versions.length + 1`, and the history is capped at 50 and pruned from the old end, so once it was full the count stopped growing and every new snapshot was numbered 51: *(more: docs/claude-notes.md)*

- **A search ignores the whitespace around the query (`performSearch` in `useNotes.ts`).** `NotesApp.tsx` records `searchQuery.trim()` as the question the list answers but handed the untrimmed text to the search, so `meeting ` (a trailing space typed before Enter, or pasted with the word) was looked for with the space… *(more: docs/claude-notes.md)*

- **A table that holds a user id is checked against `deleteAccountData` (`server/accountDeletion.coverage.test.ts`).** The rule above said "nothing checks for you", so a new user-owned table was left in place by an account deletion until someone read the function. *(more: docs/claude-notes.md)*

- **Replacing the recovery codes is one transaction (`replaceRecoveryCodes` in `server/db.ts`).** It deleted the old set and then inserted the new one as two statements, so an insert that failed (a dropped connection, a lock timeout) after the delete had committed left an account that requires a second factor with no… *(more: docs/claude-notes.md)*

- **Turning two-step verification on confirms the secret and stores the recovery codes in one transaction (`confirmTwoFactor` in `server/db.ts`).** `completeEnrollment` confirmed the secret and then issued the codes as a second call, so an insert that failed in between left an account with two-step on and no codes… *(more: docs/claude-notes.md)*

- **Three more two-statement writes are one transaction (`appendChatMessages`, `deleteChatConversation`, `disableTwoFactor` in `server/db.ts`).** Found by listing every `db.ts` function that awaits two or more writes. *(more: docs/claude-notes.md)*

- **Accepting an invitation spends it and grants access in one transaction (`acceptInvitation` in `server/db.ts`, `acceptInvitation` in `server/collab.ts`).** `claimInvitation` deleted the invitation row first and `upsertCollaborator` ran afterwards, so a failure of the second (a dropped connection, a lock timeout)… *(more: docs/claude-notes.md)*

- **A session's device label names the browser, not the engine it wraps (`describeDevice` in `server/sessionStore.ts`).** The session list exists to answer "is one of these not me?", and it matched a user agent by substring: *(more: docs/claude-notes.md)*

- **A robot-check script that failed to load is removed, so the next try makes a new one (`loadScript` in `Recaptcha.tsx`).** The loader cleared its cached promise on failure so a retry could run, but left the `<script id="recaptcha-script">` in the page; *(more: docs/claude-notes.md)*

- **A title of only spaces is shown as "Untitled", not as nothing (`noteTitle` in `lib/noteTitle.ts`).** Every place that named a note did `note.title || "Untitled"`, and `"   "` is truthy: *(more: docs/claude-notes.md)*

- **The Markdown, text and HTML exports name an untitled note "Untitled" too (`exportAsMarkdown`, `exportAsPlainText`, `exportAsHTML`).** The `noteTitle` fix covered the PDF title and the download's file name but not these three, which wrote `note.title` as it was: *(more: docs/claude-notes.md)*

- **A restore says "Restored 1 note" for one note (`restoreSummary` in `lib/cloudBackup.ts`).** The toast after a cloud restore was built inline in `NotesApp.tsx` and printed `Restored ${restored.notes} notes` whatever the number, a restore of a single note read "1 notes", while the two clauses after it already… *(more: docs/claude-notes.md)*

- **A size just under a megabyte reads "1.0 MB", not "1024.0 KB" (`formatBackupSize` in `lib/cloudBackup.ts`).** The unit was chosen on the raw byte count and the number rounded afterwards, so anything from 1,048,525 to 1,048,575 bytes printed `1024.0 KB` in the backup list. *(more: docs/claude-notes.md)*

- **A rate-limit message says "1 minute", never "1 minutes" (`waitMinutes` in `server/_core/retryText.ts`).** Nine messages across `aiAssist`, `chat`, `collab`, `emailAuth`, `routers` (backups), `templateDrafting`, `twoFactor` (two) and `voiceMemo` built `Try again in ${Math.ceil(retryAfterMs / 60000)} minutes.`… *(more: docs/claude-notes.md)*

- **A copy's title stamp is the clock on the wall, not UTC (`localStamp` in `lib/noteTitle.ts`).** `conflictCopyTitle` and `displacedCopyTitle` built `(conflicting copy 2026-09-15 14:30)` and `(before restore …)` from `toISOString().slice(0, 16)`, which is UTC with no zone named, so anyone not on UTC read a time hours… *(more: docs/claude-notes.md)*

- **The chat box can talk to the Python chat service instead of tRPC (`lib/chatApi.ts`, `backend/`).** Off unless `VITE_CHAT_API_URL` is set at build time (a URL, not a secret; *(more: docs/claude-notes.md)*

### Backend

- All API endpoints are **tRPC procedures** defined in `server/routers.ts`.
- DB queries live in `server/db.ts`. *(more: docs/claude-notes.md)*
- Authentication context is available via `ctx.user` inside tRPC procedures.
- Notes are **ownership-guarded**: *(more: docs/claude-notes.md)*
- **A security event is logged twice: to the table and as a JSON line on stdout (`server/securityLog.ts`).** The table feeds the account's activity page and sits in the database an intruder could edit; *(more: docs/claude-notes.md)*
- **A signed token says what it is for (`server/_core/tokenAudience.ts`).** The session cookie and the Google and portal sign-in flow cookies share one key, and what kept them apart was only that each reader required fields the others lack. *(more: docs/claude-notes.md)*
- **Rotating `JWT_SECRET` has a way that signs nobody out (`server/_core/signingSecrets.ts`).** `JWT_SECRET_PREVIOUS` is the value `JWT_SECRET` replaced, read and never written with. *(more: docs/claude-notes.md)*
- **A process that dies says why, and still dies (`server/_core/crashLog.ts`).** `installCrashLogging()` runs first thing in `server/_core/index.ts` and handles `unhandledRejection` and `uncaughtException` by writing a `[Fatal]` line and one JSON line (`"event":"fatal"`: *(more: docs/claude-notes.md)*
- **A deploy's SIGTERM is drained, not obeyed (`server/_core/shutdown.ts`).** `installGracefulShutdown` runs after `server.listen`: *(more: docs/claude-notes.md)*
- **A built asset is cached for a year, the page that names it is never trusted (`setStaticCacheHeaders` in `server/_core/vite.ts`).** `express.static`'s default is `max-age=0`, so every repeat visit sent a conditional request for each of the ~50 chunks. *(more: docs/claude-notes.md)*
- **Nothing under `/api` is storable (`noStore` in `server/_core/securityHeaders.ts`).** tRPC replies, OAuth redirects and the API's own 404s carried no `Cache-Control`, which left the decision to a CDN rule, a caching proxy or the back button (a previous account's page after a sign-out). *(more: docs/claude-notes.md)*
- **The server outlasts the proxy's idle timeout, not the other way round (`applyServerTimeouts` in `server/_core/serverTimeouts.ts`).** Node closes an idle keep-alive connection after `keepAliveTimeout` (5s, plus a 1s grace in current Node). *(more: docs/claude-notes.md)*
- **A call to another server has a deadline (`outboundSignal` in `server/_core/outbound.ts`).** The Google code exchange, the email send, the reCAPTCHA check and the owner notification were `fetch` with no signal, which waits as long as undici allows (five minutes for the headers, five between chunks of the body —… *(more: docs/claude-notes.md)*
- **One failing retention step does not stop the others (`runRetention` in `server/retention.ts`).** The six purges (shared copies of deleted notes, the bin, security events, sessions, invitations, rate-limit rows) were awaited one after another in a single object literal, so the first to throw — a lock wait timeout,… *(more: docs/claude-notes.md)*
- **Every sign-in path ends in `server/session.ts`.** The two-step verification check lives there once; *(more: docs/claude-notes.md)*
- Soft-delete is supported — check `deletedAt` before returning notes.
- **An export is only as honest as its manifest.** `lib/dataExport.ts` carries `NOT_INCLUDED`, a list of what the archive cannot hold. *(more: docs/claude-notes.md)*
- **Deleting an account is the one thing with no holding pen.** `deleteAccountData` in `server/db.ts` erases every row an account owns; *(more: docs/claude-notes.md)*
- **AI calls happen on the server**, through `server/_core/llm.ts` behind a `protectedProcedure`, and are rate limited (`server/rateLimit.ts`). *(more: docs/claude-notes.md)*
- **Chat transcripts are stored in clear text** (`chatConversations`, `chatMessages`), unlike notes, which the server cannot read. *(more: docs/claude-notes.md)*
- **A call to the S3 store has a timeout (`S3_TIMING` in `server/storage.ts`).** The SDK's default request handler carries none (the installed version's resolved config has no `connectionTimeout`, `requestTimeout` or `socketTimeout`), so a store that accepted the connection and then went quiet held a backup, a restore… *(more: docs/claude-notes.md)*

### Database

- Schema is in `drizzle/schema.ts`. *(more: docs/claude-notes.md)*
- After changing the schema run `pnpm db:push` to generate and apply migrations.
- Use `drizzle-kit generate` + `drizzle-kit migrate` for production migrations.
- **A foreign key added to a table that already has rows needs its orphan cleanup in the same migration.** `ADD CONSTRAINT … FOREIGN KEY` checks the existing rows, a row with no parent fails it (error 1452), and MySQL cannot roll DDL back: *(more: docs/claude-notes.md)*
- **The collaboration tables have foreign keys.** `collaborativeDocuments`, `noteCollaborators`, `noteShareLinks` and `noteInvitations` cascade from `notes` and `users`; *(more: docs/claude-notes.md)*
- **A `DATABASE_URL` the driver refuses is fatal, and the driver is the judge.** `databaseDriverProblem` builds a `mysql2` pool from the URL (no connection is opened) because `getDb` swallows the driver's throw and runs with no database. *(more: docs/claude-notes.md)*

- **The MySQL pool drops an idle connection before anything else can (`DB_POOL_OPTIONS` in `server/_core/dbPool.ts`).** On mysql2's defaults nothing ever reaps an idle connection: *(more: docs/claude-notes.md)*
- **Only the workspace failing to open replaces the workspace; every other failure is said once (`error` and `problem` in `useNotes`).** There was one `error` string, set by fifteen different `catch` blocks and never cleared, and `NotesApp.tsx` answered a non-empty one by rendering a bare "Error" page instead of the… *(more: docs/claude-notes.md)*

### Encrypted sync

- Notes are pushed to the server as opaque blobs; *(more: docs/claude-notes.md)*
- **A failed push is remembered, not logged.** `lib/syncState.ts` tracks what the server has not taken, so it can be sent again and so the header can say so. *(more: docs/claude-notes.md)*
- **The pull goes before the flush, in `runSync`, and this order is load bearing in both directions.** An owed push is a local edit the server has not taken; *(more: docs/claude-notes.md)*
- **Winning a merge must not destroy the loser.** `mergeNotes` takes the baselines from `lib/syncBaselines.ts` — what this device last agreed with the server, per note — because `updatedAt` alone cannot tell "they edited and I did not" from "we both did". *(more: docs/claude-notes.md)*
- **Record the baseline wherever a push succeeds**, including the direct pushes in `pushNoteToServer` — almost every push happens there, as the note is edited. *(more: docs/claude-notes.md)*
- **The key is generated per browser, and only the person can move it.** A second device pulls rows it cannot decrypt, and the merge leaves them alone, which is right — `UnreadableNotice` counts them and says so rather than showing an empty-looking workspace under a header reading "Synced". *(more: docs/claude-notes.md)*
- **Importing a key re-seals what is already here first** (`lib/keyImport.ts`, `reEncryptLocalContent`). *(more: docs/claude-notes.md)*
- **A phrase that does not checksum never reaches the key store.** Accepting a mistyped one installs 32 bytes of noise as this browser's key, and nothing appears to go wrong until someone opens an old note.
- **`createNoteVersion` encrypts, and sets `isEncrypted` from what it actually did** rather than copying the flag off the note it was handed. *(more: docs/claude-notes.md)*
- **An edit inside the autosave window is invisible to the merge unless it is written down first.** `runSync` reads local state with `getAllNotes`, so a note still in the two-second debounce looks unchanged, the remote row is taken as a clean win, and the edit never gets to be a conflict at all. *(more: docs/claude-notes.md)*
- **The open editor is React state the merge knows nothing about.** After the merge, `resolveOpenNote` (`lib/openNote.ts`) decides what `currentNote` should become: *(more: docs/claude-notes.md)*
- **A note the sync installed must not re-enter the debounce.** Setting `currentNote` re-runs the autosave effect, and arming it for a version that came straight from the store writes it back — `saveNote` stamps `updatedAt` with the time of the write, not the time of the edit — and pushes that. *(more: docs/claude-notes.md)*
- **Deleting a note must drop the debounce's hold on it** (`forgetPendingSave`). *(more: docs/claude-notes.md)*
- **The page going away flushes the debounce too (`visibilitychange` and `pagehide` in `useNotes`).** An edit waits two seconds after the last keystroke, and the only things that wrote it sooner were switching notes, unmounting the workspace (which covers a render crash, since React runs the cleanup) and Cmd+S. *(more: docs/claude-notes.md)*
- **A restore pushes the note itself, straight away.** `restoreDeletedNote` writes the note back locally with `updatedAt` of now, newer than the tombstone's, and then pushes it with `pushNoteToServer` rather than leaving the server to find out at the next sync. *(more: docs/claude-notes.md)*
- **A deletion pulled from another device refreshes the Recently Deleted list.** `runSync` applies it with `deleteNote`, which moves the note into the bin, and refreshed the note list and the open note but not `deletedNotes`, so the note vanished from the sidebar and was missing from the bin until a reload. *(more: docs/claude-notes.md)*
- **A restored note goes to a folder that exists.** `removeFolder` reparents the notes it can see, and one in the bin is not among them, so it kept the id of a folder deleted since. *(more: docs/claude-notes.md)*
- Only a run that leaves nothing owed may stamp "last synced". *(more: docs/claude-notes.md)*
- **A note too big to sync says so on this device, in words (`assertPayloadFits` in `lib/syncService.ts`, `MAX_SYNC_PAYLOAD_CHARS` in `shared/sync.ts`).** `notes.push` takes a payload of at most 200,000 characters, which is the base64 of the sealed note, a third larger than the note: *(more: docs/claude-notes.md)*

### Backup and restore

- **The browser is asked not to delete the notes (`ensurePersistentStorage` in `client/src/lib/persistentStorage.ts`).** For a local-mode or signed-out visitor the browser's storage is the only copy of their notes, and storage a site has not asked to keep is "best effort": *(more: docs/claude-notes.md)*
- **A restore refreshes the note that is open.** `restoreArchive` rewrites rows in IndexedDB, including the one on screen, and `currentNote` is separate React state. *(more: docs/claude-notes.md)*
- **A restore is a deliberate act, and is dated now.** Timestamps used to be preserved so a restore would not win every later comparison; *(more: docs/claude-notes.md)*
- **Restoring must not destroy what it displaces.** A note edited since the backup was taken is newer than the archive's copy; *(more: docs/claude-notes.md)*
- **What a restore would do is shown before it does any of it.** `planRestore` is pure and decides; *(more: docs/claude-notes.md)*
- **The archive carries version history and the bin**, not just notes and folders (`ARCHIVE_VERSION` 2.0; *(more: docs/claude-notes.md)*
- **Backups happen on a cadence, and are proved readable on a slower one.** `lib/backupSchedule.ts` holds both decisions as pure functions over timestamps; *(more: docs/claude-notes.md)*
- **`backupDue`'s note count comes from the store, not from whatever `notes` happens to hold.** `NotesApp.tsx`'s backup tick passed `notes.length` — which a search or tag filter replaces with its own (possibly empty) result set — so a backup due while a filter had emptied the visible list read as "no notes yet" and… *(more: docs/claude-notes.md)*

- **"No cloud backups yet" is only said for a list that loaded.** The "Previous backups" list in the cloud-backup dialog read `data?.length ? list : *(more: docs/claude-notes.md)*

- **Reading every note for a backup, a restore or an export goes through `getAllNotesForExport`, which writes the pending edit first and throws on a failure.** It read the store directly, so a backup taken within two seconds of typing left the last edit out, and it swallowed a read error into `[]`: *(more: docs/claude-notes.md)*

### Testing the wiring

- **There is a harness now, and the pure tests were not enough.** `vitest` runs a client project under jsdom with `@testing-library/react`; *(more: docs/claude-notes.md)*
- **`vitest.config.ts` needs its own `@vitejs/plugin-react`, separate from `vite.config.ts`'s.** `tsconfig.json` sets `jsx: *(more: docs/claude-notes.md)*
- **Mock `trpc` and `useAuth`, and nothing else.** `hooks/useNotes.sync.test.tsx` drives the real hook against real IndexedDB, real AES-GCM, the real merge and the real debounce. *(more: docs/claude-notes.md)*
- **A suite that shares the store needs unique ids, not a wiped one.** `vitest.setup.ts` installs a fresh `IDBFactory` per test, but `storage.ts` caches the open database in a module variable, and the encryption key lives in IndexedDB too — so a fresh factory means a fresh key, and `getAllNotes` then fails to decrypt… *(more: docs/claude-notes.md)*
- **A failed push must not be recorded as an agreement.** `pushNoteToServer` and `pushDeletionToServer` catch their own errors and never rethrow, so `await pushNoteToServer(...)` inside `runSync`'s two plan-applying loops always resolved — and the line after it wrote a baseline unconditionally, whether or not the… *(more: docs/claude-notes.md)*
- **Ordering is asserted by logging calls, not inferred from outcomes.** `useNotes.syncOrder.test.tsx` wraps the mocked network client and `storage.saveNote` to write into one shared, ordered log — `vi.mock` with `importOriginal`, delegating to the real implementation after recording the call — so "pull before push"… *(more: docs/claude-notes.md)*
- **A test that mounts the hook must wait for the sync the hook starts, not call its own.** `useNotes` fires `void runSync()` from an effect on mount, and `runSync` returns immediately while one is already running — so a `syncNow()` called straight after mounting is usually a no-op, and the test is really depending on… *(more: docs/claude-notes.md)*
- **A test for a bug in the debounce has to put something in the debounce.** `useNotes.syncDeletion.test.tsx` opens the note and types into it before deleting it, because `pendingSave` is armed by the autosave effect when `currentNote` is set. *(more: docs/claude-notes.md)*

### Rate limits

- **A limiter's count is in the database, not the process.** `RateLimiter` (`server/rateLimit.ts`) used to keep a `Map`, so every restart gave every address a fresh set of guesses (five at a two-step code) and every extra process multiplied each limit by the process count. *(more: docs/claude-notes.md)*
- **The shared count is one row under `SELECT … FOR UPDATE`.** `lock` inserts an empty row first and then locks it: *(more: docs/claude-notes.md)*
- **If the table cannot answer, count in memory and say so.** A throw would turn a database hiccup — or a deploy that has not run the migration yet — into nobody being able to sign in; *(more: docs/claude-notes.md)*
- **Two limiters are per process on purpose.** The per-address flood limit on every API request (`apiRateLimit.ts`, `express-rate-limit`'s own store) and the WebSocket handshake limit (`shared: *(more: docs/claude-notes.md)*
- **Keys are hashed.** What is counted is an email address or a client address, so the table stores `hashKey(name, key)` (an HMAC under a key derived from `JWT_SECRET`) rather than a readable list of who tried to sign in to what. *(more: docs/claude-notes.md)*

### Inviting people to a note

- **An invitation is addressed to an email address, not an account, and the server never looks the address up when it is sent.** `inviteCollaborator` used to find the user by email and add them at once, which made the invite box a way to ask whether an address had signed up and put notes in the list of people nobody… *(more: docs/claude-notes.md)*
- **Accepting needs a verified address that matches.** `acceptInvitation` and `declineInvitation` go through `claimInvitation`: *(more: docs/claude-notes.md)*
- **Accounts without a verified email cannot be invited.** Portal accounts that carry an email but no `emailVerifiedAt` will not see invitations. *(more: docs/claude-notes.md)*
- **The invitee needs somewhere to go.** Before this, `sharedWithMe` and `collaboration.document` were not used by any page: *(more: docs/claude-notes.md)*
- **A list that failed to load says so; it does not say there is nothing.** `SharedWithMe` read `invitations.data ?? []`, so an errored query rendered "No invitations right now" — and someone on a bad connection with an invitation waiting was told none had been sent. *(more: docs/claude-notes.md)*
- **Erasure covers invitations.** `deleteAccountData` removes the ones an account sent and the ones addressed to its email, and `removeSharing` removes a deleted note's.

### Real-Time Collaboration

- WebSocket logic is in `client/src/lib/collaborationClient.ts`.
- Operational transformation helpers are in `client/src/lib/collaboration.ts`.
- The custom hook `useCollaboration` wraps the client for React components.
- **`useCollaboration` clears everything that belongs to a room when the room goes.** Its cleanup stopped the client and cleared presence and cursors, and left the document `text`, `role`, `canEdit`, `selfUserId`, the undo flags and `isConnected` as they were. *(more: docs/claude-notes.md)*
- **Only document updates wait for a connection, and they leave the queue at a pace the server accepts.** `CollaborationClient` queued every message it could not send — cursor moves, sync requests, updates — and flushed the lot the moment the socket opened. *(more: docs/claude-notes.md)*
- **Updates made offline are folded together, up to a size (`queueUpdate` in `client/src/lib/collaborationClient.ts`).** Every keystroke is its own CRDT update, and the offline queue kept every one: *(more: docs/claude-notes.md)*
- **The server pings every connection, and drops one that stops answering (`PING_INTERVAL_MS` in `server/_core/collaboration.ts`).** The server had no way to learn that a peer was gone: *(more: docs/claude-notes.md)*
- **A save that fails is tried again by itself (`flushRoom` in `server/_core/collaboration.ts`).** The catch marked the room dirty and said "the next tick retries", but there is no tick: *(more: docs/claude-notes.md)*
- **An empty room whose last write failed is held, not dropped (`dropIfIdle` in `server/_core/collaboration.ts`).** When the last member left, the room was flushed and removed from `rooms` in the same breath, whether or not the flush landed. *(more: docs/claude-notes.md)*
- **A room that cannot be joined costs that socket, not the process (`handleConnection` in `server/_core/collaboration.ts`).** The upgrade handler started `handleConnection` with `void` and nothing caught it, so a throw inside it — `getOrCreateRoom` asks the database for the document and decodes its saved state — was… *(more: docs/claude-notes.md)*
- **One request line must not be able to end the process (`onUpgrade` in `server/_core/collaboration.ts`).** The `upgrade` listener was an `async` function handed straight to `server.on`, so nothing awaited it, and its first line was `new URL(request.url, "http://localhost")` — before the caller is identified, before… *(more: docs/claude-notes.md)*
- **A frame's payload has to be an object, not just present (`isValidMessage` in `server/_core/collaboration.ts`).** The check was `payload !== undefined`, which `null` passes, and the `cursor` and `update` branches then read `message.payload.position` and `message.payload.update`. *(more: docs/claude-notes.md)*
- **The client keeps trying for minutes, not seconds, spreads its retries, and stops only when told no (`reconnectDelayMs` in `client/src/lib/collaborationClient.ts`).** It retried five times, 1s then 2s, 4s, 8s, 16s — thirty-one seconds — and then stopped for good, with nothing to say so but a connection badge that… *(more: docs/claude-notes.md)*
- **A browser saying the world changed retries now, with a fresh budget (`wake` in `client/src/lib/collaborationClient.ts`).** The backoff above is written for a server that is briefly away. *(more: docs/claude-notes.md)*
- **`disconnect()` cancels a reconnect that is already scheduled, not only one the close handler is about to schedule.** `closedByUs` guards the synchronous path — a close event checking the flag before deciding to reconnect — but a drop moments earlier can have already scheduled one via `setTimeout`, and `connect()`… *(more: docs/claude-notes.md)*
- **A collaborator's live cursor never moved from a fixed point.** `LiveCursors.tsx` measured where to draw it by reading `editor.textContent` off the textarea's wrapper `<div>` and slicing that to the cursor's position — but a `<textarea>`'s text is never DOM content. *(more: docs/claude-notes.md)*
- **Proving the wrap is correct needed a real browser, not jsdom.** `cursorPosition.test.ts` pins the plumbing — that the textarea's `.value` feeds the measurement rather than the wrapper's `.textContent`, that the container's border and the textarea's scroll offset are both subtracted, and that the measuring element… *(more: docs/claude-notes.md)*

### Encryption

- Client-side AES-GCM encryption is implemented in `client/src/lib/` storage utilities.
- The server **never** receives plaintext note content for locally stored notes.
- **Reading more than one note decrypts them together, not one after another.** `decryptNotesInPlace` in `storage.ts` is what `getAllNotes`, `getNotesByFolder`, `getNotesByTag` and `getDeletedNotes` all go through; *(more: docs/claude-notes.md)*
- **The base64 walk cost more than the cryptography.** `Array.from(atob(s), c => c.charCodeAt(0))` is correct but allocates a boxed JS array of one number per byte; *(more: docs/claude-notes.md)*
- **The guard is the shape, not a stopwatch.** `bulkDecrypt.test.ts` spies on `crypto.subtle.decrypt` and asserts the peak number in flight equals the number of notes. *(more: docs/claude-notes.md)*
- **A profile beats a second guess.** After the two fixes above, a real CPU profile (Playwright driving real Chromium, `Profiler.start`/`stop` over the CDP session — not `pnpm test:e2e`'s own suite, a one-off investigation) of a cold reload and of typing, both against a seeded 300-note workspace, came back 78–86% idle… *(more: docs/claude-notes.md)*
- **A note's title was never encrypted, in any store.** Content has been AES-GCM encrypted at rest since this app had encryption at all; *(more: docs/claude-notes.md)*
- **Reading a title back is lenient in one direction, with no strict side.** A new `decryptTitle` helper borrows the asymmetry `readVersionContent` already uses for content — a title not shaped like ciphertext, or one that fails to decrypt, is handed back exactly as it was — but skips the "return null and refuse" half… *(more: docs/claude-notes.md)*
- **`getNoteVersions`/`getNoteVersion` decrypt the title eagerly now, given a key**, because `VersionHistory.tsx` renders `version.title` straight from their result with no decryption step of its own — the same reason `decryptNotesInPlace` decrypts before the notes list is ever rendered rather than leaving it to… *(more: docs/claude-notes.md)*
- **`restoreNoteVersion` was one encrypted-title feature away from writing ciphertext into a live note.** It read `title: *(more: docs/claude-notes.md)*
- **`reEncryptLocalContent` re-seals a title under the new key only when it is genuinely ciphertext under the old one**, and does not count a merely still-plaintext title in `leftAlone`. *(more: docs/claude-notes.md)*
- **Backups and the archive restore path needed no changes of their own.** `cloudBackup.ts`'s `buildArchive`/`restoreArchive` and `dataExport.ts` both read already-decrypted plaintext titles out of `getAllNotes` / `getAllNoteVersions` / `getDeletedNotes` and write them back through `saveNote` / `putNoteVersions` /… *(more: docs/claude-notes.md)*
- Prove it: *(more: docs/claude-notes.md)*

### Templates

- Templates live in `shared/templates.ts`; *(more: docs/claude-notes.md)*
- **`applyTemplateValues` had the exact hazard `extractPlaceholders`'s own doc comment already named, just unguarded on the write side.** `extractPlaceholders` deliberately skips a markdown link's label (`[Docs](url)`) — its regex checks for a following `(` and drops that match — because a link and a placeholder share… *(more: docs/claude-notes.md)*
- Prove it: *(more: docs/claude-notes.md)*
- **A typed custom name followed a previewed template that had been left behind.** `openPreview` resets `placeholderValues`, `brief` and `editedByHand` the moment a different template is opened — a different template means different blanks — but left `customName` alone. *(more: docs/claude-notes.md)*
- Prove it: *(more: docs/claude-notes.md)*
- **The preview's footer "Back" button was a stale "left open" item, and is closed.** It used to call `setPreviewTemplate(null)` directly and skip `closePreview`'s `inFlight.abandon()`; *(more: docs/claude-notes.md)*

### Testing

- Tests are co-located with the source file they test (e.g. *(more: docs/claude-notes.md)*
- Run `pnpm test` before committing. *(more: docs/claude-notes.md)*
- Use **Vitest** (`describe`/`it`/`expect`) — no Jest.
- **`pnpm test` is jsdom. `pnpm test:e2e` is a real browser**, and the two are not interchangeable, whatever the "not verified: *(more: docs/claude-notes.md)*
- **The store having a row is not the same as the row holding what you just typed.** `e2e/local-notes.spec.ts`'s first attempt polled `readStoredNotes` for "any note exists," which the blank template already satisfies the moment it is chosen — before a single keystroke. *(more: docs/claude-notes.md)*
- **A locator that matches text finds every place that text appears, not the one row you mean.** `getByText("Blank Note", { exact: *(more: docs/claude-notes.md)*
- **Playwright's own readiness probe does not send `Accept: text/html`.** This server's SPA fallback answers a plain GET to `/login` or `/app` with 404 and reserves the app shell for a request that says it accepts HTML — right for a browser, wrong for `webServer.url`'s bare health check, which read the 404 as "not up… *(more: docs/claude-notes.md)*

### Environment Variables

Create a `.env` file at the repo root — it is git-ignored, and there is no
checked-in template on purpose (see README, "Configuration"):

```env
# AI provider, server-side only. The one key the assistant, chat, voice
# transcription and template drafting all go through. The other three are
# optional and only needed to point at something other than the default:
# a different endpoint, and the model names to ask it for. Defaults live in
# server/_core/forge.ts.
BUILT_IN_FORGE_API_KEY=...
BUILT_IN_FORGE_API_URL=...
BUILT_IN_FORGE_MODEL=...
BUILT_IN_FORGE_TRANSCRIPTION_MODEL=...

# MySQL database. Leave it out and the server still boots: notes stay in the
# browser, and the routes that need a database log a warning and no-op.
DATABASE_URL=mysql://user:password@host:3306/dbname

# Signs session cookies, and derives the key that encrypts two-step
# verification secrets. Any sign-in needs it.
JWT_SECRET=...

# Server
PORT=5000
NODE_ENV=development
```

Every other variable is optional and gates one feature — Google sign-in, email,
reCAPTCHA, S3 backups — each of which reports itself unavailable when unset
rather than half-working. `render.yaml` enumerates the full set.

The exceptions are `JWT_SECRET` and `VITE_APP_ID` (which the server reads at
runtime as well as the client at build time). With `DATABASE_URL` set, a missing
secret means there is no key to sign a session with, and a missing app id means
sign-in succeeds and every request after it is refused, so `assertStartupConfig`
(`server/_core/startupChecks.ts`) stops the process at boot. Without a database
nobody can sign in, so smoke, e2e and static deploys run with none of them, and
`scripts/smoke.sh` holds both halves, each case from an empty directory so a
developer's own `.env` cannot supply what it leaves out. Email settings are warnings via `emailWarnings`: email is on only when
`EMAIL_API_URL`, `EMAIL_API_KEY` and `EMAIL_FROM` are all non-empty (whitespace
counts, so that is flagged), a password-reset send is not awaited and a failure
is only logged after the person was told a link is on its way, and a
registration inserts the account before it sends, so a URL `fetch` rejects (no
scheme, credentials in it, `ftp://`), a partial set, an `http://` URL carrying
the Bearer key in clear text, a bare origin with no path (a guess, worded with its
own exception), or email with no `PUBLIC_ORIGIN` for the links
(`appUrl` throws after the row exists) are all silent failures to anyone but the
person waiting. `emailKeyWeaknesses` covers the key: a newline, NUL or non-Latin-1
character makes `fetch` throw before sending (leading/trailing whitespace is
stripped and fine, checked against Node), and quotes, a doubled `Bearer ` or a
template word are guesses worded as what they would do. `googleWarnings` covers Google sign-in: it is on only when the ID, the secret
and `PUBLIC_ORIGIN` are all set, and the ID is compared with the token's audience
for exact equality (checked with jose), so whitespace or quotes in it fail after
Google has signed someone in; the `.apps.googleusercontent.com` suffix and the
`GOCSPX-` secret prefix are the two things it relies on about the format.
`recaptchaOffWarnings` warns, in production with a database, when neither key is set (registration, sign-in and password reset then have only the rate limiters); unset stays a supported setting, so it is a warning and silent in development. `recaptchaWarnings` covers the reCAPTCHA keys: with one of two set the check is
silently off (`isRecaptchaConfigured` needs both), and a secret Google rejects
fails closed by design, so it locks everyone out of email sign-in; the test
secret and test site key are built from pieces so no key-shaped literal sits in the
repo, and the length and prefix are deliberately not checked. The site key fails
in the browser instead: it is served as written, so one the widget cannot start
with leaves nobody able to tick the box and `EmailSignInForm` refuses to submit. `oauthServerUrlWarning` covers `OAUTH_SERVER_URL`, the axios `baseURL` for portal
sign-in (checked against axios: no scheme is `ERR_INVALID_URL`, a path is kept,
credentials become Basic auth and are printed by the "Initialized with baseURL"
line in `sdk.ts`); unset is left to that file's own error log.
`googleClientSecretWeaknesses` checks the secret, which is used only in the code
exchange (so a wrong one fails every sign-in at the last step) and is sent as
written; the format is deliberately not required (older secrets have no
`GOCSPX-` prefix), only the alphabet both share. `emailFromWeaknesses` checks `EMAIL_FROM` as one mailbox
(`address` or `Name <address>`), on the raw value because it goes into the JSON
body as written; a reserved or template sender domain is not flagged when the
provider URL is loopback. Cloud backup settings are warnings via `s3Warnings`:
backup is on exactly when `S3_BUCKET` is non-empty and the S3 client is built on
first use, so a bucket with a slash or scheme (`InvalidBucketName`), an endpoint
with no scheme, or a region with whitespace or a URL in it (all confirmed against
the real SDK) would first surface in the backup panel. `S3_REGION` or
`S3_ENDPOINT` set with no bucket is called out too. Credentials are deliberately
not checked: the SDK walks a chain, so a half-set pair in the environment does
not mean it will not find them elsewhere. The one exception is `S3_ACCESS_KEY_ID`
and `S3_SECRET_ACCESS_KEY`, which nothing reads (the SDK wants `AWS_ACCESS_KEY_ID` and
`AWS_SECRET_ACCESS_KEY`), so setting them is a warning via `s3IgnoredCredentialWarnings`,
bucket or not, naming the variables and never the values. `AWS_ACCESS_KEY_ID` is the name the SDK does read, and with a bucket set `awsCredentialWarnings` flags whitespace or quotes in it (the provider uses it as written, and a newline makes Node refuse the signed request) and a pair with only one half set (the SDK treats that as a miss and falls back to a profile or role); the secret gets the same whitespace and quotes check, worded differently because it is never sent but derives the signing key, so a mangled one fails as `SignatureDoesNotMatch`, and it is not compared with the id because MinIO's default root credentials are the same word twice; an absent pair is silent, and the id's alphabet is not judged because MinIO accepts almost anything. `AWS_SESSION_TOKEN` gets the same whitespace and quotes check (it travels in the `x-amz-security-token` header, where Node refuses a newline outright), a warning when it is set with neither half of the pair (the provider reads it only with a complete pair), and an `ASIA` key id with no token is flagged as temporary credentials missing their token (the prefix is from AWS's identifier documentation, from memory, so it is worded as what it would do). `AWS_REGION` is a warning via `awsRegionWarning`, though not for the reason its siblings are: `storage.ts` passes an explicit `region` to the client, and an explicit region beats the environment (checked against the installed SDK), so the name every AWS tool uses is never read. It is raised only with a bucket set and a value that differs from the region the client really uses (`S3_REGION`, else `us-east-1`), because Lambda and ECS set it on their own; the consequence for a bucket elsewhere is worded as a likely one, and neither region is repeated. `AWS_DEFAULT_REGION` is a warning via `awsDefaultRegionWarning`, with a bucket set: it is the AWS CLI's and boto's name, and the installed SDK never reads it for the region (checked: with no explicit region `AWS_REGION` resolves to its value and `AWS_DEFAULT_REGION` leaves "Region is missing"; it is consulted only to pick a defaults mode inside an AWS execution environment). So it does nothing even apart from `storage.ts`'s explicit region: the client uses `S3_REGION`, else `us-east-1`, and a bucket anywhere else is addressed in the wrong region. Raised only for a value that differs from the region the client really uses, and left to `awsRegionWarning` when `AWS_REGION` is set too, so it is never said twice; the consequence is worded as a likely one and the value is never repeated. `AWS_PROFILE` is a warning via `awsProfileWarnings`: the SDK's default chain skips the `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` pair whenever it is set (read in the installed `@aws-sdk/credential-provider-node`, and run against it with a throwaway credentials file in `startupChecks.test.ts`), so with both set the profile's keys win, with a profile that is not there there are no credentials at all and no fall-back to the pair, and an empty value counts as unset. The name is used as written, so padding or wrapping quotes name a profile that is not there. The SDK prints its own warning for the first case only when the first backup resolves credentials, and says a future version may prefer the pair. It is raised only with a bucket set, since a developer machine sets `AWS_PROFILE` for other tools, and whether the profile exists in the shared files is not checked: that is the filesystem, not the environment. The name is never repeated. `AWS_ENDPOINT_URL` / `AWS_ENDPOINT_URL_S3` are warnings via `awsEndpointUrlWarnings`, with a bucket set (checked by building the client the way `storage.ts` does and reading the request it would send): the explicit `endpoint` `storage.ts` passes with `S3_ENDPOINT` wins over both, even a broken one, so then they are ignored; without it the client follows `_S3` over the general one (empty is unset) and sends backups there with the bucket in the hostname, because `forcePathStyle` is only turned on with `S3_ENDPOINT`. That a single-host store cannot be reached that way is a guess, so a real `amazonaws.com` host is not flagged. A value the SDK refuses (no scheme, quotes, `ftp:`) fails at the first request, and `AWS_IGNORE_CONFIGURED_ENDPOINT_URLS` turns them off only when exactly `true`. Values are never repeated. `AWS_USE_FIPS_ENDPOINT` is a warning via `awsFipsEndpointWarnings`, with a bucket set (checked by building the client the way `storage.ts` does, which never sets `useFipsEndpoint`, and reading the request it would send): only the exact lower-case `true` turns FIPS on, so `TRUE`, `1`, `yes`, a padded or quoted `true` do nothing and backups go to the ordinary endpoint without a word (`false` and empty are the off switch); `true` with a custom endpoint, whether `S3_ENDPOINT` or an `AWS_ENDPOINT_URL*` variable the `AWS_IGNORE_CONFIGURED_ENDPOINT_URLS=true` flag does not switch off, is refused (`A custom endpoint cannot be combined with FIPS`), and so is a `cn-` `S3_REGION` (`Partition does not support FIPS`), each failing every backup at the first request. Values are never repeated. `AWS_USE_DUALSTACK_ENDPOINT` is a warning via `awsDualstackEndpointWarnings`, with a bucket set (checked the same way, `storage.ts` never setting `useDualstackEndpoint`): only the exact lower-case `true` turns dual-stack on, so `TRUE`, `1`, `yes`, a padded or quoted `true` do nothing and backups go to the ordinary endpoint without a word (`false` and empty are the off switch); `true` with a custom endpoint, whether `S3_ENDPOINT` or an `AWS_ENDPOINT_URL*` variable the `AWS_IGNORE_CONFIGURED_ENDPOINT_URLS=true` flag does not switch off, is refused (`Cannot set dual-stack in combination with a custom endpoint`) and fails every backup at the first request. A China region and FIPS both work with it (unlike FIPS alone with a `cn-` region), so neither is flagged. Values are never repeated. `AWS_S3_US_EAST_1_REGIONAL_ENDPOINT` is a warning via `awsS3UsEast1RegionalEndpointWarning`, with a bucket set: it is the old v2 SDK's switch between the global `s3.amazonaws.com` address and the regional one for us-east-1, and the installed `@aws-sdk/client-s3` never reads it (no installed `@aws-sdk` or `@smithy` package mentions it, and building the client the way `storage.ts` does gives `s3.us-east-1.amazonaws.com` for `legacy`, `regional`, junk and unset alike). So a value does nothing, and `legacy` does not give anyone the global address; that this matters to a firewall or proxy allowing only `s3.amazonaws.com` is a guess about their network, worded as one. Only whether it says `legacy` is reported, never the value. `AWS_EC2_METADATA_DISABLED` is a warning via `awsEc2MetadataDisabledWarning`, with a bucket set: the SDK's credential chain asks the instance metadata service (the EC2 instance role) last and skips it for any value except exactly `false` (checked in the installed `@aws-sdk/credential-provider-node`, and run against a local stand-in for the service that counts requests), so `0`, `FALSE`, `no`, `off`, a padded or a quoted `false` turn the lookup off and no request is made. Only values that read as off are flagged, since `true`, `1` and `yes` do what they look like; it is silent when something else finds the credentials (a complete `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` pair, `AWS_PROFILE`, or an `AWS_CONTAINER_CREDENTIALS_*` address). The consequence, no credentials at the first backup, is worded as one that applies if they are meant to come from an instance role. The value is never repeated. `AWS_CONFIG_FILE` is a warning via `awsConfigFileWarning`, with a bucket set: the SDK reads profiles and role settings from the file it names, uses the path as written (no trimming, no unquoting; only a leading `~/` is expanded, and a relative path is read from the working directory), and treats a file it cannot read as an empty config without an error (checked in the installed `@smithy/core` config loader, and run against it with throwaway files, a throwaway `HOME` and a profile that exists only in the file). So a missing file, a directory, a padded or quoted path, a bare `~` and a `$HOME/...` nothing expanded all find no profile. The check is the one thing that decides it, whether the file the SDK would open can be read (`isReadableFile`: readable and a regular file), so a path that works is never flagged, and a differential test pins that the warning is silent exactly where the SDK finds the profile. It is silent with a complete `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` pair and no `AWS_PROFILE`, because the chain takes the pair before it reads any file; with `AWS_PROFILE` set the consequence is worded as no credentials unless the profile is in the credentials file. The path is never repeated. The unreadable-file test is skipped when run as root, where every file is readable. `AWS_SHARED_CREDENTIALS_FILE` is the same check under its own name via `awsCredentialsFileWarning` (one shared `sharedFileWarning`, so the path rules and the silence conditions cannot drift apart): the same loader, the same treatment of a file it cannot read, and a differential test, run with the keys only in the file, both in a named profile and in the default one. It differs in what is lost: this file is where the default profile's keys live too, so the consequence is worded as no credentials from that file even without `AWS_PROFILE`, unless they come from somewhere else (an instance role or the environment). `AWS_WEB_IDENTITY_TOKEN_FILE` and `AWS_ROLE_ARN` are warnings via `awsWebIdentityWarnings`, with a bucket set: together they exchange a token file for a role's credentials, which is how a Kubernetes service account is given an AWS role (checked in the installed `@aws-sdk/credential-provider-web-identity`, and run against it with a local stand-in for STS that counts the exchanges). With only one of the two set the provider is skipped without an error and no exchange is attempted, so the chain goes on to the instance role; with both set and a token file it cannot read, the read error (`ENOENT`, `EISDIR`) ends the chain there instead of trying another source, so every backup fails with a file error. The path is used as written: no trimming, no unquoting and, unlike `AWS_CONFIG_FILE`, no `~/` expansion. It is silent with a complete `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` pair and no `AWS_PROFILE`, because the chain takes the pair first and never reaches this provider; with `AWS_PROFILE` set a profile that exists is used before it, and whether one exists is not checked, so the consequence carries that exception. The role ARN's shape is not judged, since only STS can say, and neither value is repeated. `AWS_CONTAINER_CREDENTIALS_FULL_URI`, `AWS_CONTAINER_CREDENTIALS_RELATIVE_URI` and `AWS_CONTAINER_AUTHORIZATION_TOKEN_FILE` are warnings via `awsContainerCredentialsWarnings`, with a bucket set: with either address set, the last stop of the SDK's credential chain asks it for credentials (ECS and EKS pod identity; checked in the installed `@aws-sdk/credential-provider-http`, and run against it with a local credentials server that records the `Authorization` header). The relative address wins when both are set, so the full one is never used. The full address goes through `new URL`, and one it cannot parse (no scheme, wrapping quotes, a leading `//`) throws `Invalid URL`, which ends the chain instead of moving on, so every backup fails. A parseable one is refused unless it is https or its host is loopback (`localhost`, `127.0.0.0/8`, `[::1]`), the ECS host `169.254.170.2` or the EKS host `169.254.170.23` / `[fd00:ec2::23]`, and a refusal makes no request and ends with no credentials; `containerHostAccepted` mirrors that rule, minus two range checks on the middle parts of a `127.` host that `new URL` has already made unreachable, and a differential test pins the warning to exactly the addresses the SDK uses. Whitespace around the address is trimmed by `new URL` and is fine. The token file is read on every request exactly as written (no trimming, no `~` expansion; a relative path is read from the working directory), and a read error ends the chain. The relative address itself is not judged: its host is fixed. This provider is the last stop, so it is silent with a complete `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` pair and no `AWS_PROFILE`, and with a profile or a web identity role set the consequence carries "unless an earlier source supplies credentials first", since whether those resolve is not checked. No address, path or profile is repeated. `AWS_DEFAULTS_MODE` is a warning via `awsDefaultsModeWarning`, with a bucket set, and the one AWS setting here whose failure takes the whole server down: the SDK takes `auto`, `standard`, `in-region`, `cross-region`, `mobile` or `legacy` (compared after `toLowerCase`) and THROWS on anything else, an empty value included, unlike most settings where empty means unset (checked in the installed `@smithy/core`). The throw is in a promise the client starts itself when it is built and nothing awaits, so it is an unhandled rejection, not an error from `send`: with the `send` inside a `catch`, a long-lived child process still exits with code 1, and this server installs no `unhandledRejection` handler. `storage.ts` builds the client on first use, so a bad value stops the server the first time cloud backup is used and again after every restart. A differential test runs that child process for each value and requires the exit status to match the warning. `ENV.awsDefaultsMode` is deliberately not defaulted to `""` like its neighbours, because an empty value has to be told apart from an absent one. It stays a warning, not a refusal, for the reason `PORT` and `DATABASE_URL` are the only fatal ones: refusing to start would break a deploy that works until someone opens the backup panel. `auto` is accepted and not exercised by the test, since outside AWS it asks the network for the instance region, which depends on where the test runs. The value is never repeated. `AWS_REQUEST_CHECKSUM_CALCULATION` and `AWS_RESPONSE_CHECKSUM_VALIDATION` are warnings via `awsChecksumWarnings`, with a bucket set: the SDK takes `WHEN_SUPPORTED` or `WHEN_REQUIRED` (compared after `toUpperCase`, so any case works) and ignores anything else without an error, falling back to the default `WHEN_SUPPORTED` (checked in the installed `@aws-sdk/client-s3`, and run against it, reading the checksum headers an upload and a download would carry: by default an upload carries `x-amz-checksum-crc32` and `x-amz-sdk-checksum-algorithm`, and only `WHEN_REQUIRED` drops them). So `never`, `false`, `0`, `true`, a padded or a quoted value change nothing, and an operator trying to switch the header off for an S3-compatible store finds it still sent. That a given store refuses the header is a guess about the store; that the value is ignored is certain, so that is what is reported. Empty counts as unset, and the value is never repeated. `AWS_MAX_ATTEMPTS` and `AWS_RETRY_MODE` are warnings via `awsRetryWarnings`, with a bucket set: `storage.ts` passes neither option, so the SDK's environment reading decides (checked in the installed `@smithy/core`, and run against it with a local server answering 503 and counting requests). `AWS_MAX_ATTEMPTS` goes through `parseInt`: a value that is not a number is ignored without an error (the shared config file's `max_attempts`, else the default of 3), a number with a tail is read up to the tail (`1e1` is 1 attempt, not 10; `2.9` is 2), and a negative number is one attempt and no retry, not unlimited; zero is also one attempt but says what it means, so it is not flagged. `AWS_RETRY_MODE` is compared exactly and in lower case: only `adaptive` selects the adaptive strategy, and `ADAPTIVE`, `legacy` and anything else give the standard one without an error. Neither stops a backup working, so the consequence is a retry behaviour nobody asked for; empty counts as unset and the values are never repeated. `BUILT_IN_FORGE_MODEL` is a warning via `forgeModelWarnings`: the name only goes into the JSON body of each request, so nothing can fail on the way out and every claim is a guess about what the provider would say, worded that way. Flagged are what a pasted model id does not have (whitespace inside it, wrapping quotes, a URL, angle brackets, a placeholder word); the alphabet is not judged, since ids run from `gemini-2.5-flash` to `anthropic/claude-3.5-sonnet` to `llama3.2:3b`. The half-configured state `forge.ts` describes is flagged too: `BUILT_IN_FORGE_API_URL` pointing away from the built-in provider with no model set, so the default model is asked of a provider that may not have it. Unset is silent, as is a URL that is the built-in provider's or cannot be read (its own check says so), and the transcription model is not checked. `BUILT_IN_FORGE_API_URL` is a warning via `forgeApiUrlWarning`, judged as the base `forgeUrl()` appends `v1/...` to (checked against Node's fetch on the URL it builds): no scheme or quotes, `ftp://`, credentials, a query or fragment that swallows the appended path, and an `http://` base to a real host; a base already ending in `/v1` is flagged as a guess (the doubled path is certain, the 404 is not), and unset is silent because it means the built-in provider. `OWNER_OPEN_ID` is a warning via `ownerOpenIdWarnings`: `upsertUser` grants the admin role on an exact `openId` match, and `sdk.ts` runs that upsert on every authenticated request, so it applies to email and Google accounts too, and a value that matches nobody promotes nobody in silence. Flagged are whitespace or quotes, more than 64 characters (the `openId` column is `varchar(64)`), an `email:` id that is not the lowercase UUID `emailAuth.ts` generates, and an address (a guess when bare, since a portal id's format is the portal's); unset is silent because it means no owner, and set with no database it has no effect. `BUILT_IN_FORGE_API_KEY` is a warning via `forgeApiKeyWarning`: it goes out as `authorization: Bearer <key>` (checked against Node's fetch on that header, same as the email key), and the server gates on truthiness, so a whitespace-only value counts as set and every request goes out with an empty token; a newline, NUL or non-Latin-1 character throws before anything is sent, while padding is stripped and fine, and quotes, a doubled `Bearer ` and a template word are guesses worded as what they would do; unset is silent because it is the off switch for AI. `BUILT_IN_FORGE_TRANSCRIPTION_MODEL` is a warning via `forgeTranscriptionModelWarnings`, sharing `modelIdProblems` with the chat model: it is a multipart form field, so nothing can fail on the way out and a bad name is only the provider's answer to a voice memo, worded as a guess. Another provider's URL with this unset is deliberately not flagged: `BUILT_IN_FORGE_MODEL` already warns about the URL, and a second warning would be noise for anyone who never records a voice memo. A `VITE_`-prefixed variable named like a credential is a warning via `viteCredentialWarning` (names only, never values; `ENV.viteVariableNames`): a segment of the name after the prefix is `KEY`, `SECRET`, `TOKEN`, `PASSWORD`, `PASSWD`, `CREDENTIAL(S)` or `APIKEY`, except `SITE_KEY`, `PUBLIC_KEY` and `PUBLISHABLE_KEY`, which are public by design. The claim is the exposure waiting for the next read, not a leak today: the client reads none (`clientSecrets.test.ts`), and a build with sentinel values in `VITE_FRONTEND_FORGE_API_KEY` and `VITE_TEST_SECRET` left both out of `dist/`. `DEMO_LIMIT_SALT` is a warning via
`demoSaltWarnings` when under 32 characters, plainly guessable (the
`secretWeaknesses` rules), or set with no database: it keys the HMAC the demo
limit stores in place of an IP address, and with a guessable salt a leaked
`demoSessions` table is reversed by trying all four billion IPv4 addresses
(about twelve core-hours, measured). Unset is the supported off switch. A `PUBLIC_ORIGIN` that cannot work as
one is a warning via `publicOriginWarning`: not an absolute http(s) URL,
credentials in it, a path/query/fragment that every `new URL(path, origin)`
consumer discards, or `http://` on a non-loopback host in production, where
`requireHttps` redirects to the same address forever. The message never repeats
the value. `RENDER_EXTERNAL_URL` is the same check under its own name, raised only when it is the value in use (`ENV.publicOriginVar`): `PUBLIC_ORIGIN` wins when set, and a differing Render URL then is the custom-domain case, so it is silent. Without the name a bad Render value would be reported as a `PUBLIC_ORIGIN` nobody set. `NODE_TLS_REJECT_UNAUTHORIZED`, `NODE_EXTRA_CA_CERTS` and `AWS_CA_BUNDLE` are warnings via `outboundTlsWarnings`: certificate checking for every outbound HTTPS request (the AI provider and its Bearer key, the email API and its key, the Google and portal sign-in exchanges, reCAPTCHA, the S3 backups) is Node's, and the claims were checked by running `fetch`, `https` and the installed S3 client against a local HTTPS server with a self-signed certificate, which the differential test regenerates with `openssl` (skipped where there is none). Exactly `NODE_TLS_REJECT_UNAUTHORIZED=0` turns checking off for all three, which is a production warning naming what travels over those connections; `false`, `no`, `off`, `00`, a padded or a quoted `0` look like the same switch and leave checking on, so a server with a private CA is still refused, which is a second production warning (a developer machine sets either for a local self-signed server, so neither is raised outside production). `NODE_EXTRA_CA_CERTS` trusts the certificates in the file it names (a relative path is read from the working directory), and a missing file or one with no `-----BEGIN CERTIFICATE-----` in it is ignored with no message at startup (checked), so the private CA it was meant to add is not trusted; that is warned about wherever it is set. `AWS_CA_BUNDLE` is the AWS CLI's name for the same thing and the installed SDK never reads it (no installed package mentions it; a store behind a private CA is refused with it set and accepted with `NODE_EXTRA_CA_CERTS` at the same file), so with a bucket and no `NODE_EXTRA_CA_CERTS` it is a warning. No value or path is repeated. `HTTP_PROXY` / `HTTPS_PROXY` are warnings via `outboundProxyWarnings` (names only, never values), and the server reads neither: checked on Node 22.22.0 with axios 1.20.0 against a local proxy, axios (the portal sign-in) follows `HTTP_PROXY` for `http://` addresses and `HTTPS_PROXY` for `https://` ones, either case with the lower-case name first, and honours `NO_PROXY`, while Node's `fetch` (Google, the AI provider, voice, email, reCAPTCHA, notifications) ignores both unless `NODE_USE_ENV_PROXY` is exactly `1` (`true`, `yes`, `0`, `" 1"` and `01` do nothing), and the S3 client's default handler never reads them. So behind a mandatory egress proxy the portal sign-in works and everything else times out, which looks like the providers being down; that, `HTTP_PROXY` without `HTTPS_PROXY` (axios does not use it for `https://` addresses, but `fetch` with the flag falls back to it, so the two stacks disagree), a flag value Node ignores, and a value that is not an `http(s)` URL are what is warned about. With the flag and such a value Node dies at startup before any of our code runs, so that case cannot be warned about here and the docs say so. `startupChecks.test.ts` pins all of it by running child processes against a local proxy, and skips the flag cases on a Node that lacks the flag. `ALL_PROXY` is judged on its own, because the flag does not help it: axios takes it as the fallback for both `http://` and `https://` addresses (either case, `HTTP_PROXY` / `HTTPS_PROXY` win, `NO_PROXY` applies, a bare `host:port` takes the scheme of the address called), but Node's `fetch` never reads it, with or without the flag, so on its own it proxies the portal sign-in and nothing else, and the generic advice to set `NODE_USE_ENV_PROXY=1` would be wrong for it (it needs `HTTPS_PROXY` as well). A value axios cannot use fails every portal sign-in call (junk with `ERR_INVALID_URL`; `ftp:`, `socks4:`, `socks5:` and `socks5h:` with `ERR_ASSERTION` for `http://` addresses, and for `https://` ones axios treats the SOCKS address as an HTTP proxy and the connection fails), and SOCKS is the usual reason `ALL_PROXY` is set, for curl; Node does not crash on it because `fetch` ignores it, so unlike the `HTTP_PROXY` case the warning can be raised. The same child-process tests pin it. `NO_PROXY` is judged by `noProxyWarnings` only when a proxy variable is set, and only for the three addresses the server dials (`OAUTH_SERVER_URL` through axios, `BUILT_IN_FORGE_API_URL` and `EMAIL_API_URL` through fetch): `noProxyExempts` reproduces each stack's matcher (axios: lower-case first, CIDR, loopback names cover each other, `host:port` entries; fetch: neither CIDR nor loopback aliasing) and a differential test runs real axios and `fetch` against it. A wrong entry fails toward the proxy, not toward a direct connection. Flagged are entries neither stack can match (`;`, a scheme, a trailing `/`, an IP prefix), CIDR with the flag, a local address that would still reach the proxy, and a bare parent domain (`example.com` does not match `api.example.com`). Values are never repeated. A `TRUSTED_PROXY_HOPS` that the parse
would read differently from how it looks (non-digits, whitespace, `1e1`) or
above 3 is a warning via `proxyHopsWarning`, which shares
`parseTrustedProxyHops` with `clientAddress` so the warning states what is
actually read. Too low collapses everyone into the proxy's bucket and too high
lets a caller pick their address; the docs once said the reverse. A `NODE_ENV` that is not exactly
`production` or `development` (unset included) is a warning via
`nodeEnvWarning`: every `NODE_ENV` check in the server compares to exactly
`production`, so `prod` or `Production` silently gets the relaxed cookie, HTTPS,
CSP and proxy-hop behaviour. `PORT` is fatal too when set to
anything but plain digits naming 1-65535 (`portProblem`), with or without a
database, because `resolvePort`'s `parseInt` binds `1e3` as port 1 and `0` as a
random port in silence. A `DATABASE_URL` that
cannot work (not a URL, not `mysql:`, no database name) is fatal too, via
`databaseUrlProblem`, because `getDb` swallows drizzle's throw and carries on as
a server with no database; its message never includes any part of the value. It
checks shape and what the driver makes of the `ssl` parameter (`databaseDriverProblem`,
`databaseTlsWarnings`), not reachability. A `VITE_APP_ID` that
cannot be a real id (whitespace, quotes, a URL, `<...>`, `undefined`, a
placeholder name) is a warning via `appIdWeaknesses`, not a refusal: there is no
format to check against, and nothing compares the value after sign-in, so a
wrong one costs portal sign-in alone. A `VITE_OAUTH_PORTAL_URL` the client cannot build a sign-in link from is a warning via `oauthPortalUrlWarning`, and the server never reads it: `client/src/const.ts` builds the link as `new URL(`${value}/app-auth`)` at build time, and the check judges the value that exact way (checked in Node: no scheme, quotes or trailing whitespace throw; `https://` parses as the host `app-auth`; a trailing slash gives `//app-auth`; a query or fragment swallows the appended path; leading whitespace is trimmed and fine), with a test that fails if the client's expression changes. It sees the variable only where the build and the runtime share an environment, as on Render, so it is a warning, not proof of what the bundle holds. Unset is silent because the client logs its own warning. A missing secret is
fatal; a short one (under 32 characters), or a longer one that is plainly
guessable, is only a startup warning (`configWarnings`) that never reports the
value. `secretWeaknesses` looks for a placeholder word, very few distinct
characters, a repeated short pattern and a long consecutive run, with thresholds
set against 50,000 random secrets of each common format (`openssl rand -hex`,
`-base64`, a uuid), none of which it flags. It cannot call a secret strong: a
long passphrase of ordinary words passes. The signer accepts a one-byte key, but
changing the secret signs everyone out and invalidates every two-step
enrolment, so refusing to start could force that on an operator whose deploy
works today.

---

## Key Features Reference

| Feature                            | Key Files                                                                                                               |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Rich-text editor                   | `components/RichTextEditor.tsx`                                                                                         |
| AI chat assistant                  | `components/AIChatBox.tsx`, `server/chat.ts`, `shared/chat.ts`                                                          |
| In-chat assistant actions          | `components/AIChatBox.tsx` (`QUICK_ACTIONS`), `server/chat.ts` (`ACTIONS`)                                              |
| Cancelling a request in flight     | `lib/inFlight.ts`, and the Stop button in `AIChatBox.tsx`, `AIAssistant.tsx`, `VoiceMemo.tsx`                           |
| Saved chat conversations           | `server/db.ts`, `drizzle/schema.ts` (`chatConversations`, `chatMessages`)                                               |
| Sidebar / folders                  | `components/Sidebar.tsx`                                                                                                |
| Version history                    | `components/VersionHistory.tsx`, `lib/storage.ts` (`createNoteVersion`, `readVersionContent`)                           |
| Collaborative sharing              | `components/ShareModal.tsx`                                                                                             |
| Invitations to a note              | `server/collab.ts` (`inviteCollaborator`), `pages/SharedWithMe.tsx`, `drizzle/schema.ts`                                |
| Real-time collaboration            | `lib/collaboration.ts`, `lib/collaborationClient.ts`, `hooks/useCollaboration.ts`                                       |
| Live cursors                       | `components/LiveCursors.tsx`                                                                                            |
| Presence indicators                | `components/PresenceIndicators.tsx`                                                                                     |
| Keyboard shortcuts                 | `lib/shortcuts.ts`, `components/ShortcutsModal.tsx`, `hooks/useKeyboardShortcuts.ts`                                    |
| Command palette                    | `components/CommandPalette.tsx`, `pages/NotesApp.tsx` (`commandPaletteActions`)                                         |
| Template selection                 | `components/TemplateSelector.tsx`, `shared/templates.ts`                                                                |
| AI drafting of template blanks     | `server/templateDrafting.ts`, `server/routers.ts` (`templates.draftBlanks`)                                             |
| Recently deleted                   | `components/RecentlyDeleted.tsx`                                                                                        |
| Voice memos                        | `components/VoiceMemo.tsx`                                                                                              |
| Server-side notes                  | `server/db.ts`, `server/routers.ts`, `drizzle/schema.ts`                                                                |
| tRPC setup                         | `server/_core/trpc.ts`                                                                                                  |
| Login page                         | `pages/Login.tsx`                                                                                                       |
| Deploys with no server             | `lib/localMode.ts`, `components/NoServerNotice.tsx`, `components/DemoExpiredDialog.tsx`, `App.tsx`                      |
| Email + password sign-in           | `server/emailAuth.ts`, `server/password.ts`, `server/email.ts`, `components/EmailSignInForm.tsx`                        |
| Google sign-in                     | `server/googleAuth.ts`, `server/googleRoutes.ts`                                                                        |
| Robot check (reCAPTCHA)            | `server/recaptcha.ts`, `components/Recaptcha.tsx`                                                                       |
| Session minting (one 2FA gate)     | `server/session.ts`                                                                                                     |
| Account deletion                   | `components/AccountSettings.tsx`, `server/accountDeletion.ts`, `shared/account.ts`, `lib/localErasure.ts`               |
| Exporting everything               | `lib/dataExport.ts`, `components/AccountSettings.tsx`, `server/routers.ts` (`account.export`)                           |
| Sync, and saying whether it worked | `lib/syncState.ts`, `lib/syncService.ts`, `hooks/useNotes.ts`, `components/SyncIndicator.tsx`                           |
| Keeping both sides of a conflict   | `lib/syncBaselines.ts`, `lib/syncService.ts` (`mergeNotes`, `conflictCopy`), `components/ConflictNotice.tsx`            |
| Keeping the open editor in step    | `lib/openNote.ts`, `hooks/useNotes.ts` (`persistPendingLocally`, `runSync`)                                             |
| Carrying the key to another device | `lib/recoveryPhrase.ts`, `lib/keyImport.ts`, `lib/storage.ts` (`reEncryptLocalContent`), `components/EncryptionKey.tsx` |
| Two-step verification              | `server/totp.ts`, `server/twoFactor.ts`, `server/rateLimit.ts`, `components/TwoFactorSettings.tsx`                      |
| Session scopes                     | `server/_core/sdk.ts` (`full` vs `pending_2fa`)                                                                         |
| Real-browser smoke test            | `e2e/local-notes.spec.ts`, `e2e/helpers.ts`, `playwright.config.ts` (run with `pnpm test:e2e`)                          |
