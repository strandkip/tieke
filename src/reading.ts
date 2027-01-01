/*
 * Copyright (c) 2026 Joe Abley
 *
 * Permission to use, copy, modify, and distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 *
 * Where any part of this software is not protected by copyright, the
 * author claims no rights in it, and anyone may use, copy, modify and
 * distribute it for any purpose without restriction. The disclaimer
 * above applies to it too.
 */

/*
 * The archives for people to read: a list, its months, a month's threads,
 * a message, and a search. Paths are pipermail's own, so that a server
 * which gives up its archive can redirect here and its links go on
 * working (docs/decisions/0009). There is no JavaScript.
 *
 * Everything in a message is hostile: nothing of one reaches a page but
 * through esc().
 */

import { type Ai, ask } from "./ask.ts";
import { dirOf, pageUrl } from "./archive.ts";
import { monthsOf } from "./crawl.ts";
import { MATCHES, MAX_DEPTH, MAX_QUERY } from "./limits.ts";
import { CONTACT, esc, FONTS, ISSUES, TIEKE } from "./page.ts";
import { matchFor, terms } from "./query.ts";
import { type Collection, COLLECTIONS, originOf, type Source, SOURCES } from
    "./sources.ts";
import type { Brief, Held as Counted, MonthRow, Reply, Row, Store } from
    "./store.ts";
import { InputError } from "./text.ts";

export interface Page {
	status: number;
	html: string;
	/* Where it is instead. */
	to?: string;
}

const READING = SOURCES.filter((s) => s.reading);
const listsIn = (c: Collection) =>
    READING.filter((s) => s.collection === c.id);
/* Those with something in them to read. */
const SHOWN = COLLECTIONS.filter((c) => listsIn(c).length > 0);
const collectionOf = (s: Source) =>
    SHOWN.find((c) => c.id === s.collection)!;

const MONTHS = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];

const fmt = (n: number) => n.toLocaleString("en-GB");
const plural = (n: number, one: string) =>
    `${fmt(n)} ${one}${n === 1 ? "" : "s"}`;
const day = (sent: number) => {
	const d = new Date(sent * 1000);
	return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)}`;
};
const full = (sent: number) => {
	const d = new Date(sent * 1000);
	return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ` +
	    `${d.getUTCFullYear()}, ${d.toISOString().slice(11, 16)} UTC`;
};
const nameOf = (s: Source, month: string) => s.quarterly ?
    `${MONTHS[Number(month.slice(5)) - 1]} to ` +
    `${MONTHS[Number(month.slice(5)) + 1]} ${month.slice(0, 4)}` :
    `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;

const home = (s: Source) => `/pipermail/${s.list}/`;
const shelf = (c: Collection) => `/collection/${c.id}/`;
const monthPath = (s: Source, month: string) =>
    `${home(s)}${dirOf(s, month)}/thread.html`;
/* A message whose page is not known goes by its place in the month. */
const pathOf = (s: Source, m: Brief) => `${home(s)}${dirOf(s, m.month)}/` +
    `${m.page ?? `n${m.seq}`}.html`;
/* A subject without the list's own tag, which every message here has. */
export function untagged(m: { list: string; subject: string }): string {
	const tag = /^((?:\s*(?:re|fwd?|aw|sv)\s*:)*)\s*\[([^\]]{1,60})\]\s*/i
	    .exec(m.subject);
	const s = tag === null || tag[2].toLowerCase() !== m.list ? m.subject :
	    `${tag[1]} ${m.subject.slice(tag[0].length)}`;
	return s.trim() === "" ? "(no subject)" : s.trim();
}
const subjectOf = (m: Brief) => esc(untagged(m));

const STYLE = `<style>
${FONTS}
:root { --navy: #2B4459; --coral: #FF7A5C; --bg: #FFFFFF; --text: #22323F;
  --muted: #55748A; --heading: var(--navy); --card: #EEF3F6;
  --accent: #B93E22; --heat: #E8593C; --quote: #4F6E84;
  color-scheme: light dark; }
