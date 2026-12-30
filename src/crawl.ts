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
 * The crawler (docs/decisions/0002 and 0005). It runs every minute and
 * makes at most one request to each server each time, robots.txt
 * included, so no server sees two from us in one minute. Most minutes it
 * has nothing to ask for. What it fetches goes to R2 as received, and the
 * index is made from there.
 */

import { indexUrl, textUrl } from "./archive.ts";
import { addHashes, parseExport } from "./hyperkitty.ts";
import { addNumbers, parseMailbox, untar } from "./mailbox.ts";
import { addPages, parseIndex, parseMonth, PARSER } from "./pipermail.ts";
import { allowed, MAX_ROBOTS, TOKEN } from "./robots.ts";
import { originOf, type Source, SOURCES } from "./sources.ts";
import { gunzip, type MonthRow, readCapped, type Robots, type Store } from
    "./store.ts";

const HOUR = 3600_000;
const DAY = 24 * HOUR;

/* robots.txt is read before each run, and each hour of a long one. */
export const ROBOTS_AGE = HOUR;
/* RFC 9309 section 2.3.1.2 asks for five at least. */
export const MAX_HOPS = 5;
/* When past months are asked for again: removals reach us that way. */
export const RECHECK = 365 * DAY;
/* 04:30 UTC, about an hour after OARC's server makes the files. */
export const DAILY = 4.5 * HOUR;
/* Days into a month in which the one before is still asked for. */
export const TAIL_DAYS = 3;
export const TIMEOUT = 30_000;
export const MAX_FILE = 4 * 1024 * 1024;
/* A Worker has 128 MB. The largest month held has under 4 MB of text. */
export const MAX_TEXT = 12 * 1024 * 1024;
/* The largest archive given to us that is read, all at once. */
export const MAX_GIVEN = 40 * 1024 * 1024;
/* A run may outlast its minute; the next must not overlap it. */
const LEASE = 5 * 60_000;

export const userAgent = (version: string) =>
    `${TOKEN}/${version} (+https://tieke.mcp.strandkip.nl/crawler)`;

export type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

export interface Crawl {
	fetch: FetchFn;
	store: Store;
	now: number;
	userAgent: string;
	/* The lists to crawl; the tests give their own. */
	sources?: Source[];
}

/* The server said no, or nothing sensible: the run is over. */
class Stop extends Error {
	readonly retryAfter: number;
	constructor(message: string, retryAfter = 0) {
		super(message);
		this.retryAfter = retryAfter;
	}
}

/* One file is no use. It is noted, and the crawl goes on without it. */
class Unusable extends Error {}

export interface Task {
	source: Source;
	month: string;
	what: "text" | "index";
	row: MonthRow | undefined;
}

/*
 * The months a list has had, up to now or to when it closed; or the
 * first month of each quarter, if it is filed by the quarter.
 */
export function monthsOf(s: Pick<Source, "first" | "last" | "quarterly">,
    now: number): string[] {
	const today = new Date(now).toISOString().slice(0, 7);
	const last = s.last !== undefined && s.last < today ? s.last : today;
	const out: string[] = [];
	let [y, m] = s.first.split("-").map(Number);
	for (;;) {
		const month = `${y}-${String(m).padStart(2, "0")}`;
		if (month > last)
			return out;
		out.push(month);
		m += s.quarterly ? 3 : 1;
		if (m > 12) {
			m -= 12;
			y++;
		}
	}
}

