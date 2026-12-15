# Notes for AI developers

All working rules for this repo are in [CLAUDE.md](CLAUDE.md). Read it first. The three that matter most:

1. Every change to `site/` needs a new entry at the top of `site/js/changes.js` (next number, date and time in +03:00, one or two sentences), in the same commit.
2. Do not duplicate functionality. Search what exists first, and enhance an existing element or option instead of adding a second one that does the same job.
3. Run `node tests/gen-projects.cjs /tmp/o` and `node tests/smoke.cjs` before you push.

## Font sizes are whole numbers
Never use decimal font sizes (e.g. 10.8). The Garmin build fails on them ("For input string: 10.8" in fonts.xml). Round every font `px` to an integer when building or editing a face or layout; adjust letter spacing instead for fine fitting.