@media (prefers-color-scheme: dark) {
  :root { --bg: #17242F; --text: #DCE5EB; --muted: #93A9B9;
    --heading: #EEF3F6; --card: #213342; --accent: #FF8E74;
    --heat: #FF7A5C; --quote: #93A9B9; } }
* { box-sizing: border-box; }
html { background: var(--bg); }
body { margin: 0 auto; max-width: 54rem; padding: 1.25rem 1rem 3rem;
  color: var(--text);
  font: 17px/1.55 system-ui, -apple-system, "Segoe UI", Roboto,
    "Helvetica Neue", Arial, sans-serif; }
a { color: var(--accent); text-underline-offset: 2px; }
h1, h2 { font-family: Poppins, system-ui, sans-serif; font-weight: 600;
  color: var(--heading); line-height: 1.25; overflow-wrap: anywhere; }
h1 { font-size: 1.9rem; font-weight: 700; margin: 1.75rem 0 .4rem; }
h2 { font-size: 1.15rem; margin: 2rem 0 .6rem; }
p { margin: 0 0 1rem; }
.top { display: flex; flex-wrap: wrap; gap: .6rem 1.25rem;
  align-items: center; justify-content: space-between;
  border-bottom: 3px solid var(--coral); padding-bottom: .9rem; }
.brand { font: 700 1.1rem Poppins, system-ui, sans-serif;
  color: var(--heading); text-decoration: none; }
form { display: flex; gap: .4rem; flex: 0 1 24rem; }
input, select, button { font: inherit; font-size: 1rem; color: var(--text);
  background: var(--card); border: 1px solid var(--muted);
  border-radius: 8px; padding: .4rem .7rem; min-width: 0; }
input { flex: 1; }
button { background: var(--bg); color: var(--heading); }
.pressed { background: var(--navy); color: #fff; border-color: var(--navy); }
.hello { display: flex; align-items: center; gap: 1.5rem;
  margin-top: 1.5rem; }
.hello h1 { margin-top: 0; }
.hello p { margin: 0; }
.hello img { flex: none; border-radius: 50%; background: #D9E9F2;
  padding: 9px 9px 0; }
.search { display: block; margin: 1rem 0 1.5rem; }
.ask, .with { display: flex; flex-wrap: wrap; gap: .5rem .9rem;
  align-items: center; margin-bottom: .7rem; }
.ask { flex-wrap: nowrap; gap: .5rem; }
.ask input { font-size: 1.15rem; padding: .6rem .9rem; }
.ask button { font-size: 1.05rem; padding: .6rem 1.2rem; }
.answer { border-left: 4px solid var(--coral); padding-left: 1.1rem; }
.cite { font-size: .85rem; text-decoration: none; }
ol.found { list-style: decimal; padding-left: 2rem; }
.with { font-size: .95rem; color: var(--muted); }
.with input, .with select { font-size: .95rem; padding: .25rem .5rem; }
.with input[name=by] { width: 9rem; }
.pick { color: var(--text); white-space: nowrap; }
.pick input { accent-color: var(--heat); vertical-align: -1px; }
.when { display: flex; gap: 2px; height: 6rem; margin: 0 0 1.2rem;
  padding: 0; list-style: none; font-size: .75rem; }
.when li { flex: 1 1 0; min-width: 0; }
.when li, .when a { display: flex; flex-direction: column;
  justify-content: flex-end; text-align: center; color: var(--muted); }
.when a { height: 100%; text-decoration: none; }
.when i { flex: 0 1 var(--h); background: var(--heat);
  border-radius: 3px 3px 0 0; }
.when a:hover i, .when a:focus i { background: var(--heading); }
.when .out i { opacity: .3; }
.lead, .small, .who { color: var(--muted); }
.small { font-size: .92rem; }
.links { display: flex; flex-wrap: wrap; gap: .2rem 1.5rem; }
.lists { display: grid; gap: 0 1rem; margin: 1.5rem 0 .5rem; padding: 0;
  list-style: none;
  grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr)); }
/* Each part of a card lines up with the same part of those beside it. */
.lists li, .lists a { display: grid; grid-row: span 4;
  grid-template-rows: subgrid; }
.lists li { margin-bottom: 1rem; }
.lists a { background: var(--card);
  border-radius: 12px; border-top: 4px solid var(--coral);
  padding: 1rem 1.2rem; text-decoration: none; color: var(--text); }
.lists b { font: 600 1.1rem Poppins, system-ui, sans-serif;
  color: var(--heading); }
.lists svg { display: block; width: 100%; height: 46px; margin: .8rem 0 .3rem;
  fill: var(--heat); }
.ways { grid-template-columns: repeat(auto-fit, minmax(min(20rem, 100%), 1fr)); }
.lists.ways li { display: block; background: var(--card);
  border-radius: 12px; border-top: 4px solid var(--coral);
  padding: 1rem 1.2rem; }
.ways a { display: inline; background: none; border: 0; padding: 0;
  color: var(--accent); text-decoration: underline; }
.ways b { display: block; margin-bottom: .3rem; }
.gets li { margin-bottom: .3rem; }
@media (min-width: 38rem) { .lists .about { min-height: 3.1em; } }
.years { border-collapse: separate; border-spacing: 3px; width: 100%;
  table-layout: fixed; font-size: .85rem; }
.years th { font-weight: 400; color: var(--muted); }
.years th[scope=row] { width: 3.2rem; text-align: left; }
.years th:first-child { width: 3.2rem; }
.years td { padding: 0; height: 1.9rem; border-radius: 4px;
  background: var(--card); }
.years td a { display: flex; align-items: center; justify-content: center;
  height: 100%; border-radius: 4px; text-decoration: none;
  color: var(--text);
  background: color-mix(in srgb, var(--heat) var(--h), var(--card)); }
.years td a:hover, .years td a:focus { outline: 2px solid var(--heading); }
.years .none { background: none; }
.threads, .threads ul { list-style: none; margin: 0; padding: 0; }
.threads > li { padding: .55rem 0;
  border-bottom: 1px solid color-mix(in srgb, var(--muted) 25%, transparent); }
.threads li { overflow-wrap: anywhere; }
.reply { font-size: .95rem; }
.now { font-weight: 600; }
.who { font-size: .92rem; }
pre { font: .92rem/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas,
    monospace; white-space: pre-wrap; overflow-wrap: anywhere;
  background: none; margin: 1.5rem 0; }
.q { color: var(--quote); }
mark { background: color-mix(in srgb, var(--coral) 35%, transparent);
  color: inherit; border-radius: 3px; }
.turn { display: flex; justify-content: space-between; gap: 1rem;
  margin: 1.5rem 0; }
.found { list-style: none; padding: 0; }
.found li { margin: 0 0 1.3rem; overflow-wrap: anywhere; }
footer { margin-top: 3rem; padding-top: 1rem; font-size: .9rem;
  color: var(--muted); border-top: 1px solid
  color-mix(in srgb, var(--muted) 35%, transparent); }
footer nav { display: flex; gap: 1.5rem; margin-bottom: .6rem; }
.status { border-collapse: collapse; width: 100%; font-size: .9rem; }
.status th, .status td { text-align: left; vertical-align: top;
  padding: .45rem .8rem .45rem 0; }
.status tr { border-bottom: 1px solid
  color-mix(in srgb, var(--muted) 25%, transparent); }
.status thead th { color: var(--muted); font-weight: 400; }
.status tbody th { font-weight: 600; }
.status tbody th[colspan] { font: 600 1.05rem Poppins, system-ui, sans-serif;
  color: var(--heading); padding-top: 1.4rem; }
.status small { display: block; font-weight: 400; color: var(--muted); }
.status .n { text-align: right; padding-right: 0; }
.status td { font-variant-numeric: tabular-nums; }
.status .bad { color: var(--accent); font-weight: 600; }
@media (max-width: 44rem) { .status thead { display: none; }
  .status tr { display: grid; grid-template-columns: 1fr 1fr;
    gap: 0 1rem; padding: .5rem 0; }
  .status th, .status td { padding: .1rem 0; }
  .status tbody th { grid-column: 1 / -1; }
  .status .n { text-align: left; }
  .status td::before { content: attr(data-is); display: block;
    font-size: .8rem; color: var(--muted); font-weight: 400; } }
@media (max-width: 34rem) { .years { font-size: .7rem; border-spacing: 2px; }
  .years th[scope=row], .years th:first-child { width: 2.3rem; }
  h1 { font-size: 1.5rem; } .hello { gap: 1rem; }
  .hello img { width: 96px; height: 96px; } form { flex: 1 1 100%; }
  .when li:nth-child(even) span { visibility: hidden; }
  .when span { margin: 0 -.3rem; } }
</style>`;

const TIPS = `<p class="small">Put "quotation marks" round a phrase, a - before
a word to leave out, and a * after the beginning of one.</p>`;

/*
 * The same words can be looked for, or put to the model. The button that
 * gave the page it is on stands out; before either is pressed, neither does.
 */
const buttons = (asks: boolean, pressed?: "find" | "ask") =>
    `<button${pressed === "find" ? ' class="pressed"' : ""}>Find</button>` +
    `${asks ? ` <button${pressed === "ask" ? ' class="pressed"' : ""} ` +
    `formaction="/ask" formmethod="post">Ask</button>` : ""}`;

const input = (q = "") => `<input type="search" name="q" ` +
    `value="${esc(q)}" maxlength="${MAX_QUERY}" aria-label="Words to find" ` +
    `placeholder="Search">`;

function shell(open: boolean, title: string, main: string, s?: Source,
    top = true): string {
	const form = !top ? "" : `<form action="/search">${input()}` +
	    `${s ? `<input type="hidden" name="list" value="${s.list}">` : ""}` +
	    "<button>Find</button></form>";
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${open ? "" : `<meta name="robots" content="noindex, nofollow">\n`}` +
	    `<title>${esc(title)}</title>
<link rel="icon" href="/antiquery.svg" type="image/svg+xml">
<link rel="icon" href="/antiquery-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/antiquery-180.png">
${STYLE}
</head>
<body>
<div class="top"><a class="brand" href="/">Antiquery</a>${form}</div>
<main>
${main}
</main>
<footer>
<nav><a href="/about">About</a> <a href="/contribute">Contribute</a>
<a href="/status">Status</a></nav>
<p>${s === undefined ? "" : s.kind === "given" ? "The list's mailbox " +
	    `files came from ${esc(s.from ?? "a reader")}, with our thanks. ` +
	    "They have some gaps, and many answers are put with what they " +
	    "answer by their subject alone. " :
	    `A copy of <a href="${esc(s.base)}">the list's own archive</a>. `}The messages belong to the people who wrote them. To report a
problem, or to have a message taken out, open an <a href="${ISSUES}">issue</a>
or write to <a href="mailto:${CONTACT}">${CONTACT}</a>.</p>
</footer>
</body>
</html>
`;
}

const aboutOf = (s: Source | Collection) =>
    s.about[0].toUpperCase() + s.about.slice(1);

/* Messages a year, of one list or of several, and what they come to. */
function bars(held: Held[], now: number): string {
	const years = new Map<string, number>();
	for (const { s } of held)
		for (const m of monthsOf(s, now))
			years.set(m.slice(0, 4), 0);
	const rows = held.flatMap((h) => h.rows);
	for (const r of rows)
		years.set(r.month.slice(0, 4),
		    (years.get(r.month.slice(0, 4)) ?? 0) + r.messages);
	const max = Math.max(1, ...years.values());
	const keys = [...years.keys()].sort();
	return `<svg viewBox="0 0 ${keys.length * 10} 40" ` +
	    `preserveAspectRatio="none" role="img" aria-label="Messages a ` +
	    `year, ${keys[0]} to ${keys.at(-1)}">${keys.map((y, i) => {
		const h = Math.round(years.get(y)! / max * 400) / 10;
		return `<rect x="${i * 10 + 1}" y="${40 - h}" width="8" ` +
		    `height="${h}"/>`;
	}).join("")}</svg><span class="small">${keys[0]} to ` +
	    `${keys.at(-1)}, ${plural(total(rows), "message")}</span>`;
}