/* What to ask for next, if anything: at most one file. */
export function nextTask(now: number, source: Source,
    rows: MonthRow[]): Task | null {
	const by = new Map(rows.map((r) => [r.month, r]));
	const months = monthsOf(source, now).reverse();
	const task = (month: string, what: Task["what"]): Task =>
	    ({ source, month, what, row: by.get(month) });
	for (const m of months)
		if (by.get(m)?.index_due)
			return task(m, "index");
	/* The current month, and for some days the one before; or neither. */
	const today = Math.floor(now / DAY) * DAY + DAILY;
	const due = now >= today ? today : today - DAY;
	const date = new Date(now);
	const begun = date.toISOString().slice(0, 7) === months[0];
	const live = source.last !== undefined ? 0 :
	    begun && date.getUTCDate() <= TAIL_DAYS ? 2 : 1;
	for (const m of months.slice(0, live))
		if ((by.get(m)?.checked ?? 0) < due)
			return task(m, "text");
	/* The back archive, newest first; then the yearly check. */
	for (const m of months)
		if (!by.has(m))
			return task(m, "text");
	for (const m of months)
		if (now - by.get(m)!.checked >= RECHECK)
			return task(m, "text");
	return null;
}

/* Retry-After, in seconds or as a date, as milliseconds; a week at most. */
export function retryAfter(v: string | null, now: number): number {
	if (v === null)
		return 0;
	const ms = /^[0-9]{1,9}$/.test(v.trim()) ? Number(v) * 1000 :
	    Date.parse(v) - now;
	return Number.isNaN(ms) ? 0 : Math.min(Math.max(ms, 0), 7 * DAY);
}

async function get(c: Crawl, url: string, max: number,
    headers: Record<string, string> = {}):
    Promise<{ status: number; headers: Headers; body: Uint8Array }> {
	let r: Response;
	let body: Uint8Array | null;
	try {
		r = await c.fetch(url, {
			headers: { "user-agent": c.userAgent, ...headers },
			redirect: "manual",
			/* Ours to keep, and never a stale copy from the edge. */
			cache: "no-store",
			signal: AbortSignal.timeout(TIMEOUT),
		});
		if (r.status === 429 || r.status >= 500) {
			await r.body?.cancel();
			throw new Stop(`${url}: HTTP ${r.status}`,
			    retryAfter(r.headers.get("retry-after"), c.now));
		}
		body = await readCapped(r.body, max);
	} catch (e) {
		if (e instanceof Stop)
			throw e;
		throw new Stop(`${url}: no answer`);
	}
	if (body === null)
		throw new Unusable(`larger than ${max} bytes`);
	return { status: r.status, headers: r.headers, body };
}

/* Where an answer redirects to, if that is on the same server. */
function redirect(location: string | null, from: string): string | null {
	if (location === null || !URL.canParse(location, from))
		return null;
	const to = new URL(location, from);
	return to.origin === new URL(from).origin ? to.href : null;
}

/*
 * One request for a server's robots.txt: for the file itself or, where
 * `was` says that it has redirected us, for the next address.
 */
async function robots(c: Crawl, origin: string, was: Robots | null):
    Promise<string> {
	const url = was?.to ?? `${origin}/robots.txt`;
	let r;
	try {
		r = await get(c, url, MAX_ROBOTS);
	} catch (e) {
		/* Rules too long to read are rules we cannot say we follow. */
		throw e instanceof Unusable ? new Stop(`${url}: ${e.message}`) : e;
	}
	/* RFC 9309 section 2.3.1.3: none there means nothing is closed. */
	if (r.status >= 400)
		await c.store.setRobots(origin, { text: "", at: c.now });
	/* A 204 is an empty file, which closes nothing. */
	else if (r.status >= 200 && r.status < 300)
		await c.store.setRobots(origin, {
			text: new TextDecoder().decode(r.body), at: c.now });
	else {
		const to = redirect(r.headers.get("location"), url);
		const hops = (was?.hops ?? 0) + 1;
		if (to === null || hops > MAX_HOPS)
			throw new Stop(`${url}: HTTP ${r.status}`);
		await c.store.setRobots(origin, { text: "", at: c.now, to, hops });
		return "robots.txt redirects";
	}
	return "robots.txt read";
}

