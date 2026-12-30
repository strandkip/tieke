# 0003. Tests on plain Node.js, with its SQLite

- **Status:** Proposed
- **Recorded:** 30 December 2026

## Decision

`make test` runs the tests with Node.js's own test runner and its type
stripping, with no packages installed, as korimako's and whēkau's do
(their decisions 0004). D1 is stood in for by `node:sqlite`, with the
schema from `migrations/`, and R2 by a map. That needs Node.js 22.13.

`make check`, after `npm ci`, adds the type check and a dry-run bundle.

## Reason

The conventions (0007) want the tests to run on Linux and on OpenBSD,
and wrangler's runtime has no OpenBSD build. Most of what can go wrong
here is in the SQL, and both D1 and `node:sqlite` are SQLite with FTS5,
so the tests run the real queries against the real schema. They also
check the query plans, because SQLite, left to itself, read the whole
list for each message of a thread.

The archive in `test/world.ts`, with its people and their messages, is
made up. Real mail is never committed. The parser was checked against
six real months by hand, and the index under `wrangler dev` with three
of them, on 30 December 2026.

There is no C here to run under ASan, so the conventions' fuzzing rule is
met by `test/fuzz.test.ts`, which damages months, indexes, robots.txt
and tools' arguments, and times the parsers on long, awkward input.

CI runs the tests on Linux only, since GitHub has no hosted OpenBSD
runners. They have not been run on OpenBSD yet.