const total = (rows: MonthRow[]) => rows.reduce((n, r) => n + r.messages, 0);

/* A list, with how many messages it has in each month. */
interface Held {
	s: Source;
	rows: MonthRow[];
}

const holdings = (store: Store, lists: Source[]): Promise<Held[]> =>
    Promise.all(lists.map(async (s) =>
	({ s, rows: await store.months(s.list) })));

/* The busiest few, by name, and how many more there are. */
export function byline(held: Held[]): string {
	const names = [...held].sort((x, y) => total(y.rows) - total(x.rows))
	    .map((h) => h.s.list);
	/* "And 1 other" would take as much room as its name. */
	const few = names.length <= 4 ? names :
	    [...names.slice(0, 3), `${names.length - 3} others`];
	return few.length === 1 ? few[0] :
	    `${few.slice(0, -1).join(", ")} and ${few.at(-1)}`;
}

const card = (to: string, name: string, about: string, held: Held[],
    now: number) => `<li><a href="${to}"><b>${esc(name)}</b>` +
    `<span class="about">${esc(about)}</span>${bars(held, now)}</a></li>`;

/* The box to search in, all of it or one collection. */
const box = (asks: boolean, c?: Collection) =>
    `<form class="search" action="/search">
<div class="ask">${input()}${buttons(asks)}</div>
${c ? `<input type="hidden" name="within" value="${c.id}">\n` : ""}` +
    `<p class="small links"><a href="/search${c ? `?within=${c.id}` : ""}">` +
    `More ways to search</a>${c ? "" :
    ` <a href="${TIEKE}">Search interface for agents</a>`}</p>
</form>`;

async function front(store: Store, now: number, asks: boolean):
    Promise<string> {
	const held = await holdings(store, READING);
	return `<div class="hello"><img src="/antiquery.svg" width="132" height="132"
alt="A seagull librarian with her arms full of books">
<div><h1>Mailing lists</h1>
<p class="lead">What the people who write and run DNS software have told each
other.</p></div></div>
${box(asks)}
<ul class="lists">
${SHOWN.map((c) => {
		const its = held.filter((h) => h.s.collection === c.id);
		return card(shelf(c), c.name, byline(its), its, now);
	}).join("\n")}
</ul>`;
}

/* What this is, and how it is done. It must stay true of the rest. */
const ABOUT = `<h1>About Antiquery</h1>
<p class="lead">Antiquery keeps the archives of mailing lists about the DNS
in one place, for people to read, search and ask questions of.</p>

<h2>Why</h2>
<p>Much of what is known about the DNS was never written down in documents.
However, a lot of it exists in the form of an oral tradition, recorded in what
people said and argued about over decades on mailing lists. The oldest message
here is from 1983. Public archives of individual lists are spread over many
servers, if they exist at all. Most of them have no search. When public
archives disappear, the history and knowledge contained within them become more
difficult to find.</p>

<h2>How</h2>
<ul class="gets">
<li><b>We keep a copy.</b> <a href="${TIEKE}crawler">Our crawler</a> looks at
each list's public archive once a day and fetches what is new. It makes at most
one request a minute to each server, and does what robots.txt says. Some lists
were given to us in the form of files instead. <a href="/status">Status</a>
says where each one came from.</li>
<li><b>We make it easy to search.</b> Words that a message quotes from another
are left out of the search, so what you find is what its author wrote.</li>
<li><b>We send you to the source.</b> Every message that we fetched has a link
to the source archive's own copy, if there is one.</li>
<li><b>An AI model answers questions,</b> using only messages from these lists,
and says which. AI models can be wrong, so the source messages are always shown
so you can definitely do your homework and not blindly believe the robot. Not
that you would do that.</li>
<li><b>We do not keep a record of what you look for,</b> or what you ask.</li>
</ul>

<h2>What it is built with</h2>
<p>Antiquery runs entirely on Cloudflare, with no servers of our own to look
after.</p>
<ul class="gets">
<li><b><a href="https://developers.cloudflare.com/workers/">Workers</a></b> runs
the code: one application, written in TypeScript, that serves these pages,
answers agents through the MCP interface and wakes up every minute to see if
there is anything to fetch.</li>
<li><b><a href="https://developers.cloudflare.com/r2/">R2</a></b> keeps the
archives' files, just as we received them.</li>
<li><b><a href="https://developers.cloudflare.com/d1/">D1</a></b> holds the
messages and the index that searches use. It is SQLite, and we can make it all
again from what is in R2.</li>
<li><b><a href="https://developers.cloudflare.com/workers-ai/">Workers AI</a></b>
runs the model that answers questions, which is OpenAI's open model
gpt-oss-120b.</li>
</ul>
<p>There is no JavaScript in these pages.</p>

<h2>For agents</h2>
<p>AI agents can search the same archives through <a href="${TIEKE}">tīeke</a>,
which Antiquery is part of. This is a remote MCP service that can be added to
common agentic harnesses like <a href="https://claude.ai/">Claude</a> or
<a href="https://lumo.proton.me/">Lumo</a> as a connector. Using an MCP means
the agent has more context about the information it finds, and it avoids
frustrating circular loops of “the text was truncated” and “I will try again by
reimplementing the HTTP protocol in a sandbox with marginal network
access”.</p>

<h2>Who</h2>
<p>Antiquery is one of Joe Abley's <a href="https://github.com/strandkip">Strandkip</a>
projects. Most of it was written by Claude, an AI model, and
<a href="https://github.com/strandkip/tieke">all of its code</a> is public. The
name is from <i>antiquary</i>, someone who collects old things, and
<i>query</i>, which is what the DNS is for.</p>`;

