# Notes for AI developers working on Garmin Studio

Read this before you change anything. It applies to every AI assistant and every person who edits this repo.

## 1. Every update gets an entry on the Changes page

The Changes tab (`site/js/changes.js`) is the log of everything that changes in the Studio. **In the same commit as your change**, add ONE entry at the TOP of the `GW.CHANGES` list:

```js
{ n: 32, t: '2026-12-01 15:50', title: 'Short title', text: 'One or two sentences on what changed and what the user will notice.' },
```

* `n` is the next number (the current top entry + 1). Never reuse or renumber a number.
* `t` is the local date and time in +03:00 (Istanbul), `YYYY-MM-DD HH:MM`.
* `text` is plain language for the person using the Studio, not a code summary. Mention anything they must do (for example "re-export the face").
* No change is too small: bug fixes, new options and new data points all get an entry. A commit that touches `site/` without a Changes entry is incomplete.

## 2. Do not duplicate functionality: extend what exists

Before you add an element type, a data source, a setting or an option, **search for what is already there** (`GW.types` in `site/js/elements.js` and the other element files, `GW.sources` in `sources.js`, the inspector `fields()` of each type) and ask: could this be an option on something that exists?

* If the new thing is a better way to draw or do something that already exists, **enhance the existing element** (a new option, a better default) instead of adding a second element beside it. Example: a crisp whole-pixel segmented ring is an option of the Arc gauge, not a separate "Sector gauge".
* Only add a new element type when it does something no existing element can do, and say in its Changes entry why it could not be an option.
* If you do replace a type, keep the old type loading and exporting, so designs saved earlier still open and build. Do not delete or rename saved properties.
* One implementation of each idea: do not copy code between element types; share the helper.

## 3. Things that must keep working when you add something

* **Registration:** new element types are listed in `core.js` (position fields) and the add-element list in `ui.js`.
* **Preview and watch must match:** every `draw` has a matching `gen` (Monkey C), and the preview and the watch fill the same shapes.
* **Wearer settings:** the "Scan the face" feature (`site/js/settings.js`: `autoSlots`, `autoParams`) turns data fields and gauges into phone-app settings, and adds clock and unit settings. New elements that show a reading, and new data sources, must be understood by the scan (a gauge follows the field showing the same reading, or gets its own setting). The wearer show/hide switch (`el.vsw`) must work for any new element.
* **Runtime options:** options a wearer can change (12/24-hour, leading zero, units) are read with `GW.prm(el, key, literal)` in `sources.js`, so settings can override them. Do not hard-code them in generated code.
* **Memory:** the fēnix 6 Pro has about 112 KB for code. Generated code costs roughly one byte per character. Use the shared/compact patterns already in `settings.js` (`compactSlot`) rather than emitting one copy per choice.
* **Days and months** use the own name arrays (`EN_DAY`, `EN_MON`), never the watch's long format (it returns "Fri").
* **Preview quirks:** colours are limited to the 64-colour palette; 1 px lines sit on the pixel centre.

## 4. Test before you push

```sh
node tests/gen-projects.cjs /tmp/o     # expect: generated 20 projects
node tests/smoke.cjs                   # expect: All presets export cleanly
```

If you add an element, gauge or setting, add or extend a test for it, and open it in the preview (`python3 -m http.server -d site`). Say in your Changes entry or commit message if it has not been tried on a real watch.

## 5. Working style

* Commit straight to `main` (the owner's choice: no branches or pull requests). Keep each commit to one purpose.
* Small, readable changes; match the existing plain-JS style on the global `GW`. No build step, no new dependencies unless they are really needed.
* If a request is unclear and a wrong guess would be costly, ask the owner first.

## 6. What has changed recently (so you do not redo it)

Changes #27 to #31 (earlier AI sessions):

* **#27 Show/hide switch for any layer:** `el.vsw` is a wearer switch id; the generated draw returns early when it is off.
* **#28 Thin 1 px lines** show in the preview.
* **#29 Full day and month names** from our own lists.
* **#30 Scan the face:** finds data fields on the face and gives each a wearer setting where the wearer can pick ANY available reading (`kind:'source'` settings with `choices`, linked by `el.srcSet`). Labels, units and icons that belong to a field follow its choice. With four or more choices the code is generated compactly.
* **#31 Gauges, clock and units join the scan:** arc and segment gauges follow the field showing the same reading (or get a "<Reading> gauge" setting); the scan adds Time format (watch / 24-hour / 12-hour), Leading zero on the hour, and Units (watch / metric / imperial) as `kind:'pick'` / `kind:'switch'` settings.

## 7. Open requests for the next developer

1. **Fold the Sector gauge into the Arc gauge.** `sectorgauge.js` duplicates the Arc gauge's segmented mode (`segs`, `segGap`, `segWhole`). Its one real advantage is the whole-pixel polygon drawing (uniform gaps, aligned from ring to ring). Add that as an option on the Arc gauge (for example "Crisp whole-pixel segments") so the Arc also keeps its gradient, end marker, round caps, direction and track options. Keep loading and exporting old `sectorgauge` designs. Remove it from the add-element list once the Arc option exists (or mark it as replaced), and make sure the Scan treats the result like any other arc gauge.
2. **Add the missing Changes entries** for the three commits made without one: segmented arcs `segWhole`, the month-elapsed % data point (`monthPct`), and the Sector gauge. Number them in commit order after the current top entry.
3. There are now three segment-style gauges (Arc with `segs`, `seggauge`, `sectorgauge`). Do not add a fourth. If you can unify them without breaking saved designs, say so in the Changes entry.

## Font sizes are whole numbers
Never use decimal font sizes (e.g. 10.8). The Garmin build fails on them ("For input string: 10.8" in fonts.xml). Round every font `px` to an integer when building or editing a face or layout; adjust letter spacing instead for fine fitting.