async function fetchText(c: Crawl, t: Task, url: string): Promise<string> {
	const h: Record<string, string> = {};
	if (t.row?.modified)
		h["if-modified-since"] = t.row.modified;
	if (t.row?.etag)
		h["if-none-match"] = t.row.etag;
	const r = await get(c, url, MAX_FILE, h);
	if (r.status === 304 && t.row !== undefined) {
		await c.store.checked(t.source.list, t.month, c.now);
		return `${t.month} is unchanged`;
	}
	if (r.status === 404) {
		/*
		 * A month with no mail has no file. If we held one, it stays:
		 * a server that has moved looks the same as a removal.
		 */
		await c.store.checked(t.source.list, t.month, c.now);
		return `${t.month} is not there`;
	}
	if (r.status !== 200)
		throw new Stop(`${url}: HTTP ${r.status}`);
	const text = await gunzip(r.body, MAX_TEXT);
	if (text === null)
		throw new Unusable("not a gzip file we can read");
	const three = t.source.kind === "hyperkitty";
	if (three && text === "") {
		/* Mailman 3 gives a month with no mail as an empty file. */
		await c.store.checked(t.source.list, t.month, c.now);
		return `${t.month} is empty`;
	}
	if ((three ? parseExport(text) : parseMonth(text)).length === 0)
		throw new Unusable("no messages in it");
	await c.store.putText(t.source.list, t.month, r.body, {
		checked: c.now,
		modified: r.headers.get("last-modified"),
		etag: r.headers.get("etag"),
	}, !three);
	return `${t.month} fetched`;
}

async function fetchIndex(c: Crawl, t: Task, url: string): Promise<string> {
	const r = await get(c, url, MAX_FILE);
	if (r.status === 404)
		throw new Unusable("its date index is not there");
	if (r.status !== 200)
		throw new Stop(`${url}: HTTP ${r.status}`);
	await c.store.putIndex(t.source.list, t.month, r.body);
	return `${t.month}'s index fetched`;
}

async function file(c: Crawl, t: Task, url: string): Promise<string> {
	try {
		return t.what === "text" ? await fetchText(c, t, url) :
		    await fetchIndex(c, t, url);
	} catch (e) {
		if (!(e instanceof Unusable))
			throw e;
		if (t.what === "text")
			await c.store.unusable(t.source.list, t.month, e.message,
			    c.now);
		else
			await c.store.noIndex(t.source.list, t.month, e.message);
		return `${t.month}: ${e.message}`;
	}
}

/*
 * Indexes a month from what R2 holds. No request is made for it. If R2
 * has lost it, it is to be fetched again, rather than tried for ever.
 */
export async function indexMonth(store: Store, source: Source,
    month: string): Promise<number> {
	const { text, index } = await store.originals(source.list, month);
	const raw = text === null ? null : await gunzip(text, MAX_TEXT);
	if (raw === null) {
		await store.forget(source.list, month);
		return 0;
	}
	const three = source.kind === "hyperkitty";
	const given = source.kind === "given";
	const ms = three ? parseExport(raw) : given ? parseMailbox(raw) :
	    parseMonth(raw);
	if (three)
		await addHashes(ms);
	else if (given)
		addNumbers(ms, month);
	else if (index !== null)
		addPages(ms, parseIndex(new TextDecoder().decode(index)));
	await store.replaceMonth(source, month, ms, PARSER);
	return ms.length;
}

/*
 * Files the months of an archive that was given to us, from the tar file
 * that tools/mailboxes.ts makes, put in R2 by hand (docs/given.md). A new
 * file in its place is filed afresh. Doing it twice does no harm, so one
 * that is interrupted is begun again.
 */