/* For those who run lists. It promises only what there is (0014). */
const CONTRIBUTE = `<h1>Contribute a list</h1>
<p class="lead">If you run a mailing list about the DNS, we would like to keep
its archive here. It costs you nothing, your users get a nice search interface,
the wisdom in your contributors' words will be preserved for posterity and you
can change your mind at any time.</p>

<h2>What you get</h2>
<ul class="gets">
<li>An archive that is easy to read, by month, by thread and by message.</li>
<li>Search, and answers to questions, across your list and all the others.</li>
<li>The same for AI agents, through <a href="${TIEKE}">tīeke</a>. Agents are
much more sensible when they have easy access to real source data.</li>
<li>Somewhere for old links to go. Pages here have the same paths as
Mailman 2's, so if yours is one of those and you retire it, one redirect keeps
every link to a message working.</li>
</ul>

<h2>How to do it</h2>
<ol class="lists ways">
<li><b>Point us at your existing public archive</b>
<span>Tell us where the public archive is, and we will fetch it once and start
looking for updates once per day. We can read Mailman's archives, 2 and 3. We
can learn to read other archives. <a href="${TIEKE}crawler">Our crawler</a>
makes at most one request a minute, and obeys whatever it finds in
robots.txt.</span></li>
<li><b>Send us the files</b>
<span>If you have raw messages in pretty much any format, they make a better
archive than we can fetch through crawling. This is how lists that have no
remaining public archive got here, like
<a href="/pipermail/namedroppers/">namedroppers</a>.</span></li>
<li><b>Send us each message through an authenticated API</b>
<span>Your server passes on each post as it comes, and we worry about the
indexing and deduplication. We have not built this yet, but we would do it for
the first list that wants it. Tell us what software you use.</span></li>
<li><b>Let us know if you ever need to remove a message or a whole list</b>
<span>From time to time messages need to be removed from mailing lists for one
reason or another. That is no problem. We might even make an API or an admin
interface for it if we get asked more than twice.</span></li>
</ol>

<h2>Get in touch</h2>
<p>Write to <a href="mailto:${CONTACT}">${CONTACT}</a>, or open an
<a href="${ISSUES}">issue</a>. If your list is here already and you would rather
it were not, sorry! Perhaps we misunderstood. Tell us and we will take it
down.</p>`;

const date = (ms: number) => {
	const d = new Date(ms);
	return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)} ` +
	    `${d.getUTCFullYear()}`;
};

/* A list asked for news each day is late once it has missed one. */
const LATE = 36 * 3600_000;

/* How a list's copy is doing, and whether that is as it should be. */
export function condition(s: Source, h: Counted | undefined,
    paused: boolean, now: number): { ok: boolean; says: string } {
	if (s.kind === "given")
		return { ok: true, says: "Given to us" };
	const all = monthsOf(s, now).length;
	const have = h?.settled ?? 0;
	/* The newest month or two may be waiting for today's news. */
	if (have < all - 2)
		return { ok: false, says: `Filling in, ${have} of ${all} ` +
		    `${s.quarterly ? "quarter" : "month"}s` };
	if (s.last !== undefined)
		return { ok: true, says: "Closed, and complete" };
	if (paused)
		return { ok: false, says: "Waiting for its server" };
	if (now - (h?.checked ?? 0) > LATE)
		return { ok: false, says: "Late" };
	return { ok: true, says: "Up to date" };
}

async function statusPage(store: Store, now: number): Promise<string> {
	const [counts, paused] = await Promise.all([store.held(),
	    store.paused(now)]);
	let good = 0;
	let messages = 0;
	const row = (s: Source) => {
		const h = counts.find((x) => x.list === s.list);
		const c = condition(s, h, paused.has(originOf(s)), now);
		good += c.ok ? 1 : 0;
		messages += h?.messages ?? 0;
		const cell = (is: string, v: string, as = "") =>
		    `<td data-is="${is}"${as}>${v}</td>`;
		const when = (ms: number | null | undefined) =>
		    ms === null || ms === undefined ? "-" : date(ms);
		const sent = (t: number | null | undefined) =>
		    when(t === null || t === undefined ? t : t * 1000);
		const from = s.kind === "given" ? `from ${esc(s.from ?? "a reader")}` :
		    `from <a href="${esc(s.base)}">${new URL(s.base).host}</a>`;
		const asked = s.kind === "given" || s.last !== undefined ||
		    !h?.checked ? "" : `<small>checked ${date(h.checked)}, ` +
		    `${new Date(h.checked).toISOString().slice(11, 16)}</small>`;
		return `<tr><th scope="row"><a href="${home(s)}">${s.list}</a>` +
		    `<small>${from}</small></th>` +
		    cell("Status", c.says + asked, c.ok ? "" : ` class="bad"`) +
		    cell("New mail arrived", when(h?.arrived)) +
		    cell("First message", sent(h?.first)) +
		    cell("Last message", sent(h?.last)) +
		    cell("Messages", fmt(h?.messages ?? 0), ` class="n"`) +
		    "</tr>";
	};
	const body = SHOWN.map((c) => `<tr><th colspan="6" scope="rowgroup">` +
	    `${esc(c.name)}</th></tr>\n${listsIn(c).map(row).join("\n")}`)
	    .join("\n");
	const bad = READING.length - good;
	return `<h1>Status</h1>
<p class="lead">${bad === 0 ? "Everything is up to date." :
	    `${plural(bad, "list")} of ${READING.length} ${bad === 1 ? "is" :
	    "are"} not up to date.`} We hold ${plural(messages, "message")} ` +
	    `from ${READING.length} lists.</p>
<p>We look for new messages once a day, soon after 04:30 UTC. All times are
UTC.</p>
<table class="status">
<thead><tr><th scope="col">List</th><th scope="col">Status</th>
<th scope="col">New mail arrived</th><th scope="col">First message</th>
<th scope="col">Last message</th><th scope="col" class="n">Messages</th></tr></thead>
<tbody>
${body}
</tbody>
</table>`;
}

async function collectionPage(store: Store, c: Collection, now: number,
    asks: boolean): Promise<string> {
	return `<h1>${esc(c.name)}</h1>
<p class="lead">${esc(aboutOf(c))}.</p>
${box(asks, c)}
<ul class="lists">
${(await holdings(store, listsIn(c))).map((h) =>
	    card(home(h.s), h.s.list, aboutOf(h.s), [h], now)).join("\n")}
