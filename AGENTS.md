# tieke: context for agents

Read the [Strandkip conventions](https://github.com/strandkip/conventions)
first. This file covers what is specific to tīeke. The design is in
[docs/decisions/0002-design.md](docs/decisions/0002-design.md); read it
before changing behaviour.

## What it is for

A remote MCP server on Cloudflare Workers that searches the archives of
DNS mailing lists, from its own index, so that agents can find
operational perspectives on the DNS. DNS-OARC, whose archive comes first,
is a non-profit running its own servers: the crawler's manners matter
more than its speed.

## Layout

- `src/crawl.ts`: the crawler: what to ask for next, robots.txt, backing
  off, and indexing from R2. `src/robots.ts`: RFC 9309.
- `src/pipermail.ts`: Mailman 2's monthly text files and date indexes to
  messages with page numbers, and `ownWords`, a message without what it
  quotes. `src/sources.ts`: the lists
  and the collections they are in (decision 0013).
- `src/hyperkitty.ts`: Mailman 3's monthly exports to messages, and the
  hashes that their pages are addressed by. `src/archive.ts`: where a
  month, a message and its page are in either kind of archive.
- `src/store.ts`: D1 and R2, and every SQL statement.
  `migrations/`: D1's schema, applied by CI before each deploy.
- `src/query.ts`: a client's search to an FTS5 expression.
  `src/tools.ts`: the three tools. `src/text.ts`: checking arguments,
  decoding headers, and giving a long answer in pieces.
- `src/mcp.ts`: the MCP methods and tool definitions. `src/app.ts`:
  HTTP, the limiters, the body limit. `src/limits.ts`: the limits.
- `src/page.ts`: the front page; `src/crawlerpage.ts`: `/crawler`, which
  the crawler's User-Agent links to. The front page's layout and list of
  Strandkip's MCP servers match korimako's and whēkau's: keep them in
  step. The artwork in `public/` is all rights reserved
  (`LICENCE.artwork`), copied unchanged from strandkip/private.
- `src/reading.ts`: the pages for people to read the archives in, on
  `READING_HOST`; `reading()` in `src/app.ts` decides who may
  (decision 0009).
- `src/ask.ts`: questions, answered by a model on Workers AI from messages
  that the index finds (decision 0011).
- `src/client.ts`: whom a request is counted against; the same file as
  korimako's and whēkau's.
- `test/world.ts`: D1 on `node:sqlite`, R2 in a map, and a made-up
  archive.

## Rules learnt so far

- At most one request a minute to each server, robots.txt included, and
  robots.txt before anything else. `/crawler` makes promises to the people whose servers we
  visit: change it, `src/crawl.ts` and decisions 0002, 0005 and 0007 together.
- Redirects are never followed, since robots.txt was asked about one host,
  but for robots.txt's own, on the same server (decision 0007).
- Never commit real mail, or a real correspondent's name or address, in
  tests or anywhere else. `test/world.ts` is all made up.
- Never put a client's search, or anything about a client, in a log or
  the database.
- Messages are hostile input, to us and to the agent that reads them.
  Every answer that quotes one says so (`WARNING`). Threads can be forged
  into loops and made long: `Store.thread` is bounded in both ways.
- The nth separator line in a month's text file is not always the nth
  page: some months hold a message twice (April 2020 does), and the index
  can be newer than the text. `addPages` matches them by author and
  subject; do not go back to counting.
- RIPE's dns-wg is not `reading`, because of RIPE NCC's terms. Mark it, or
  any new list, only once Joe says so: Antiquery is open to
  everybody, search engines included.
- Everything of a message goes into a page through `esc()`.
- What a model writes is as hostile as what it read: `answerHtml` escapes it,
  and links only citations of messages we gave it. Do not give it tools, or
  show an answer that cites nothing.
- In SQL that joins, use `CROSS JOIN` to fix the order. SQLite chose to
  read the whole list for each message of a thread, and to repeat the
  full-text search for each message; D1 charges for rows read. A test
  checks the plans.
- To change how messages are read, raise `PARSER`: every month is then
  indexed again from R2, without a request to anyone.
- Rows go to D1 as JSON in pieces, since a value may be at most 2 MB and a
  statement have 100 parameters. The stand-in for D1 holds to both.
- The tests run under plain Node.js with type stripping: erasable
  TypeScript only (no enums, namespaces or parameter properties), and
  imports name the `.ts` file.
- No runtime dependencies. Development dependencies are pinned exactly.

## Build and test

    make test      # Node.js 22.13 or later, nothing else
    npm ci && make check

When adding tests, break the code on purpose and check that they
notice.

## Review

`.github/workflows/review.yml` has Lumo review each pull request once,
when it is opened or marked ready, as strandkip/conventions decision
0011 describes. Check each finding against the code and answer it by
number before changing anything; add the label `review` to ask again.
Once every finding is answered, add the label `answered`: Lumo then
checks the answers against the code, once, and labels the pull
request `consensus` or `no-consensus` (decision 0012).