export async function unpack(store: Store, source: Source, now: number):
    Promise<string | null> {
	const parcel = await store.parcel(source.list);
	if (parcel === null)
		return null;
	const { etag, size } = parcel;
	const tar = size > MAX_GIVEN ? null :
	    await store.openParcel(source.list);
	const files = tar === null ? null : untar(tar);
	const months = monthsOf(source, now);
	const held = new Map(files?.map((f) =>
	    [/^([0-9]{4}-[0-9]{2})\.mbox\.gz$/.exec(f.name)?.[1] ?? "", f.body]));
	const odd = [...held.keys()].filter((m) => !months.includes(m));
	if (held.size === 0 || odd.length > 0) {
		await store.unusable(source.list, source.first,
		    "the file given is not one we can read", now);
		await store.opened(source.list, etag);
		return `${source.list}: the file given is no use`;
	}
	/* A few at a time: a Worker may have six connections open. */
	for (let i = 0; i < months.length; i += 5)
		await Promise.all(months.slice(i, i + 5).map((m) => {
			const body = held.get(m);
			return body === undefined ?
			    store.checked(source.list, m, now) :
			    store.putText(source.list, m, body, { checked: now,
			    modified: null, etag: null }, false);
		}));
	await store.opened(source.list, etag);
	return `${source.list}: ${held.size} months filed`;
}

/* One minute's work. Returns what it did, for the tests. */
export async function step(c: Crawl): Promise<string> {
	if (!(await c.store.lease(c.now, LEASE)))
		return "another run is going";
	try {
		return await work(c);
	} finally {
		await c.store.release();
	}
}

async function work(c: Crawl): Promise<string> {
	/* The servers, each with the lists it has; and what we were given. */
	const servers = new Map<string, Source[]>();
	const given: Source[] = [];
	for (const s of c.sources ?? SOURCES)
		if (s.kind === "given")
			given.push(s);
		else
			servers.set(originOf(s),
			    [...servers.get(originOf(s)) ?? [], s]);
	const did: string[] = [];
	for (const s of given) {
		const r = await unpack(c.store, s, c.now);
		if (r !== null)
			did.push(r);
	}
	/* As many months as can arrive in a minute, so none pile up. */
	for (const sources of [...servers.values(), given])
		for (const source of sources) {
			const m = await c.store.unindexed(source.list, PARSER);
			if (m === null)
				continue;
			const n = await indexMonth(c.store, source, m);
			did.push(`${source.list} ${m} indexed, ${n} messages`);
			break;
		}
	/* All at once: a slow server does not keep the others waiting. */
	const all = await Promise.allSettled([...servers].map(
	    ([origin, sources]) => ask(c, origin, sources)));
	for (const r of all) {
		if (r.status === "rejected")
			throw r.reason;
		if (r.value !== null)
			did.push(r.value);
	}
	return did.join("; ") || "nothing to do";
}

/* At most one request to one server, whichever of its lists it is for. */
async function ask(c: Crawl, origin: string, sources: Source[]):
    Promise<string | null> {
	const pause = await c.store.pause(origin);
	if (pause.until > c.now)
		return "paused";
	for (const source of sources) {
		const t = nextTask(c.now, source,
		    await c.store.months(source.list));
		if (t === null)
			continue;
		const url = (t.what === "text" ? textUrl : indexUrl)(source,
		    t.month);
		const path = url.slice(origin.length);
		try {
			const r = await c.store.robots(origin);
			if (r === null || c.now - r.at >= ROBOTS_AGE)
				return await robots(c, origin, null);
			if (r.to !== undefined)
				return await robots(c, origin, r);
			if (!allowed(r.text, path))
				throw new Stop(`${origin}/robots.txt closes ` +
				    `${path} to us`, DAY);
			const did = await file(c, t, url);
			await c.store.resume(origin);
			return `${source.list} ${did}`;
		} catch (e) {
			if (!(e instanceof Stop))
				throw e;
			/* An hour, then two, up to a day; longer if asked. */
			const wait = Math.max(e.retryAfter,
			    Math.min(DAY, HOUR * 2 ** Math.min(pause.failures, 5)));
			await c.store.setPause(origin, { until: c.now + wait,
			    failures: pause.failures + 1, why: e.message });
			return `stopped: ${e.message}`;
		}
	}
	return null;
}