</ul>`;
}

/* A list: a row for each year, a square for each month. */
async function listPage(store: Store, s: Source, now: number):
    Promise<string> {
	const rows = await store.months(s.list);
	const by = new Map(rows.map((r) => [r.month, r]));
	const all = monthsOf(s, now);
	const max = Math.max(1, ...rows.map((r) => r.messages));
	const years = [...new Set(all.map((m) => m.slice(0, 4)))].reverse();
	const step = s.quarterly ? 3 : 1;
	const cell = (y: string, i: number) => {
		const month = `${y}-${String(i * step + 1).padStart(2, "0")}`;
		const n = by.get(month)?.messages ?? 0;
		if (!all.includes(month))
			return "<td class=\"none\"></td>";
		if (n === 0)
			return "<td></td>";
		/* By the square root, or one busy month hides all the rest. */
		const heat = Math.round(12 + 58 * Math.sqrt(n / max));
		const says = `${nameOf(s, month)}: ${plural(n, "message")}`;
		return `<td><a style="--h:${heat}%" title="${says}" ` +
		    `aria-label="${says}" href="${monthPath(s, month)}">${n}` +
		    "</a></td>";
	};
	const cols = Array.from({ length: 12 / step }, (_, i) => i);
	const waiting = all.filter((m) => !by.has(m)).length;
	return `<h1>${esc(s.list)}</h1>
<p class="lead">${esc(aboutOf(s))}. ` +
	    `${plural(total(rows), "message")}, in the ` +
	    `<a href="${shelf(collectionOf(s))}">` +
	    `${esc(collectionOf(s).name)}</a> collection.</p>
${waiting > 2 ? `<p class="small">Still being copied: ${waiting} older ` +
	    `${s.quarterly ? "quarters" : "months"} to come.</p>` : ""}
<table class="years">
<thead><tr><th></th>${cols.map((i) => `<th scope="col">` +
	    `${MONTHS[i * step].slice(0, 3)}</th>`).join("")}</tr></thead>
<tbody>
${years.map((y) => `<tr><th scope="row">${y}</th>` +
	    `${cols.map((i) => cell(y, i)).join("")}</tr>`).join("\n")}
</tbody>
</table>`;
}

/*
 * Messages as threads: each with how deep it is, answers after what they
 * answer. Anyone can forge what a message answers, so loops are cut, and
 * nothing here calls itself, however long a chain is made.
 */
export function threads<T extends Reply>(ms: T[]): { m: T; depth: number }[] {
	const ids = new Map<string, T>();
	for (const m of ms)
		if (m.msgid !== null && !ids.has(m.msgid))
			ids.set(m.msgid, m);
	const under = new Map<number, T[]>();
	const roots: T[] = [];
	for (const m of ms) {
		const p = m.parent === null ? undefined : ids.get(m.parent);
		if (p === undefined || p === m)
			roots.push(m);
		else if (under.has(p.id))
			under.get(p.id)!.push(m);
		else
			under.set(p.id, [m]);
	}
	const out: { m: T; depth: number }[] = [];
	const seen = new Set<number>();
	const walk = (root: T) => {
		const todo = [{ m: root, depth: 0 }];
		for (let x = todo.pop(); x !== undefined; x = todo.pop()) {
			if (seen.has(x.m.id))
				continue;
			seen.add(x.m.id);
			out.push(x);
			for (const c of [...under.get(x.m.id) ?? []].reverse())
				todo.push({ m: c, depth: x.depth + 1 });
		}
	};
	roots.forEach(walk);
	/* What is left is in loops: each begins where it is come upon. */
	for (const m of ms)
		if (!seen.has(m.id))
			walk(m);
	return out;
}

const bare = (s: string) => s.replace(/^(?:\s*(?:re|fwd?|aw|sv)\s*:)+/i, "")
    .replace(/\s+/g, " ").trim().toLowerCase();

function outline(s: Source, ms: Reply[], here?: number): string {
	const tree = threads(ms);
	let out = "";
	let above = "";
	for (const { m, depth } of tree) {
		const same = depth > 0 && bare(untagged(m)) === above;
		if (depth === 0)
			out += `${out === "" ? "" : "</ul></li>\n"}<li>`;
		else
			out += `<li class="reply" style="padding-left:` +
			    `${Math.min(depth, 8) * 1.1}rem">`;
		const now = m.id === here;
		const who = `${esc(m.author)}, ${day(m.sent)}`;
		const link = (text: string) => now ?
		    `<span class="now" aria-current="page">${text}</span>` :
		    `<a href="${pathOf(s, m)}">${text}</a>`;
		/* An answer's subject is said only if it is a new one. */
		out += same ? link(who) :
		    `${link(subjectOf(m))} <span class="who">${who}</span>`;
		out += depth === 0 ? "<ul>" : "</li>";
		above = bare(untagged(m));
	}
	return tree.length === 0 ? "" :
	    `<ul class="threads">\n${out}</ul></li>\n</ul>`;
}

async function monthPage(store: Store, s: Source, month: string,
    view: string, now: number): Promise<string> {
	const ms = await store.replies(s.list, month);
	const all = monthsOf(s, now);
	const held = (await store.months(s.list)).filter((r) => r.messages > 0)
	    .map((r) => r.month).filter((m) => all.includes(m)).sort();
	const before = held.filter((m) => m < month).at(-1);
	const after = held.find((m) => m > month);
	const link = (m: string | undefined, way: string) => m === undefined ?
	    "<span></span>" : `<a href="${home(s)}${dirOf(s, m)}/${view}.html">` +
	    `${way === "prev" ? "← " : ""}${nameOf(s, m)}` +
	    `${way === "next" ? " →" : ""}</a>`;
	const turn = `<nav class="turn">${link(before, "prev")}` +
	    `${link(after, "next")}</nav>`;
	/* Array sorting keeps the order by date of those that are equal. */
	const key = view === "author" ? (m: Reply) => m.author.toLowerCase() :
	    (m: Reply) => bare(untagged(m));
	const list = view === "thread" ? outline(s, ms) :
	    `<ul class="threads">\n${(view === "date" ? ms : [...ms].sort(
	    (x, y) => key(x).localeCompare(key(y), "en"))).map((m) =>
	    `<li><a href="${pathOf(s, m)}">${subjectOf(m)}</a> ` +
	    `<span class="who">${esc(m.author)}, ${day(m.sent)}</span></li>`)
	    .join("\n")}\n</ul>`;
	const by = ["thread", "date", "subject", "author"].map((v) =>
	    v === view ? `<b>${v}</b>` : `<a href="${v}.html">${v}</a>`);
	return `<h1>${nameOf(s, month)}</h1>
<p class="lead"><a href="${home(s)}">${esc(s.list)}</a>, ` +
	    `${plural(ms.length, "message")}, by ${by.join(", ")}</p>
${list}
${turn}`;
}

