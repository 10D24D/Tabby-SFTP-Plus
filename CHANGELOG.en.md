# Changelog

All notable changes to **tabby-sftp-plus** will be documented in this file.

**[中文](https://github.com/10D24D/Tabby-SFTP-Plus/blob/main/CHANGELOG.md) | English**

## [3.3.0] — 2026-11-30

### ✨ Added

- **Hideable toolbar button** — A new setting hides the SFTP+ toolbar button; the panel still opens with the hotkey. On local terminals the 40px spacer above the prompt is removed as well, so the command line returns to the top row.
- **Compare two files side by side** — Select one file in each pane and choose Compare files: paths, sizes, modification times and content digests are listed side by side with a same / different / cannot-compare verdict. Different sizes skip hashing; a missing digest never leads to a guess.
- **Transfer reliability settings** — Automatic retry count, resume unfinished transfers after restart, three bandwidth modes (transfer / browse / smart) and automatic reconnect with an interval. All are off or unthrottled by default.
- **Retries are fully visible** — The transfer log shows automatic attempts as N/M and flags an existing target on resume; manual retries confirm before overwriting, each retry state has its own label, and automatic resumes never interrupt with a dialog.
- **Delete individual log entries** — Transfer history entries can be removed one by one; the Clear button counts the active filter scope instead of being wrongly disabled, and the delete menu item uses readable text on a transparent background.
- **More accurate progress and speed** — Folder transfers show a file-count percentage alongside bytes, so thousands of small files no longer appear stuck near zero; total speed is shown, and speed / ETA catch up to the real value much sooner.

### 🎨 Improved

- **Cleaner editing and transfer records** — Opening a file no longer adds an edit-load entry and saving is logged as an upload; the log filter no longer offers legacy options and old entries display as upload / download; the address bar leaves the caret at the path end.
- **Drag-out tips only when relevant** — The packed-ZIP notice moved from drag start to the moment files actually land on disk, so dragging inside the panel no longer reports a ZIP that was never made.
- **Consistent conflict dialog buttons** — Cancel moves from the far left to the far right, matching the primary-action / cancel layout used by other dialogs; the button row is right-aligned while the batch-action row is unchanged.
- **Panels no longer drift in small windows** — When the container is narrower than the minimum size it is clamped to the available width, so dragging, resizing and restoring the default never push the panel to the top-left corner; the default size aligns with the minimum and only the insufficient dimension shrinks when the window gets smaller.
- **Transfer log dialog resizes smoothly** — A custom drag handle replaces native resize: dragging no longer stutters, there is a minimum width and height so it cannot collapse to a sliver, and the size is remembered; the dialog height stays constant whether the list is long or empty.
- **Labels give way to navigation when compact** — In a narrow panel the top-bar buttons fold into the ⋯ menu and the connection label is hidden, then restored when widened; the connection picker keeps a usable entry in the top bar.

### 🐛 Fixed

- **Downloading a growing log file** — Downloads snapshot the size recorded when the file was opened and stop once that many bytes are written, instead of failing when the file grows during the transfer.
- **System open still available when the editor gives up** — When a file exceeds 5 MB or fails to load, the dialog keeps an Open in system action that downloads the original file to a temporary copy and launches the default application.
- **Resize handle no longer misfires** — Clicking the handle without dragging no longer changes the panel size; temporary sizes in small windows are no longer saved and pollute other window sizes; maximize / restore now switch instantly instead of animating.
- **Viewer and editor close buttons aligned** — The top-right close buttons now have the same red hover as other dialogs, minimize / maximize stay neutral, and the disabled state does not light up.
- **Pin button no longer shows a false hint** — Pinning a top-bar item no longer pops up the "not enough space, switched to a single pane" layout notice.
- **Transferring file names no longer truncated at 180px** — Names now fill the available panel width instead of being capped at 180px with ellipsis; narrow panels still truncate with a hover tooltip.

## [3.2.1] — 2026-11-20

### 🐛 Fixed

- **Back / Forward no longer skips a level or gets stuck** — Three causes fixed together: after restoring the last path, the first jump now leaves a usable Back entry (previously the stack held only the folder you just entered); clicking a breadcrumb level now goes straight to that folder as a whole, instead of landing on its parent first, entering the target and leaving an extra level behind; re-entering the same folder no longer adds duplicate entries, so Back does not sit in place and Forward does not light up for nothing.

### ✨ Added

- **Address bar clear button** — A × on the right inside the path field clears the text without leaving edit mode; the caret stays in the field so you can retype right away.

### 🎨 Improved

- **Consistent icon shapes** — Maximize and restore now share one shape set (a whole square plus a tab in the top-right corner) across the main panel and both file dialogs, so the square does not jump in size when toggling; the breadcrumb ✎ and the field × sit on the same vertical line at the same size; the filter bar ✓ / × share one glyph and center vertically with the field; the panel’s close button is now an SVG from the same family as minimize / maximize.
- **Cleaner dialog titles** — The editor and viewer windows show only the file name, without the “Edit — ” / “View — ” prefix (the unsaved * marker stays).
- **Quieter image viewer pager** — Fixed at 0.72 opacity; hovering no longer turns the whole bar solid, only the hovered arrow highlights.

## [3.2.0] — 2026-11-19

### ✨ Added

- **Path breadcrumbs** — The address bar now shows a clickable trail of path levels: click a level to jump there, or click the “›” between levels to pop up that folder’s subfolders and jump straight in. When the path is too long the leading levels collapse into “…”, which lists the hidden ancestors when clicked. Click empty space or the pencil at the end to type a path instead; leaving the field returns to breadcrumbs.
- **Drag files out to the system** — Drop a file on the desktop or File Explorer and get a real copy right where you let go; remote files are downloaded on drop. A single selection lands one file, multiple selections are packed into one archive, and holding Alt lands them as separate files. Inter-pane dragging is unaffected, and it can be turned off in Settings.
- **Download to folder** — Right-click selected files and pick a local folder to save them as separate files, with the full path visible in the transfer log.
- **Cancel a drag with the right mouse button** — Changed your mind mid-drag? Press the right button to cancel: releasing copies nothing, moves nothing and lands nothing on the system, and the UI tells you it is cancelled. (The Alt+drag system-level multi-file channel still uses Esc.)
- **Full-row selection and header underline** — Settings ▸ Table gains two switches: turning “Full-row selection” (on by default) off keeps the highlight to the last column and lets you right-click the empty area for the pane menu; the header bottom border follows full-row selection by default, freezes once you toggle it manually, and can be reset to follow again.
- **Remember the panel size** — The header menu can save the current pane size as the default or restore the factory size, so you no longer drag it every time.

### 🎨 Improved

- **Layout is per tab** — Switching layout from the pane header now affects only the current tab instead of everything; Settings states that the values there are the default and offers one-click clearing of per-tab layouts.
- **Clearer transfer log** — Drag-outs are logged per file, with the destination shown as “Drop folder / filename”.
- **Cleaner grouped view** — Grouped lists no longer draw duplicated column dividers, so a group reads as one block; ungrouping brings the borders back.
- **The “Column borders” toggle is greyed out while grouped, with the reason on hover** — The toggle is unavailable in grouped view and a tooltip explains why (24 languages), so it no longer looks broken.

### 🐛 Fixed

- **Ctrl / Shift multi-select now behaves like Explorer** — Seven issues fixed at once: Shift no longer drags unrelated files into the selection, Ctrl+Shift can select a range, losing the selection anchor no longer clears everything, the right pane picks ranges in on-screen order after grouping, modifier clicks no longer open files, Ctrl+click on a group header no longer drops other groups, and selections inside collapsed groups survive rubber-band appends.
- **Closing a panel no longer deletes other panels’ drag-out temp files** — Files with the same name but different sources no longer stand in for each other, so what you hand over matches what you picked.
- **Batch downloads no longer land fewer files when names collide** — Numbers are added automatically, so the count matches your selection.
- **More reliable resume** — A partial file that does not match the pause point is discarded and re-downloaded instead of producing a broken file.
- **Timestamp renames no longer overwrite files just transferred in the same batch** — Collisions step aside automatically.
- **“Write current path permanently” no longer reports false success** — Unsupported shells such as fish / csh now fail honestly and sync is turned off.
- **More robust with unusual names and paths** — Odd characters in reported remote paths are cleaned up, and custom icon names are confined to the icon directory.

### 🔒 Security

- **The download service is local-only** — Other websites can no longer read files you drag out or download.
- **Archives are inspected before extraction** — Out-of-bounds paths, symlinks and hardlinks are rejected, so a malicious archive cannot write outside the target folder.
- **Imported settings backups are validated** — Paths, colors and icon names are checked against an allowlist, so a malicious backup cannot change your UI or paths.
- **Recursive delete and the file list gained dangerous-name protection** — System folders are not deleted by accident, and oddly named entries are no longer treated as ordinary files.

### 🔧 Technical / Build

- New build-time check on setting wiring, so a switch can no longer exist without taking effect.
- 24 language packs synced (541 keys verified).
- Version bumped to **3.2.0**.

## [3.1.0] — 2026-10-28

### ✨ Added

- **Scheduled list refresh** — Settings ▸ "Functional" adds a toggle (off by default) and interval (5–3600s, default 60): when on, the panel re-reads the current directory on both panes at the interval, without stealing focus or flashing blue.
- **List-refresh flash toggle** — Settings ▸ "Functional" adds a toggle (on by default): turning it off removes the fade-in flash when switching folders / refreshing.
- **Refresh list after QuickCmd+ command** — New (off by default): after a QuickCmd+ command runs, the SFTP+ panel auto-refreshes the current directory so newly produced files appear immediately; sub-option "Refresh window (seconds)" (default 10). Both sides default off and name each other, so enable on both SFTP+ and QuickCmd+.
- **Drop only into current directory** — New toggle (on by default): on cross-pane / OS-explorer drags the target is always the pane's currently open directory, preventing files from being silently dropped into a subfolder; when off, the old behavior returns with a "Drop into this folder" hint.
- **Transfer log: filter by connection** — The transfer-log dialog gains a "Filter by connection" dropdown.
- **Transfer log: CSV export** — Export is now JSON / CSV selectable; CSV includes a UTF-8 BOM and Chinese headers for Excel, and both formats export only the current filtered results.

### 🎨 Improved

- **Customizable top bar: the overflow (⋯) menu is draggable** — ⋯ joins the "Customize top bar buttons" list and can be dragged anywhere on the bar; on upgrade it lands left of ✕ by default.
- **Tamed focus rings inside the panel (Chromium 132+)** — Fixed the orange UA focus ring appearing around scrollable areas on Tab in newer Chromium, without affecting keyboard focus cues.

### 🐛 Fixed

- **Asymmetric remote-pane flash gating** — The remote pane still flashed during auto-refresh etc.; both panes now share unified gating, consistent on both sides.
- **Linked-bookmark jump didn't persist the path** — After clicking a linked bookmark the current directory is now remembered (fixes returning to the old directory after restarting Tabby).
- **Dropdowns / inputs unclickable after a confirmation** — In-panel irreversible confirmations now use a custom modal instead of the system confirm/alert, which could drop focus in some environments (e.g. the filter box going dead after clearing the transfer log).
- **Local recursive delete aborted on a child failure** — Deleting a local folder no longer stops remaining cleanup when one subfolder fails.

### 🔧 Build

- Version bumped to **3.1.0**.

## [3.0.0] — 2026-10-22

### ✨ Added

- **Free endpoint combinations (the headline of this release)** — the panes are no longer fixed to "left local + right remote": each pane can host the local disk or any remote connection, giving local↔remote, local↔local, remote↔remote (even across connections) and remote↔local; upload/download follows the actual endpoints, same-kind panes offer a direct "transfer", and drag, context menu and paste share one channel, with selection, arrow keys, type-ahead and scroll-into-view all wired to the new slots, plus path memory and bookmarks tracked per connection.
- **Connection picker** — switch either pane's endpoint from the top bar: open SSH tabs and not-yet-opened profiles are listed, each row has a minus button to close that connection (the panel's own tab stays open), and rows are tagged "current / other pane / not opened".
- **Reworked connection recovery** — reconnect now happens in the existing tab (no duplicate tabs); it runs in the background without stealing focus (no white flash), the list stays empty with a "Waiting for connection <name>" hint while connecting, and the previous directory is restored afterwards.
- **Top bar connection label** — show either account@host or the profile alias, falling back to account@host when no alias exists.
- **"Pinned" and overflow menu for top bar buttons** — pinned buttons stay inline; with "⋯ menu" on the rest move into it. It lists **every** button, each row with a pin to move it in or out. Close can be hidden or moved there once a panel hotkey is bound (else it stays). "Reset top bar" included; enable/disable and drag-reorder as before.
- **Connection picker trigger** — top bar label, pane endpoint badge, or both.
- **Panel opacity** — adjustable from 0.5 to 1 (overlay and dialogs together), 50 percent minimum; the font-size slider now sits right below it as a peer row instead of under its own heading.
- **Fourth path mode: "Mirror path"** — alongside "Off / Remember / Follow terminal", both panes can now be locked to the same directory so one follows the other; available only when both panes are local or both remote — otherwise the cycle skips this step and says why. A mode picked in the panel is saved for that connection; the "Default Path Mode" setting only applies to new connections that have no saved choice.
- **Three bookmark sort modes** — the list switches between drag order / by usage / by name via the icon button in the popup footer (the same segmented control lives in "Customise bookmark panel"); name order is natural, so `ch2` lands before `ch10`; usage mode counts clicks and the settings page offers a one-click reset.
- **"Keep panel open" pin in the bookmark popup** — a pin next to the sort button: pinned keeps the popup put — clicks elsewhere, scrolling, right-click, box-select or window resize won't close it; only "Close", ★ again or Esc does, while unpinned closes on select. Pinned also lets both panes keep their popup **open at once**; a resize re-anchors each popup to its own pane at your dragged size, and a pane the layout hides parks its popup until there is room. Same option as "Close the bookmark panel after selecting" in settings.
- **Configurable rename style for conflicts** — choosing Rename on a conflict no longer always appends a random suffix: duplicates are numbered by default (`report (1).docx`, `report (2).docx`, skipping numbers already taken in the target folder), and the Transfer section in settings can switch to timestamps or random suffixes.
- **Resizable bookmark popup** — drag the left or bottom edge to resize (220×140 minimum); double-click a handle to reset (left resets width only, bottom resets height only, corner resets both); the size is remembered for next time.
- **Linked bookmarks** — a bookmark can carry a "linked path": clicking it navigates this pane and moves the other pane to that path; the target is checked first, and a missing directory is reported instead of jumping; such rows carry a "Linked" badge. Off by default, enabled in "Customise bookmark panel".
- **Bookmarks are now "Scoped / Global"** — the old "+Local" button is now "+Scoped" and binds to the current tab's connection, including local tabs; both the new-bookmark bar and the right-click editor can switch between the two, and group titles plus the settings hint follow the same wording.
- **Locate from the address bar** (issue #26) — paste an absolute path into the address bar and press Enter: a trailing directory opens, a trailing file jumps to its parent folder and gets highlighted (selected + scrolled to centre + amber outline flash for about 1.3 s), and a path that does not exist leaves you in the parent folder. Works with the left-local, left-remote and right-pane-local layouts.
- **"Apply changes immediately" toggle** — can be switched to "only after closing and reopening the SFTP+ panel", handy when changing many options at once; immediate apply stays the default.
- **"Edit in System" from the viewer** — a new button beside "Open in System" turns the current preview into the in-panel editor and opens the same local copy in your OS editor; when an external edit leaves changes un-uploaded, the editor border and Save button light up instead of a yellow banner; saving keeps the editor open.
- **Support link** — a "Treat me to a coffee" entry now sits right before the Star link in the About section of settings and opens the Ko-fi page in your browser; the same entry is added to the hide-author confirmation dialog and the README.

### 🐛 Fixed

- **The bookmark popup occasionally flashed a 1px line** — list rows are now reused by identity instead of being rebuilt on every change detection pass.
- **Deleting locally to the trash was slow** — batching now runs in a single process instead of spawning one per file.
- **Reconnect lost the last visited folder** — a not-yet-ready channel was treated as "folder missing", pushing the path to root and overwriting the memory; now only a genuinely unusable folder falls back, and reconnect keeps the folder you left.

### 🔧 Build

- Version bumped to **3.0.0**.

## [2.4.1] — 2026-10-01

### 🐛 Fixed

- **Column settings were lost when Tabby was closed right after editing** — visibility, order and column width now save to config immediately instead of only on exit (previously they reverted after a restart).
- **Grouped views left a gap at the right edge of a group header row** — header rows now line up with file rows when the combined column width exceeds the pane.
- **The bookmark popup's inset was reversed on one side** — the local popup overlapped the splitter and the remote one fell 1 px short, so side-by-side views did not line up; the two offsets are now swapped.
- **The top bar overflowed at the minimum pane size** — the maximize button was half cut off and the close button disappeared entirely; the minimum width is now 420 px (was 360 px) and top-bar buttons yield first.
- **A slightly narrow, very short pane was misdetected as stacked** — e.g. an 895×322 pane left both halves with a single row of content; "too short" is now evaluated first.
- **A focus ring appeared after clicking an icon button and then pressing an arrow key** — the close button also kept a clipped ring after being dragged away; all focus states are now suppressed.
- **Plugin log lines had no marker in the shared log.txt and were split apart by extra arguments** — each line now starts with `[SFTP+]`, is merged into a single line, and errors carry their location plus the first stack frame.
- **A `debug: stat` line appeared in log.txt every 10 seconds while idle** — the heartbeat probe now goes through the lower-level channel and no longer triggers host logging.

### 🔧 Build

- Version bumped to **2.4.1**.

## [2.4.0] — 2026-09-29

### ✨ Added

- **Grouped file list** — group by Name / Date modified / Type / Size. Dates bucket into Today · Yesterday · This week · This month · This year · A long time ago, sizes into six buckets, names by initial range. Headers collapse individually or all at once (expand / collapse all).
- **Keyboard support in grouped views** — ↑/↓ stops on group headers; clicking a header or pressing Enter selects/deselects the whole group; Shift+↑/↓ range selection follows display order, so collapsed groups are never picked up.
- **Five transfer channel modes** — Smart / SFTP only / TAR only / Prefer SFTP / Prefer TAR, replacing the former "Fast mode" and "Tar packing acceleration" toggles.
- **Batch packing for multi-selection** — selecting two or more entries under the same parent (folders and loose files mixed) produces one archive transferred in a single pass; if any target already exists the whole batch returns to the per-entry conflict flow, and a single file always goes file by file (intentional).
- **Pre-flight check for a missing target directory** — instead of failing outright, choose create and transfer / use the current directory / cancel.
- **Estimated time remaining in the transfer queue** — hidden while queued, paused or auto-skipped as duplicate; after 15 seconds without byte progress the speed is reported honestly as `0 B/s` and the remaining time becomes `∞`.
- **Viewer / editor improvements** — virtualized line rendering for large text (fixes the white screen on big logs, issue #23); a line-numbers toggle (on by default); overwrite confirmation when a remote file changed under you; a notice that a truncated preview can be opened in full via "Open in System".
- **Automatic layout degradation with a stated reason when the panel is too small** — the title bar reads "preferred → actual (too narrow / too short / too small)".
- **"Locate current bookmark"** — jumps to the bookmark matching the current directory, and says so when there is none.
- **Three new bindable panel hotkey actions** — Open (local), View, Edit, empty by default so they steal no keys.
- **Context-menu items can be disabled** — file actions and "Group by" can be hidden (previously only reordered); "Expand/collapse all groups" moved into the "Group by" submenu.
- **Feedback entries in Settings** — Report a Bug / Feature Request route to the matching issue template for the current UI language and pre-fill the Tabby version, OS, frontend type and installed plugin list (no private fields). A new English issue template shares byte-identical field ids with the Chinese one.
- **Clear notices for permission failures and duplicate requests** — unreadable permissions, failed chmod and duplicate transfer submissions all report explicitly instead of failing silently.

### 🎨 Improved

- **Hotkeys can be bound to the mouse middle button and wheel up / wheel down** — optionally combined with `Ctrl` / `Alt` / `Shift` / `Win` (e.g. `Alt+Wheel up`); recording no longer scrolls the Settings page and triggering is throttled to 150 ms. A bare wheel steals file-list scrolling, so a notice is shown after saving.
- **The "Layout" section's sub-sections were reordered** to toolbar → context menu → bookmark panel → table style → font, grouping the three panel-content customizers together.
- **"Caret width" became "caret shape" with three presets** — block / beam / underline, using the same values as Tabby's terminal cursor; the default is still beam, so the look is unchanged after upgrading.
- **The font-size slider and its value are right-aligned** — matching the other rows' control edge.
- **Toolbar and context-menu customizer rows are unified** — both exactly 34 px tall, and context-menu rows now use the same dashed border as the toolbar chips.
- **Data export is per-category** — nine categories (Language / Theme / Layout / Object icons / Other / Transfer settings / Hotkeys / Bookmark data / Transfer logs), all selected by default; "Transfer logs" was split out of the former "Bookmarks & logs", and unselected categories are not written at all.
- **"Skip" is highlighted in green when both sides are identical** — matching Enter's default action, so the solid-red Overwrite is not hit by mistake.
- **Transfer-queue and transfer-log tags now share one palette** — the progress bar spans the full row, the remaining time no longer occupies a fixed slot, and the log dialog's "Clear" is disabled when there is nothing clearable.
- **Stutter while holding Shift+↑/↓ to extend a selection in grouped views** — arrow keys now use `runOutsideAngular` (one panel change detection per step), selection visuals are incremental, and scrolling plus the navigation sequence use cached lookups.

### 🐛 Fixed

- **"Clear data" left data behind** — "Panel hotkeys" is a structural member in Tabby's config proxy, so assigning it threw and was swallowed, leaving the 28 keys after it uncleared and skipping the browser-cache cleanup and completion notice. Each key is now individually guarded, structural members are written leaf by leaf, and the Tabby-level "panel toggle hotkey" is cleared too.
- **The conflict digest for same-pane pastes always showed "—" on one side** — the two path fields of a same-pane conflict are the target and source on the *same* side, so picking the channel by field name always got one end wrong; the channel is now picked by the side each path is actually on, which also lets these conflicts report "contents are identical".
- **Heartbeat recovery and directory refresh failed repeatedly, flooding log.txt** (issue #25) — a refresh hitting a dead channel now silently opens a new sub-channel and retries once; recovery notices appear only when an in-flight transfer was really interrupted; recovery logging is throttled and probe failures drop to debug; repeated recoveries back off.
- **"TAR only" contradicted its own name** (three fixes) — ① silent fallback to per-file when packing is unavailable now fails hard with a reason and a remedy; ② picking Overwrite for an uploaded directory still used SFTP (against the on-screen hint), now symmetric with downloads; ③ the catch-all failure was split by location into local pack / remote pack-or-extract / local extract, with file-name encoding failure listed separately.
- **A packed directory download reported "packing or extracting failed" after finishing** — remote GNU tar wrote non-ASCII names in the `gnu` format and Windows bsdtar decoded them as GBK, corrupting paths. Remote packing now uses `--format=pax` (probed, with fallback) and local extraction adds `hdrcharset=UTF-8`; local tar is pinned to `System32\tar.exe` (MSYS GNU tar misreads drive-letter paths as `host:path`) and stderr is captured with the failure.
- **Transfers that really used the packing channel showed ⇄SFTP** — channel attribution rode on the side effect of a size-backfill callback; it is now declared explicitly when the packing channel takes over.
- **Changing "Transfer channel mode" in Settings had no effect** — the object is built once and reused, and the mode had been captured as a construction-time snapshot; it is now read live on every access.
- **Heavy downloads made the heartbeat declare a healthy session dead → "every download fails"** — the probe shares the same multiplexed channel as the data, so a saturated download always timed it out, and a single timeout ended the session. Only consecutive failures count now (roughly 30 s idle, 120 s with transfers in flight), plus a byte-progress clock, timeouts excluded, and single-flight probes.
- **Enabling packing acceleration starved the server and caused cascading SFTP timeouts** — the remote pack moved from `tar czf` to `tar cf` (jar/zip are already compressed), runs under `nice` / `ionice`, and the directory-size scan now runs serially after packing.
- **Slow merge-overwrite finish; a single ENOENT invalidated a whole archive** — the finish step is now read-only from the source, tolerant and fully accounted (ENOENT is "skipped", and the target directory is never deleted); dropping a redundant per-file delete took the finish step for a 288-file tree from 31.4 s to 0.33 s.
- **The same transfer submitted twice made both streams fail** — an in-flight slot table keyed by connection + direction + target intercepts duplicates and reports "already in the transfer queue".
- **Picking Overwrite in the directory conflict dialog crashed the renderer (black screen)** — the task-scope mechanism triggered a process-level V8 abort; it now deliberately takes its degraded path (see Known limitations).
- **Concurrent directory tasks in one panel: cancelling an older task killed a newer one** — all three directory-task entry points create their own cancel reference, and child streams register against the explicitly passed one.
- **Resume integrity check; "empty file succeeds instantly"** — with an unknown total size a remote `stat` now verifies completeness before committing, and the size read is validated for finiteness so `undefined` / `NaN` is no longer folded to 0.
- **Speed display was off in extreme cases** — a speed window now has an upper bound (over 5 s only advances the baseline), and pausing no longer zeroes the smoothed rate.
- **Symlink badges hung below the row box** — the badge moved up 2 px to align with the icon box, while the icon itself stays centred in the row.
- **Space cannot be typed in the terminal after enabling the plugin** (issue #24) — keystrokes are never hijacked while focus is on the terminal, and type-ahead only consumes Space/letters when the file list itself has focus.
- **The residual claim in issue #17 that the panel steals Cmd/Ctrl+C/V was disproved** — the panel takes over clipboard shortcuts only while focus is inside it, which is intentional (Ctrl+C inside the panel must never send `^C` to the terminal); behaviour is unchanged.

### 🌐 i18n

- Added **103 message keys × 24 locales** covering the grouped list, the five channel modes, missing-target pre-flight, estimated time remaining, the split packing-failure reasons, too-small-panel notices, feedback entries, wheel hints and caret shape. Chinese and English are complete; other locales fall back to English.

### 🔧 Build

- **webpack build mode now defaults to `production`** — it previously defaulted to `development` while `npm run build` never set `NODE_ENV`, so published bundles were unminified; set `NODE_ENV=development` for development builds.
- `prebuild` now runs `check-i18n` — verifying that every i18n key referenced in the source exists in the base locale (a missing key makes `t()` return the key itself, so `|| 'fallback'` never triggers).
- Four new leaf modules: `core/session-errors.ts` (channel-level failure detection), `core/transfer-progress.ts` (byte-progress clock), `core/task-scope.ts` (per-task cancel reference) and `core/grouping.ts` (bucket splitting and display-row generation).
- Local temporary files now live in `<parent>/.sftp-plus-tmp/` on the same volume as the target; remote tarballs and extract directories are named `<name>.sftp-plus-tar-<6 random chars>`.
- Version bumped to **2.4.0**. The **2.3.2** section written earlier was never released (no npm version, no git tag) and has been merged into this one rather than leaving a phantom release.

### ⚠️ Known limitations

- **With several concurrent directory tasks in one panel, cancel attribution can still be wrong in extreme timings.** This release intended to bind cancel references to the async call chain via `AsyncLocalStorage`, but reading the store inside the Electron renderer triggers a process-level V8 abort (proved by a crash dump), so it deliberately degrades to "per-task cancel reference, passed down explicitly". Restoring the switch in `core/task-scope.ts` once that is fixed brings back strict mode.

## [2.3.1] — 2026-09-18

### 🎨 Improved

- **Customizable bookmark panel** — Toggle grouping by current connection vs global; when on, group blocks can be reordered by drag; when off, bookmarks flatten and can be mixed across scopes.

### 🐛 Fixed

- **Conflict dialog did not show content digests** (issue #15) — Queue items now carry both digests so the dialog can display the full hash. Digests are also attempted when sizes differ (display only; auto-skip still requires matching size + digest). Differing hashes are marked ≠. Failures are logged.

### 🌐 i18n

- Added bookmark-panel grouping strings and “content actually differs” copy (24 locales; zh/en complete, others fall back to English).

### 🔧 Build

- Version bumped to **2.3.1**.

## [2.3.0] — 2026-09-17

### ✨ Added

- **Additional editable extensions / allow all types** ([PR #18](https://github.com/10D24D/Tabby-SFTP-Plus/pull/18) / issue #9, @Purgepyro) — “Allow editing all file types” is the master switch (off by default; binaries still blocked). Extra extensions only appear when it is off. Accepts `.conf` / `*.conf` / `conf`, separated by commas, spaces, or semicolons.
- **Content digest on conflict** (issue #15) — When size matches but mtime differs, compute digests on both sides to detect “mtime changed but content did not”; identical content can be skipped automatically.
- **Symlink / shortcut badge** (issue #16) — Local listing uses `lstat` to recognize symlinks, junctions, and `.lnk` files, and overlays a link badge on the icon.
- **Type-ahead file locate** — With focus on a file list, typing a name prefix jumps to and selects the match (Explorer-style). Repeating the same letter cycles same-prefix items; if appending finds nothing, search restarts from the last character. IME commits (e.g. Chinese) participate. The buffer clears after ~800ms idle; Backspace edits the buffer, Esc clears it before closing the panel.

### 🐛 Fixed

- **Blank built-in icons after a manual install** ([PR #18](https://github.com/10D24D/Tabby-SFTP-Plus/pull/18), @Purgepyro) — Built-in icon lookup now accepts `<plugin>/dist/assets/icons`, `<plugin>/assets/icons`, and `<plugin>/src/assets/icons`.
- **Copy/drop into self caused infinite recursion** (issue #17) — Refuse copying, pasting, or dragging a directory into itself or a subdirectory.
- **Pane state never persisted** — `paneState` is marked `__nonStructural` so path memory, column widths, and layout actually write through to config.yaml.
- **Remote `isDirectory` mis-detection** — Handle function-shaped `isDirectory` and russh numeric `type`, so conflict prompts no longer treat regular files as directories.
- **External-editor save storms** — Editor file watch actually syncs at most once every 800ms.
- **Editor paste leaked into the terminal** (issue #21 / [PR #22](https://github.com/10D24D/Tabby-SFTP-Plus/pull/22), @waylandun) — On macOS, editor `Cmd+V` also wrote into the SSH terminal. Keep the panel-root keydown/keyup isolation from the PR, plus the window-capture clipboard/paste shields.

### 🌐 i18n

- Added strings for editable extensions, allow-edit-all, conflict digest, symlink, and type-ahead locate (24 locales; zh/en complete, others fall back to English).

### 🔧 Build

- Shared `resolveSftpPlusBundledIconDir` for settings and the panel.
- Docs aligned with the current tree: `config.yaml` + `paneState.__nonStructural`, `locale/*.po`, and `src/sftp/{components,controllers,core}`.
- Version bumped to **2.3.0**.

## [2.2.0] — 2026-09-03

### ✨ Added

- **Multi-binding panel hotkeys** — One action can now be bound to several keys. Settings shows each binding as a chip: `+` to add, `×` to remove. Existing single-key configuration migrates automatically.
- **Configurable mouse side buttons** — The previously hardcoded mouse back (Mouse3) / forward (Mouse4) buttons are now part of the hotkey configuration: they can be remapped to any action or cleared. A new `forward` action mirrors `back`.
- **Hotkeys for context-menu actions** — Six common context-menu actions (upload / download / new folder / new file / properties / copy path) can now be bound to hotkeys. They are unbound by default and only fire when the corresponding pane has a selection, so they never steal keys from other features.
- **Occupied-hotkey reference** — A collapsible read-only section in settings lists the reserved key bindings grouped by panel / viewer / dialog, making conflicts easier to diagnose.
- **Tar packing acceleration toggle** — New `transferTarAcceleration` setting (on by default) to disable the tar packing channel for folder transfers.
- **Transfer-log mode tags** — The transfer log now shows how a folder was transferred: ⚡ fast mode, 📦 tar packing, or the file count for the standard mode.

### 🐛 Fixed

- **Duplicate log entries when overwriting a dragged folder** — Dropping a folder with a name conflict and choosing overwrite produced two entries for the same directory (one failed, one succeeded). The panel's merge-upload adapter dropped the reuse-log-entry id, so the entry already marked as failed when the conflict was queued could never be flipped back to success. Now only one successful entry remains.
- **Reversed direction for upload entries in the transfer log** — Upload entries were rendered with the "remote → local" direction icon. Downloads were correct, so only uploads were affected.

### 🎨 Improved

- **Graceful fallback for tar channel failures** — When packing, transferring, or extracting fails, the tar channel no longer aborts the whole transfer. It falls back to the regular file-by-file transfer and cleans up leftover remote temp extraction directories and partial targets.

### 🌐 Localization

- Added strings for the new settings, hotkeys, and transfer-log labels (24 languages).

### 🔧 Technical / Build

- Added idempotent i18n maintenance scripts `scripts/add-multi-hotkey-i18n.mjs` and `scripts/add-transfer-mode-i18n.mjs`.
- Version bumped to **2.2.0**.

### [2.1.0] — 2026-08-27

#### ✨ Added

- **File icon system** — Added built-in colored SVG file/folder icons with extension mapping, custom SVG resource directories, built-in icon disabling, and folder-icon replacement; the file list and details dialog now share the same icon mapping.
- **Default upload/download paths** — The settings page can configure separate upload and download target directories; when unset, the current pane directory is still used.
- **Text context menu** — The viewer and editor now provide copy, copy selection, cut, paste, and select-all actions; large selections use lightweight range checks to avoid unnecessary full-text work.

#### 🐛 Fixed

- **Remote symlink directories could not be opened** — Followed `stat` and, when necessary, resolved `readlink` targets to identify remote symlinks that point to directories.
- **Windows shortcut handling** — `.lnk` targets are recognized so opening, navigating, and dragging use the actual target path.
- **Path safety and normalization** — Local rename/create and remote create operations now reject paths that escape their target directory; bookmark paths are normalized and deleted bookmarks no longer reappear across windows.
- **Transfer cancellation and session recovery** — Cancelling concurrent directory transfers now aborts all in-flight child streams; old transfers are stopped before session replacement and users are prompted to retry.
- **Hotkeys and focus** — Modal dialogs, terminal focus, panel focus, and delete confirmation now handle events more explicitly, preventing accidental or duplicate actions.

#### 🎨 Improved

- **Floating-panel adaptation** — Panel geometry is persisted as percentages and adapts to window size; dragging has a movement threshold, and floating panels share a stacking order across plugins.
- **Configuration consistency** — Improved cache invalidation and persistence of cleared panel hotkeys to prevent stale settings after multi-window updates or restart.
- **Localization** — Added translations for the new settings, icon, and text-menu strings.

#### 🔧 Technical / Build

- Added `scripts/copy-icons.mjs`; production builds now copy bundled SVG icons to `dist/assets/icons/`.
- Version bumped to **2.1.0**.

### [2.0.2] — 2026-08-22

#### 🐛 Fixed

- **Batch overwrite/skip/rename only processed the first item (re-entrancy lock regression)** — The `_processing` re-entrancy lock introduced on 2026-08-15 caused `resolve('overwrite-all'/'skip-all'/'rename-all')` to call `processNext()` while holding the lock, which was then blocked by the guard. As a result, in batch mode **only the first item was processed and the rest of the queue silently stalled** (conflict dialog hidden, transfer progress frozen). Fix: extracted a lock-free `_drainQueue()` that recursively drains the entire queue; `resolve` / `processNext` only call it after acquiring the lock.
- **Per-file `stat` for upload conflict detection (performance)** — Uploading multiple files in the same directory previously performed an independent `stat` + `readdir` per file, so N files = N network round-trips. Fix: cache a single `readdir` result per `parentDir` (with concurrency single-flight); all files in the directory reuse the same listing, falling back to a single-file `stat` only when the listing lacks `size`/`mtime`.
- **Backspace hijacked by the panel for path navigation in the terminal (issue #13 P4)** — The global `document:keydown` "history back" listener hardcoded a plain `Backspace` and bypassed the `panelHotkeys` config, so when focus was in the terminal xterm it still triggered `localBack()/remoteBack()` and `preventDefault()` swallowed character deletion. Fix: history back now respects the `panelHotkeys.back` config (default `Backspace`, can be remapped or cleared to disable) and **only takes effect when the panel itself has focus**; when focus is in the terminal, `Backspace` deletes characters normally.

#### ✨ Added

- **Panel hotkey `back` (history back)** — The settings page "Panel Operation Hotkeys" now includes a `back` item alongside `delete`/`rename`/`refresh`/`up`, all recordable/clearable/remappable in settings; 24 languages fall back to the English baseline automatically.
- **File/folder open mode** — New `openOnClick` setting: `double` (default, open on double-click) or `single` (open on single-click); double-click still works in single-click mode.
- **Open with system app when the viewer can't preview** — New `openUnsupportedInSystem` toggle (default on): files the viewer can't preview are opened with the OS default application instead of just showing "unsupported".
- **Panel operation hotkey remapping UI** — `delete`/`rename`/`refresh`/`up`/`back` are all recordable/clearable/remappable in settings (empty key = disabled); `back` defaults to `Backspace`, `up` defaults to `Shift+Backspace`.
- **Right-click menu order customization** — New `contextMenuOrder` config; the right-click file menu is now data-driven and renders visible items in the configured order; the settings page lets you reorder and reset.
- **Transfer settings subcategory** — The settings page adds a "Transfer Settings" subcategory grouping upload/download concurrency and fast-transfer mode; the `fastMode` Chinese label changed to "快速传输模式" (Fast Transfer Mode).
- **Current-path highlight for bookmarks** — In the bookmark hover menu, bookmark items whose path matches the current panel directory are highlighted (local paths matched case-insensitively on Windows).

### [2.0.1] — 2026-08-15

#### ✨ Added

- **Intra-directory file-level concurrency** — New `ConcurrencyLimiter` (`src/sftp/core/concurrency.ts`) enables parallel transfers of multiple files within a directory, with a configurable concurrency of 1–10 (default 3), reusing the existing `transferUploadConcurrency` / `transferDownloadConcurrency` settings. ssh2 SFTP multiplexes by request ID, so no extra connections are needed.
- **tar packaging transfer channel** — Massive small-file directories are transferred via "local `tar czf` → single-file SFTP transfer → remote `tar xzf`", greatly reducing network round-trips. A tri-state return value (`success`/`fallback`/`failed`) guarantees safe fallback. Enabled only when the target does not exist (brand-new transfer); merge/overwrite scenarios keep the per-file channel.
- **Batch delete speedup** — Remote directories prefer SSH exec `rm -rf` (single-quote escaping + OK marker validation, 60s timeout), falling back to concurrent SFTP recursive delete on failure; local directories prefer `fs.rm(recursive)`. Sibling items run concurrently, leaf IO throttled to 8.
- **Transfer concurrency settings** — The settings page adds "Upload concurrency" / "Download concurrency" sliders (1–10) that apply immediately without restart.
- **Fast mode** — `transferFastMode` setting (default off). When on, directory transfer skips the pre-scan and starts immediately, showing transferred bytes + file count (no percentage), suited for directories of known size.
- **Default path mode** — `defaultPathMode` setting (`off` / `remember` / `sync`), applied automatically when a panel is first opened for a new connection.
- **Default show hidden files** — `defaultShowHidden` setting, applied automatically when a panel is first opened for a new connection.
- **Toolbar customization** — `paneCustomOrder` supports drag-reordering toolbar items; `paneHiddenItems` supports hiding seldom-used toolbar buttons.
- **Hide author info** — `hideAuthorInfo` setting; enabling it shows a Star confirmation dialog first (opens the repo page in the browser automatically).
- **Panel shortcuts** — New panel shortcut settings with record/clear/conflict-prompt support.
- **Property dialog enhancements** — Folders get a "Calculate Size" button (recursively counts real size); the title dynamically shows "Local/Remote · Folder/File"; a "Location" row is added (local/remote marker, theme-colored bold).
- **Conflict direction badge** — A direction badge appears beside the conflict dialog title: ⬆ upload (local→remote, green) / ⬇ download (remote→local, blue), assembled from existing i18n keys, auto-enabled across 24 languages.
- **Merge/overwrite progress panel** — A "Transferring" progress entry is created during conflict-merge overwrite (non-fast-mode pre-scan yields the real total + percentage), reusing the source transfer-log entry to avoid duplicate records.
- **Image preview navigation** — Opening an image in the viewer auto-loads the same-directory image list, with previous/next buttons + left/right arrow keys, showing current position (N / total).
- **Copy / Copy Selection** — Both viewer and editor get a "Copy" button (copy full text in text mode, copy image to clipboard in image mode); when text is selected, a "Copy Selection" button appears additionally, briefly showing "Copied" feedback.
- **View as text** — The right-click menu adds "View as text", skipping file-type pre-checks to force text decoding, for unknown extensions or viewing raw content.

#### 🐛 Fixed

- **Resume-upload failure UI zombie state** — `LocalPathFileUpload` gains a `failed` state + `_markFailed()` method (symmetric with `LocalPathFileDownload`); on resume stream error it marks failure, avoiding UI freeze up to the 15-minute stall timeout.
- **Paused transfers permanently zombie after disconnect** — The `_tickAllTransfers` disconnect branch no longer skips paused entries; it cancels + records failure for them too.
- **Conflict queue re-entrancy guard** — `resolve()` / `processNext()` gain a `_processing` lock to prevent concurrent consumption of the same entry.
- **Overwrite upload/download mislabeled as failed in transfer log** — Conflict items carry `transferCtx`; on overwrite/rename success the transfer log is idempotently flipped to success; skip/cancel preserves failure semantics.
- **tar channel occasional false failure** — `execSshCommand` on empty output waits 300ms and re-opens the channel to retry once; only if both are empty is a warn logged (with the first 80 chars of the command for tracing).
- **Merge overwrite had no progress panel / ignored fast mode** — `MergeLocalDirUseCase` creates a progress entry + respects `fastMode` + passes `topCtx` to aggregate sub-directory progress.
- **Panel leak after terminal close** — `terminal-decorator.ts` rewrites `detach()` to clean up the floating panel overlay/rAF loop/resize listener.
- **Multi-panel bookmark concurrent write loss** — `save()` merges by id before writing, preserving entries added by other instances/windows.
- **Layout mode setting not taking effect** — Switched to reading via `sftpConfig.get('paneState/layout/mode')` (with fallback chain) instead of directly accessing the top-level `store` property.
- **Migration guard OR skipped some migrations** — Changed `typeof layout === 'object' || typeof perHost === 'object'` to `&&` to ensure migration is skipped only when both sub-objects exist.
- **Duplicate `[i18n]` bindings in HTML templates** — Removed one duplicate binding each from local panel, remote panel, transfer log, and right-click menu.
- **"Copy Selection" button click ineffective** — The viewer/editor "Copy Selection" button is governed by `*ngIf="hasSelectionText"`; on click, `mousedown` caused the textarea to blur → `onTextareaBlur()` set `hasSelectionText=false` → the button was removed from the DOM → `click` never fired. Fix: added `(mousedown)="$event.preventDefault()"` to the button to prevent blur.

#### 🎨 Improved

- **Pre-scan speedup** — 4 serial recursive functions (`calcDirSize` + `countDirItems` × 2) merged into 2 single-pass traversals (`scanLocalDir` / `scanRemoteDir`); `readdir` now uses `ConcurrencyLimiter(8)`, with only IO calls occupying slots and directory recursion not holding slots.
- **Transfer log tombstone mechanism** — Deletions are recorded in a `tombstones` set, skipped during `save()` merge to prevent resurrection. Zombie log cleanup threshold lowered from 24h to 10min, executed once at first construction on app start.
- **SSH exec empty-output retry** — Applies to all SSH exec calls (tar xzf/rm -rf/wc -c/command -v tar/id mapping), all idempotent operations.
- **Settings panel layout optimization** — The hide-author toggle moved to the first position of the functional group; the fast-mode description line removed (title hover retained); panel shortcuts moved below the custom time-format.
- **Star confirmation dialog copy** — Appended "您的点赞支持是我开发的动力，感谢支持！" (Your star support is my motivation to keep developing — thank you!) with 24-language localized thanks.

#### 🔧 Technical / Build

- **`tabby-plugin-common` shared module** — Extracted `theme.ts` / `utils.ts` into an independent package, buildable independently in CI; build-script paths consolidated in-repo (`scripts/check-common-sync.mjs` + `scripts/copy-sftp-manifest.mjs`).
- **GitHub Actions release** — `publish.yml` adds `push:tags` trigger; tagging auto-publishes to npm.
- **i18n helper scripts** — Added 12 scripts (`add-*-i18n.mjs` / `update-*-i18n.mjs`) supporting idempotent append/replace across 24-language .po files.
- Version bumped to **2.0.1**.

#### ⚠️ Known Limitations

- The tar channel is used only for brand-new transfers where the target does not exist; merge/overwrite scenarios must keep the per-file channel (conflict detection depends on it).
- In fast mode, directory transfer has no percentage progress (total unknown), showing only transferred bytes + file count.

---

### [2.0.0] — 2026-07-25

#### ✨ Added

- **Path mode three-way choice** — `off` / `remember` (path memory) / `sync` (sync with terminal). `sync` mode opens the panel at the terminal's current directory and follows the terminal's `cd` in real time (depends on Tabby's built-in OSC 1337 `CurrentDir` report + `session.getWorkingDirectory`); defaults to **off**, switchable within the panel. When cwd can't be obtained, a report-settings guide pops up.

#### 🐛 Fixed

- **Cancel no longer leaves half-files** — On upload/download cancel, the `.tabby-upload` temp file and underlying stream are cleaned up correctly; the incomplete file after cancel is deleted rather than left behind.
- **Upload pause no longer deletes files by mistake** — Pause now keeps the temp file; only cancel deletes it; resume is based on the temp file's actual size.
- **Upload pause concurrency fix** — Pause no longer closes the file handle, avoiding race with in-progress reads that caused temp-file deletion / `EBADF`; unified safe fd closure across `read`/`finish`/`error` branches, plus an `isPaused()` safe branch.
- **Input focus** — New/rename focuses the input itself; rename only focuses, no full-select highlight.
- **Window resize follows instantly** — During resize, the `sftp-plus-suppress-transition` class disables site-wide transitions, eliminating slow panel drift/shrink.
- **Split-terminal multi-panel no mutual occlusion** — Panels mount to `document.body` and strictly align to each pane rectangle via `position: fixed`, supporting multiple split terminals opening their own panels in parallel; z-index dependency removed.
- **Split divider shows only on hover** — Blue bar default `opacity:0`, shown only on `:hover`/`.active`.

#### 🔧 Technical / Build

- **`dist/package.json` auto-generation** — New `scripts/copy-sftp-manifest.mjs` derives from root `package.json` after `npm run build` (rewrites `main` to `index.js`, strips dev scripts and `devDependencies`, UTF-8 no BOM), eliminating manual maintenance drift and Chinese mojibake.
- Version bumped to **2.0.0**.

#### ⚠️ Known Limitations

- Default path mode is `off`; users who want the panel to open at the terminal's current directory must switch the path mode to "Sync with terminal" in the panel. Old mode records written to `localStorage` won't be overridden by the new default (clear `sftp-plus-path-mode.*` to restore default behavior).
- Sub-file conflicts in recursive folder transfers, large-directory virtual scrolling, and other architectural items remain for later versions (see historical architecture docs).

---

### [1.1.0] — 2026-07-07

#### ✨ Added

- **Built-in view / edit** — Local and remote text, images support right-click "View" / "Edit"; remote files are downloaded to a temp dir first, then uploaded back after editing.
- **Open / edit in system** — Viewer and editor bottoms can invoke the OS default program; the editor watches the temp file for external saves to push back.
- **Right-click upload / download** — Local panel can upload selected items to the current remote directory; remote panel can download to the current local directory.
- **Workspace tab** — Supports pinning the SFTP+ panel as an independent Tab (`SftpWorkspaceTabComponent`), suited for long-running file management.
- **Transfer record categorization** — New "edit load" / "edit save" types (`edit-download` / `edit-upload`), distinguished from normal upload/download in display and filtering.
- **Panel divider hint** — Hover shows drag instructions; double-click restores the 50:50 default ratio (drag won't accidentally reset).

#### 🎨 Improved

- **Architecture split** — Main panel UI and sub-logic moved to `src/panel/` (file-list panel, right-click menu, conflict handling, transfer runtime, view/edit dialogs, etc.), making the main component easier to maintain.
- **Right-click menu** — Upload/download moved to top; view/edit, clipboard, rename grouping and order optimized; new file/folder also available in blank areas.
- **Conflict detection strategy** — Upload/download/drag use detect-while-transferring (like Windows Explorer); paste still scans fully before executing.
- **Oversized file hint** — Menu remains available when exceeding view/edit limits; clicking shows a dialog and Toast clearly explaining the limit.
- **Scroll isolation** — Scrolling inside transfer log, viewer, editor no longer passes through to the underlying file list.
- **Toolbar** — Tightened SFTP+ button spacing.

#### 🐛 Fixed

- **Editor external save** — Fixed "edit in system" where the save button stayed disabled after external save, or external modifications were overwritten on submit (`fs.watch` + sync disk before save).
- **Conflict key filtering** — Fixed key-matching logic for skipped items after batch conflict resolution (legacy issue from pending upload/download flow refactor removed).
- **Transfer log scroll** — Fixed list scrolling to top/bottom accidentally triggering the underlying panel scroll.

#### 📄 Documentation

- Updated `README.md` / `README.en.md` feature docs and project structure.
- Updated `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT.md` to reflect the `panel/` module and new components.

#### ⚠️ Known Limitations

- During recursive folder transfer, **sub-file** conflicts may still prompt item-by-item mid-transfer (top-level multi-select optimized to detect-while-transferring).
- Text view limit 2MB, image 15MB, text edit 5MB; binary files don't support built-in editing.
- When the built-in editor and an external program modify the same temp file simultaneously, the later save overwrites the earlier one.

---

### [1.0.5] — 2026-07-06

#### 🐛 Fixed

- **Rubber Band selection** — Fixed the issue where the selection rectangle failed to display/shrink correctly when the panel narrowed or column widths changed; switched to JS-dynamically-created selection box, optimized list-area `min-width` and scrollbar layout, so selection and drag no longer interfere.
- **Column width adjustment** — Fixed the issue where dragging the column separator couldn't shrink width correctly (writes directly to the panel column-width property, avoiding modifying a temp object).
- **Bookmark popup** — Fixed arrow clipping and position offset; the corresponding star button shows selected state when bookmarks open.
- **Resume write position** — Fixed the issue where local download resume might write from a wrong offset, ensuring `writeSync` continues writing from completed bytes.
- **Connection release** — Correctly calls the sub-channel `end()` when closing the SFTP for an SSH session, avoiding session leaks.
- **Connection lifecycle** — Releases SFTP cache and clears remote list on reconnect/disconnect; auto-cleanup on SSH disconnect; `connect()` failure shows a notification.
- **Remote metadata** — Skips unnecessary `readDirectory`/`stat`/`getent` by visible columns; owner resolution moved to non-blocking background to avoid refresh stutter.
- **Remote creation time** — SFTP has no birthtime; remote disables the "Creation Time" column and sorting.
- **Directory conflict** — Fixed uploading a directory conflict mistakenly executing download-overwrite of the local source.
- **Refresh race** — Remote list refresh adds sequence validation to avoid list corruption on rapid directory switching.
- **Conflict detection** — Files with identical size and mtime no longer pop a conflict dialog.
- **Transfer** — Cancels underlying stream on disconnect; 15-min timeout if no progress; 0-byte file log completed.

#### ✨ Added

- **Pin folders to top** — Table-header right-click menu adds "Pin folders to top" (default on); folders sort first in directory listing.
- **OS drag-and-drop** — Supports dragging files/folders from Explorer/Desktop into local or remote panels (upload/copy to current directory); compatible with Electron `File.path` and `webUtils.getPathForFile()`.
- **Settings page build info** — About section adds build-time display, to confirm the latest build is loaded.
- **Config sync capability** — Bookmark and transfer-log services add `reload()` / import-overwrite capability, supporting multi-panel and post-import state refresh.

#### 🎨 Improved

- **Remote refresh experience** — `refreshRemote()` uses a 150ms delayed loading display, avoiding spinner flicker on rapid refresh that feels "slower".
- **Drag-drop interaction feedback** — New panel-level drag-in highlight border (`pane-list-wrap`), fixed highlight misalignment on horizontal scroll.
- **Rubber Band performance** — Selection hit-testing changed to cache + `requestAnimationFrame` throttle + binary-range lookup, reducing large-directory stutter.
- **List render performance** — Selected state uses `Set` O(1) lookup, filter-result caching and `trackBy`, reducing template recomputation and repaint.
- **Transfer progress performance** — Changed from per-task timer to shared polling timer, uniformly updating speed/progress, reducing concurrent-transfer overhead.
- **Conflict detection efficiency** — Prefers remote `stat` for single-file existence and metadata, reducing full `readdir` scans.
- **Settings page lifecycle** — Cleans up event listeners (`ngOnDestroy`), avoiding memory/behavior issues from duplicate mounting.

---

### [1.0.4] — 2026-07-05

#### 📄 Documentation

- **README full rewrite** — Restructured to user-guidance-first (features → UI tour → quick start → settings), added a badge row (with GitHub links), UI-screenshot two-column table layout, simplified copyright notice.
- **English docs** — Added `README.en.md` with bidirectional jump links to/from the Chinese version.
- **CHANGELOG** — Added version release-history document.
- **Dev docs update** — `DEVELOPMENT.md` removed references to the deprecated scripts/ directory.

---

### [1.0.1] — 2026-07-05

#### ✨ Added

- **Config persistence** — New `sftp-config-provider.ts`; bookmarks, settings, path memory, etc. uniformly persisted to Tabby config.yaml.
- **Bookmark system optimization** — Supports connection-level bookmark isolation, bookmark drag-reorder, global/connection grouped display.
- **Transfer log enhancement** — Operation-type coverage extended (upload/download/delete/rename/mkdir/chmod), filterable by profileName, cap raised to 1000 entries.
- **UI screenshots** — `assets/` adds main-panel and settings-page screenshots.
- **English docs** — Added `README.en.md` with bidirectional jump links to/from the Chinese version.

#### 🎨 Improved

- **README full rewrite** — Restructured to user-guidance-first (features → UI tour → quick start → settings), added badge row, UI-screenshot two-column table layout, simplified copyright notice.
- **New "About" section** — Settings page About section adds GitHub Star link and feedback entry.
- **English docs** — Added `README.en.md` with bidirectional jump links to/from the Chinese version.
- **CHANGELOG** — Added version release-history document.
- **Dev docs update** — `DEVELOPMENT.md` removed references to the deprecated scripts/ directory.
- **Settings page UI tweak** — Theme selection changed to card style, color editor optimized.

#### 🔧 Technical

- **Extract common module** — `tabby-plugin-common/` extracts shared utility functions (`theme.ts`, `utils.ts`).
- **Code cleanup** — Removed deprecated Python scripts (`restore_settings.py`, `update_decorator_minimize.py`, `update_settings_layout.py`).

#### 📦 Full File Changes

<details>
<summary>Expand to view (vs v1.0.0)</summary>

```
A  README.en.md
A  assets/SFTP-Plus_UI_Config.png
A  assets/SFTP-Plus_UI_Panel.png
A  tabby-plugin-common/src/index.ts
A  tabby-plugin-common/src/theme.ts
A  tabby-plugin-common/src/utils.ts
M  .gitignore
M  README.md
M  package.json
M  src/index.ts
M  src/sftp-bookmarks.service.ts
M  src/sftp-config-provider.ts
M  src/sftp-floating-panel.component.ts
M  src/sftp-i18n.service.ts
M  src/sftp-settings.component.ts
M  src/sftp-terminal-decorator.ts
M  src/sftp-transfer-log.service.ts
M  src/sftp.service.ts
M  src/tabby-shims.d.ts
M  tsconfig.json
M  webpack.config.js
D  restore_settings.py
D  update_decorator_minimize.py
D  update_settings_layout.py
```

</details>

---

### [1.0.0] — 2026-06-28

First usable release. A complete file-management implementation built on Tabby's SSH Session SFTP channel.

#### Core Features

| Category | Description |
|----------|-------------|
| **Dual-pane file management** | Left local + right remote, with horizontal/vertical/adaptive layouts |
| **Drag-transfer** | Drag across panes to upload/download, supports recursive folder transfer |
| **Bookmark system** | Global bookmarks (visible to all connections) + connection bookmarks (isolated per SSH), with drag-reorder |
| **Transfer log** | Records all file operations, supports type filtering, success/failure filter, JSON export (cap 500 entries) |
| **Transfer control** | Real-time progress bar, pause/resume, resume-from-breakpoint, transfer speed display |
| **File conflict handling** | Left-right comparison UI on conflict, supports overwrite/skip/rename, batch operations |
| **Permission editing** | Remote file chmod — 3×3 checkboxes + octal live preview |
| **Right-click menu** | File list: new file/folder/rename/delete/copy/cut/paste/refresh/select all/invert selection; header right-click: column show/hide/width adjust/panel border/zebra toggle |
| **Filter & sort** | Keyword filter, multi-column sort (click header), configurable column show/hide |
| **Path memory** | Toggle to restore last browsed location when reopening the panel |
| **Theme system** | 7 presets (Auto/Dark/Light/Blue/Green/Purple/Red) + custom colors, follows Tabby system theme |
| **Internationalization** | Chinese (Simplified) and English, five-level fallback (settings > localStorage > Tabby system language > browser language > default) |
| **Data backup** | One-click export/import of all data (bookmarks + logs + settings + path memory) |
| **Hide native SFTP** | Compatibility setting to optionally hide Tabby's built-in SFTP button to avoid conflicts |

---

## Release Process

```bash
# 1. Update the version in package.json
# 2. Sync the hardcoded "Current development version" line in README.md / README.en.md (date + version)
# 3. Update CHANGELOG.md / CHANGELOG.en.md
# 4. Commit
git commit -m "chore: bump to v<version>"
git tag v<version>
# 5. Build
npm run build
# 6. Publish to npm (if applicable)
npm publish
```

---

This file follows the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) specification.