/* Text with its web addresses made links. */
function linked(text: string): string {
	let out = "";
	let at = 0;
	for (const m of text.matchAll(/https?:\/\/[^\s<>"]+/g)) {
		/* A full stop or a bracket after it is the sentence's. */
		const url = m[0].replace(/[).,;:!?'\]]+$/, "");
		out += esc(text.slice(at, m.index));
		if (URL.canParse(url))
			out += `<a href="${esc(url)}" rel="nofollow noopener ` +
			    `noreferrer">${esc(url)}</a>`;
		else
			out += esc(url);
		at = m.index + url.length;
	}
	return out + esc(text.slice(at));
}

/* A message's text, with what it quotes shown as such. */
export function bodyHtml(body: string): string {
	const out: string[] = [];
	let run: string[] = [];
	let quoted = false;
	const flush = () => {
		if (run.length > 0)
			out.push(quoted ? `<span class="q">` +
			    `${linked(run.join("\n"))}</span>` :
			    linked(run.join("\n")));
		run = [];
	};
	for (const line of body.replace(/\s+$/, "").split("\n")) {
		const q = /^\s{0,3}>/.test(line);
		if (q !== quoted)
			flush();
		quoted = q;
		run.push(line);
	}
	flush();
	return `<pre>${out.join("\n")}</pre>`;
}

async function messagePage(store: Store, s: Source, m: Row):
    Promise<string> {
	const thread = await store.thread(s.list, m.id, 0);
	const ms = await store.month(s.list, m.month);
	const i = ms.findIndex((x) => x.id === m.id);
	const link = (x: Brief | undefined, text: string) => x === undefined ?
	    "<span></span>" : `<a href="${pathOf(s, x)}">${text}</a>`;
	/* HyperKitty's own pages do not show addresses, so nor do these. */
	const address = s.kind === "hyperkitty" || m.address === m.author ? "" :
	    m.address;
	const theirs = s.kind === "given" || m.page === null ? "" :
	    ` (<a href="${esc(pageUrl(s, m.month, m.page))}">original</a>)`;
	return `<h1>${subjectOf(m)}</h1>
<p class="lead"><b>${esc(m.author)}</b>` +
	    `${address === "" ? "" : ` (${esc(address)})`}<br>${full(m.sent)}, on ` +
	    `<a href="${home(s)}">${esc(s.list)}</a>${theirs}</p>
${bodyHtml(m.body)}
${thread.length > 1 ? `<h2>The thread</h2>\n${outline(s, thread, m.id)}` : ""}
<nav class="turn">${link(ms[i - 1], "← Earlier message")}` +
	    `<a href="${monthPath(s, m.month)}">${nameOf(s, m.month)}</a>` +
	    `${link(ms[i + 1], "Later message →")}</nav>`;
}

/* An extract, with the words found between ** and **. */
const extract = (x: string) => esc(x.replace(/\s+/g, " ").trim())
    .replace(/\*\*(.+?)\*\*/g, "<mark>$1</mark>");

/* What somebody has asked to find, as the page's address has it. */
interface Asked {
	q: string;
	by: string;
	/* The one collection that it began from, if it did. */
	within?: Collection;
	/* Any of these, or of these lists; none for all there are. */
	collections: string[];
	lists: string[];
	/* The form was sent with every box unticked, so there is no more. */
	nothing: boolean;
	since?: number;		/* the first and last years */
	until?: number;
	subject: boolean;
	sort: "relevance" | "newest" | "oldest";
	skip: number;
}

function asked(p: URLSearchParams): Asked {
	const year = (k: string) => /^(19|20)[0-9]{2}$/.test(p.get(k) ?? "") ?
	    Number(p.get(k)) : undefined;
	const [a, b] = [year("since"), year("until")];
	const turned = a !== undefined && b !== undefined && a > b;
	const n = Number(p.get("skip") ?? "0");
	const sort = p.get("sort");
	const picked = READING.filter((s) => p.getAll("list").includes(s.list));
	/* A list chosen says which collection, if they are all in one. */
	const within = SHOWN.find((c) => c.id === p.get("within")) ??
	    (new Set(picked.map((s) => s.collection)).size === 1 ?
	    collectionOf(picked[0]) : undefined);
	const lists = picked.filter((s) => within === undefined ||
	    s.collection === within.id).map((s) => s.list);
	const all = within === undefined ? READING : listsIn(within);
	const some = within !== undefined || lists.length > 0 ? [] :
	    SHOWN.map((c) => c.id).filter((c) =>
	    p.getAll("collection").includes(c));
	return {
		q: (p.get("q") ?? "").trim().slice(0, MAX_QUERY),
		by: (p.get("by") ?? "").trim().slice(0, 100),
		within,
		collections: some.length === SHOWN.length ? [] : some,
		lists: lists.length === all.length ? [] : lists,
		/* Only the form says `chosen`. Other addresses need not choose. */
		nothing: p.has("chosen") && some.length + lists.length === 0,
		since: turned ? b : a, until: turned ? a : b,
		subject: p.get("in") === "subject",
		sort: sort === "newest" || sort === "oldest" ? sort : "relevance",
		skip: Number.isInteger(n) && n > 0 ? Math.min(n, MAX_DEPTH) : 0,
	};
}

/* The lists and the times that it is for. */
const scope = (a: Asked) => ({
	lists: a.lists.length > 0 ? a.lists : READING.filter((s) =>
	    a.within !== undefined ? s.collection === a.within.id :
	    a.collections.length === 0 || a.collections.includes(s.collection))
	    .map((s) => s.list),
	since: a.since === undefined ? undefined : Date.UTC(a.since, 0) / 1000,
	before: a.until === undefined ? undefined :
	    Date.UTC(a.until + 1, 0) / 1000,
});

/* The address of a search like this one, but for what is changed. */
function searchPath(a: Asked, change: Partial<Asked> = {}): string {
	const x = { ...a, skip: 0, ...change };
	const p = new URLSearchParams({ q: x.q });
	if (x.by !== "")
		p.set("by", x.by);
	if (x.within !== undefined)
		p.set("within", x.within.id);
	for (const c of x.collections)
		p.append("collection", c);
	for (const l of x.lists)
		p.append("list", l);
	if (x.since !== undefined)
		p.set("since", String(x.since));
	if (x.until !== undefined)
		p.set("until", String(x.until));
	if (x.subject)
		p.set("in", "subject");
	if (x.sort !== "relevance")
		p.set("sort", x.sort);
	if (x.skip > 0)
		p.set("skip", String(x.skip));
	return esc(`/search?${p.toString()}`);
}

const EVERYWHERE = { within: undefined, collections: [], lists: [] };

const yearsHeld = (now: number) => {
	const first = Math.min(...READING.map((s) => Number(s.first.slice(0, 4))));
	const last = new Date(now).getUTCFullYear();
	return Array.from({ length: last - first + 1 }, (_, i) => first + i);
};

/*
 * What can be ticked: a collection's lists if it began from one, and the
 * collections if not. Lists from several can be chosen in an address alone,
 * and then it is all the lists.
 */
function choices(a: Asked): { name: string; value: string; says: string;
    on: boolean; lists: Source[] }[] {
	/* None named is all of them, and they are shown so. */
	const on = (some: string[], x: string) => !a.nothing &&
	    (some.length === 0 || some.includes(x));
	if (a.within === undefined && a.lists.length === 0)
		return SHOWN.map((c) => ({ name: "collection", value: c.id,
		    says: c.name, on: on(a.collections, c.id),
		    lists: listsIn(c) }));
	return (a.within === undefined ? READING : listsIn(a.within))
	    .map((s) => ({ name: "list", value: s.list, says: s.list,
	    on: on(a.lists, s.list), lists: [s] }));
}

/* The form, with how many each choice has once something is asked for. */
function searchForm(a: Asked, now: number, asks: boolean,
    pressed?: "find" | "ask", counts?: Map<string, number>): string {
	const option = (v: string, text: string, on: boolean) =>
	    `<option value="${v}"${on ? " selected" : ""}>${text}</option>`;
	const years = (name: string, says: string, on?: number) =>
	    `<label>${says} <select name="${name}">${option("", "any year",
	    on === undefined)}${yearsHeld(now).map((y) => option(String(y),
	    String(y), y === on)).join("")}</select></label>`;
	return `<form class="search" action="/search">
<div class="ask">${input(a.q)}${buttons(asks, pressed)}</div>
<div class="with"><label>By <input name="by" value="${esc(a.by)}" ` +
	    `maxlength="100" placeholder="anyone"></label>
${years("since", "From", a.since)}
${years("until", "to", a.until)}
<label><select name="in" aria-label="Where to look">` +
	    `${option("", "in the whole message", !a.subject)}` +
	    `${option("subject", "in subjects", a.subject)}</select></label>
<label><select name="sort" aria-label="Order">` +
	    `${option("relevance", "best first", a.sort === "relevance")}` +
	    `${option("newest", "newest first", a.sort === "newest")}` +
	    `${option("oldest", "oldest first", a.sort === "oldest")}` +
	    `</select></label></div>
${a.within ? `<input type="hidden" name="within" ` +
	    `value="${a.within.id}">\n` : ""}` +
	    `${a.within && listsIn(a.within).length === 1 ? "" :
	    `<div class="with"><input type="hidden" name="chosen" value="1">` +
	    `Look in\n${choices(a).map((c) => `<label class="pick">` +
	    `<input type="checkbox" name="${c.name}" value="${c.value}"` +
	    `${c.on ? " checked" : ""}> ${esc(c.says)}${counts ?
	    ` <span class="who">${fmt(c.lists.reduce((n, s) =>
	    n + (counts.get(s.list) ?? 0), 0))}</span>` : ""}</label>`)
	    .join("\n")}</div>\n`}</form>
`;
}

const UNTICKED = "<p>Nothing is ticked, so there is nowhere to look. Tick at " +
    "least one.</p>";

/* What is being searched, if it is not everything, and the way out. */
const heading = (what: string, a: Asked) => `<h1>${what}</h1>
${a.within ? `<p class="lead">Search just the <a href="${shelf(a.within)}">` +
    `${esc(a.within.name)}</a> collection (or <a href="` +
    `${searchPath(a, EVERYWHERE)}">search all collections</a>, instead)</p>\n` :
    ""}`;

/* When what was found was written: a bar for each year, to narrow it to. */
function when(a: Asked, now: number, byYear: Map<number, number>): string {
	const max = Math.max(1, ...byYear.values());
	return `<ol class="when">${yearsHeld(now).map((y) => {
		const n = byYear.get(y) ?? 0;
		const out = y < (a.since ?? y) || y > (a.until ?? y);
		const says = `${y}: ${plural(n, "message")}`;
		const two = `<span>${String(y).slice(2)}</span>`;
		return `<li${out ? " class=\"out\"" : ""}>${n === 0 ? two :
		    `<a href="${searchPath(a, { since: y, until: y })}" ` +
		    `title="${says}" aria-label="${says}" ` +
		    `style="--h:${Math.max(3, Math.round(n / max * 100))}%">` +
		    `<i></i>${two}</a>`}</li>`;
	}).join("")}</ol>
`;
}

async function searchPage(store: Store, p: URLSearchParams, now: number,
    asks: boolean): Promise<{ status: number; main: string }> {
	const a = asked(p);
	const h1 = heading("Search", a);
	if (a.nothing)
		return { status: 400, main: `${h1}${searchForm(a, now, asks,
		    "find")}${UNTICKED}` };
	/* A link here names no words; Find sends them, even when there are none. */
	if (a.q === "" && a.by === "")
		return { status: 200, main: `${h1}${searchForm(a, now, asks,
		    p.has("q") ? "find" : undefined)}${TIPS}` };
	const all = READING.map((s) => s.list);
	const narrow = scope(a);
	const run = async (any: boolean) => {
		const match = matchFor(a.q === "" ? undefined : a.q,
		    a.by === "" ? undefined : a.by,
		    a.subject ? "subject" : "all", any);
		const [r, spread] = await Promise.all([
			store.find({ match, ...narrow, sort: a.sort, limit: MATCHES,
			    offset: a.skip }),
			store.spread(match, all, { match, ...narrow })]);
		return { ...r, ...spread };
	};
	let r: Awaited<ReturnType<typeof run>>;
	let some = false;
	try {
		r = await run(false);
		/* Nothing has every word anywhere: a question, perhaps. */
		if (r.years.length === 0 &&
		    terms(a.q).filter((t) => !t.not).length > 1) {
			some = true;
			r = await run(true);
		}
	} catch (e) {
		if (!(e instanceof InputError))
			throw e;
		return { status: 400, main: `${h1}${searchForm(a, now, asks,
		    "find")}<p>Give at ` + "least one word to find, and not too many.</p>" };
	}
	const byList = new Map<string, number>();
	const byYear = new Map<number, number>();
	for (const { list, year, n } of r.years) {
		if (year >= (a.since ?? year) && year <= (a.until ?? year))
			byList.set(list, (byList.get(list) ?? 0) + n);
		if (narrow.lists.includes(list))
			byYear.set(year, (byYear.get(year) ?? 0) + n);
	}
	const top = `${h1}${searchForm(a, now, asks, "find", byList)}`;
	if (r.years.length === 0)
		return { status: 200, main: `${top}<p>Nothing found.</p>${TIPS}` };
	const chart = byYear.size === 0 ? "" : when(a, now, byYear);
	if (r.found.length === 0)
		return { status: 200, main: `${top}${chart}<p>Nothing found in ` +
		    `these lists and years. <a href="${searchPath(a, { ...EVERYWHERE,
		    since: undefined, until: undefined })}">Look in all of them` +
		    "</a>.</p>" };
	const answers = await store.answers(r.found.map((m) => m.id));
	const next = a.skip + r.found.length;
	const range = r.found.length === r.total ? "" :
	    `, ${fmt(a.skip + 1)} to ${fmt(next)}`;
	const people = a.by !== "" || r.people.length < 2 ? "" :
	    `<p class="small">Most from ${r.people.map((x) =>
	    `<a href="${searchPath(a, { by: x.author.slice(0, 100) })}">` +
	    `${esc(x.author)}</a> ${fmt(x.n)}`).join(", ")}</p>\n`;
	return { status: 200, main: `${top}${chart}${some ? "<p>No message has " +
	    "all of those words. These have some of them.</p>\n" : ""}` +
	    `<p class="small">${plural(r.total, "message")}${range}</p>
${people}<ul class="found">
${r.found.map((m) => {
		const l = READING.find((x) => x.list === m.list)!;
		const n = answers.get(m.id) ?? 0;
		return `<li><a href="${pathOf(l, m)}">${subjectOf(m)}</a><br>` +
		    `<span class="who">${esc(m.author)}, ${full(m.sent)}, ` +
		    `${l.list}${n === 0 ? "" : `, ${plural(n, "answer")}`}` +
		    `</span><br>${extract(m.extract)}</li>`;
	}).join("\n")}
</ul>
<nav class="turn">${a.skip === 0 ? "<span></span>" :
	    `<a href="${searchPath(a, { skip: Math.max(0, a.skip - MATCHES) })}">` +
	    "← Back</a>"}${next < r.total && next <= MAX_DEPTH ?
	    `<a href="${searchPath(a, { skip: next })}">More →</a>` : ""}</nav>` };
}

export interface Asking {
	ai: Ai;
	/* Questions a day, from everybody together. */
	most: number;
}

/* An answer's text, its citations made links to what was read. */
export function answerHtml(text: string, read: Row[]): string {
	return text.split(/\n\s*\n/).map((x) => `<p>${esc(x.trim())
	    .replace(/\[([0-9]{1,2})\]/g, (_, n) => {
		const m = read[Number(n) - 1];
		const s = m && READING.find((y) => y.list === m.list);
		return s ? `<a class="cite" href="${pathOf(s, m)}">[${Number(n)}]` +
		    "</a>" : "";
	})}</p>`).join("\n");
}

export async function askPage(p: URLSearchParams, store: Store, now: number,
    open: boolean, { ai, most }: Asking): Promise<Page> {
	const a = asked(p);
	const form = `${heading("Ask", a)}${searchForm(a, now, true, "ask")}`;
	const page = (status: number, main: string): Page => ({ status,
	    html: shell(open, "Ask", form + main, undefined, false) });
	const instead = `<a href="${searchPath(a)}">Search for it instead</a>.`;
	if (!/[\p{L}\p{N}]/u.test(a.q))
		return page(400, "<p>Type a question first.</p>");
	if (a.nothing)
		return page(400, UNTICKED);
	if (!await store.takeAsk(new Date(now).toISOString().slice(0, 10), most))
		return page(429, "<p>That is all the questions for today. There " +
		    `are more after midnight UTC. ${instead}</p>`);
	let r;
	try {
		r = await ask(ai, store, a.q, { ...scope(a),
		    by: a.by === "" ? undefined : a.by });
	} catch {
		/* Not why: the reason could quote the question. */
		return page(503, "<p>The model that answers questions is not " +
		    `working just now. ${instead}</p>`);
	}
	const said = r.text === "" ? "<p>The lists held here do not seem to " +
	    `answer that. ${instead}</p>` :
	    `<div class="answer">${answerHtml(r.text, r.read)}
<p class="small">Answer derived using AI from the messages below. AI models can
be wrong. Always review the source to find out what people actually said.</p></div>`;
	return page(200, `${said}
${r.read.length === 0 ? "" : `<h2>Source Material</h2>
<ol class="found">
${r.read.map((m) => {
		const s = READING.find((x) => x.list === m.list)!;
		return `<li><a href="${pathOf(s, m)}">${subjectOf(m)}</a><br>` +
		    `<span class="who">${esc(m.author)}, ${full(m.sent)}, ` +
		    `${s.list}</span></li>`;
	}).join("\n")}
</ol>`}`);
}

export async function readingPage(url: URL, store: Store, now: number,
    open: boolean, asks = false): Promise<Page> {
	const page = (title: string, main: string, s?: Source, status = 200,
	    top = true): Page => ({ status, html: shell(open, title, main, s,
	    top) });
	const missing = (s?: Source, why = "There is no such page.") =>
	    page("Not found", `<h1>Not found</h1>\n<p>${why}</p>`, s, 404);
	const path = url.pathname;
	if (path === "/" )
		return page("Antiquery", await front(store, now, asks), undefined, 200,
		    false);
	if (path === "/pipermail" || path === "/pipermail/")
		return { status: 301, html: "", to: "/" };
	if (path === "/ask")
		return { status: 301, html: "", to: "/search" };
	if (path === "/about")
		return page("About Antiquery", ABOUT);
	if (path === "/status")
		return page("Status", await statusPage(store, now));
	if (path === "/contribute")
		return page("Contribute a list", CONTRIBUTE);
	if (path === "/search") {
		const r = await searchPage(store, url.searchParams, now,
		    asks);
		return page("Search", r.main, undefined, r.status, false);
	}
	const c = /^\/collection\/([a-z-]{1,40})(\/?)$/.exec(path);
	const shown = c === null ? undefined : SHOWN.find((x) => x.id === c[1]);
	if (shown !== undefined)
		return c![2] === "" ? { status: 301, html: "", to: shelf(shown) } :
		    page(shown.name, await collectionPage(store, shown, now, asks),
		    undefined, 200, false);
	const at = /^\/pipermail\/([a-z0-9-]{1,40})(?:\/(.*))?$/.exec(path);
	const s = at === null ? undefined :
	    READING.find((x) => x.list === at[1]);
	if (at === null || s === undefined)
		return missing();
	const rest = at[2];
	if (rest === undefined || rest === "index.html")
		return { status: 301, html: "", to: home(s) };
	if (rest === "")
		return page(s.list, await listPage(store, s, now), s);
	if (rest.startsWith("attachments/"))
		return missing(s, "Attachments are not held here. The list's own " +
		    `archive may still have <a href="${esc(s.base + rest)}">this ` +
		    "one</a>.");
	const f = /^([0-9]{4}[A-Za-z0-9-]{1,10})\/(?:(thread|date|subject|author|index)\.html|(?:n([0-9]{1,10})|([0-9]{1,10}|[A-Z2-7]{32}))\.html)?$/
	    .exec(rest);
	const month = f === null ? undefined :
	    monthsOf(s, now).find((m) => dirOf(s, m) === f[1]);
	if (f === null || month === undefined)
		return missing(s);
	if (f[3] === undefined && f[4] === undefined) {
		if (f[2] === undefined || f[2] === "index")
			return { status: 301, html: "", to: monthPath(s, month) };
		return page(`${s.list}, ${nameOf(s, month)}`,
		    await monthPage(store, s, month, f[2], now), s);
	}
	const m = f[3] !== undefined ?
	    await store.bySeq(s.list, month, Number(f[3])) :
	    await store.byPage(s.list, f[4]);
	if (m === null || m.month !== month)
		return missing(s, "That message is not held here.");
	return page(`${untagged(m)} (${s.list})`, await messagePage(store, s, m), s);
}
