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

import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { indexMonth, monthsOf, nextTask, retryAfter, step, userAgent } from
    "../src/crawl.ts";
import { archive, at, crawl, DEC, indexOf, LIST, NOV, OCT, Server, textOf,
    World } from "./world.ts";

const MIN = 60_000;
const ORIGIN = "https://lists.example.org";

/* Runs the crawler every minute until it has nothing to do. */
async function run(w: World, s: Server, from: number, max = 40):
    Promise<number> {
	let now = from;
	for (let i = 0; i < max; i++, now += MIN)
		if (await step(crawl(w, s, now)) === "nothing to do")
			return now;
	assert.fail("the crawler never finished");
}

const count = (w: World) => (w.sqlite.prepare(
    "SELECT count(*) AS n FROM messages").get() as { n: number }).n;

test("the first crawl: one request a run, robots.txt first", async () => {
	const w = new World();
	const s = archive();
	let now = at("2026-12-10 12:00");
	for (let i = 0; i < 12; i++, now += MIN) {
		const before = s.asked.length;
		await step(crawl(w, s, now));
		assert.ok(s.asked.length - before <= 1);
	}
	assert.deepEqual(s.paths(), [
		"https://lists.example.org/robots.txt",
		"2026-December.txt.gz", "2026-December/date.html",
		"2026-November.txt.gz", "2026-November/date.html",
		"2026-October.txt.gz", "2026-October/date.html"]);
	for (const a of s.asked) {
		assert.equal(a.headers.get("user-agent"), "tieke-test/0");
		/* Never followed to somewhere robots.txt was not asked about. */
		assert.equal(a.init.redirect, "manual");
		assert.equal(a.init.cache, "no-store");
	}
	assert.equal(count(w), 5);
	const m = await w.store.byPage("dns-operations", "000103");
	assert.equal(m?.subject, "Anycast & <drains>");
	/* The originals are as they were sent. */
	assert.deepEqual(w.r2.get("pipermail/dns-operations/2026-10.txt.gz"),
	    s.files.get(`${LIST.base}2026-October.txt.gz`)!.body);
});

test("two lists: one request a run between them", async () => {
	const w = new World();
	const s = archive();
	const two = { number: 2, list: "two", about: "another list",
	    collection: "operations",
	    base: "https://lists.example.org/pipermail/two/", first: "2026-10" };
	/* Only October has mail: one message, sent to both lists. */
	for (const [f, body] of [["2026-October.txt.gz",
	    new Uint8Array(gzipSync(textOf([OCT[0]])))],
	    ["2026-October/date.html", indexOf([OCT[0]], 7)]] as const)
		s.files.set(two.base + f, { body });
	let now = at("2026-12-10 12:00");
	for (let i = 0; i < 20; i++, now += MIN) {
		const before = s.asked.length;
		await step({ ...crawl(w, s, now), sources: [LIST, two] });
		assert.ok(s.asked.length - before <= 1);
	}
	/* The first list is finished before the second is begun. */
	assert.deepEqual(s.asked.slice(7).map((a) => a.url), [
		"2026-December.txt.gz", "2026-November.txt.gz",
		"2026-October.txt.gz", "2026-October/date.html"]
	    .map((f) => two.base + f));
	const held = await w.store.held();
	assert.deepEqual(held.map((h) => [h.list, h.messages, h.months,
	    h.settled]), [["dns-operations", 5, 3, 3], ["two", 1, 1, 3]]);
	/* Each list keeps its own copy, and its own thread. */
	const m = await w.store.byPage("two", "000007");
	assert.equal((await w.store.thread("two", m!.id, 9)).length, 1);
	const o = await w.store.byPage("dns-operations", "000100");
	assert.equal((await w.store.thread("dns-operations", o!.id, 9)).length, 3);
});

test("two servers: one in trouble does not stop the other", async () => {
	const w = new World();
	const s = archive();
	const other = { number: 2, list: "two", about: "another list",
	    collection: "operations",
	    base: "https://lists.example.net/pipermail/two/", first: "2026-12" };
	const f = async (url: string, init: RequestInit) =>
	    url.startsWith(ORIGIN) ? s.fetch(url, init) :
	    (theirs.push(url), new Response("", { status: 503 }));
	const theirs: string[] = [];
	const c = (now: number) => ({ ...crawl(w, s, now), fetch: f,
	    sources: [other, LIST] });
	const start = at("2026-12-10 12:00");
	for (let i = 1; i <= 12; i++) {
		await step(c(start + i * MIN));
		/* One request to each, in the same minute. */
		if (i < 8)
			assert.equal(s.asked.length, i);
	}
	assert.equal(theirs.length, 1);
	assert.equal(count(w), 5);
	assert.equal((await w.store.pause("https://lists.example.net")).failures,
	    1);
	assert.equal((await w.store.pause(ORIGIN)).failures, 0);
});

test("a list that has closed is not asked for news", async () => {
	const w = new World();
	const s = archive();
	const closed = { ...LIST, last: "2026-11" };
	const go = async (now: number) => {
		s.asked.length = 0;
		for (let i = 0; i < 12; i++, now += MIN)
			await step({ ...crawl(w, s, now), sources: [closed] });
		return s.paths().filter((p) => p.endsWith(".gz"));
	};
	const all = ["2026-November.txt.gz", "2026-October.txt.gz"];
	assert.deepEqual(await go(at("2026-12-01 12:00")), all);
	assert.deepEqual(await go(at("2026-12-02 12:00")), []);
	assert.deepEqual(await go(at("2027-06-01 12:00")), []);
	/* Removals still reach us, once a year. */
	assert.deepEqual(await go(at("2027-12-02 12:00")), all);
});

test("a month is settled once it is indexed, not before", async () => {
	const w = new World();
	const settled = async () => (await w.store.held())[0].settled;
	const text = () => w.store.putText(LIST.list, "2026-10",
	    new Uint8Array(gzipSync(textOf(OCT))),
	    { checked: 1, modified: null, etag: null });
	await text();
	assert.equal(await settled(), 0);
	await w.store.putIndex(LIST.list, "2026-10",
	    new TextEncoder().encode(indexOf(OCT, 100)));
	assert.equal(await settled(), 0);
	await indexMonth(w.store, LIST, "2026-10");
	assert.equal(await settled(), 1);
	/* Fetched again, and waiting for its index. */
	await text();
	assert.equal(await settled(), 0);
});

test("each day: the current month, only if it has changed", async () => {
	const w = new World();
	const s = archive();
	await run(w, s, at("2026-12-10 12:00"));
	s.asked.length = 0;
	/* Not before 04:30 UTC. */
	assert.equal(await step(crawl(w, s, at("2026-12-11 04:29"))),
	    "nothing to do");
	await run(w, s, at("2026-12-11 04:30"));
	assert.deepEqual(s.paths(), ["https://lists.example.org/robots.txt",
	    "2026-December.txt.gz"]);
	assert.equal(s.asked[1].headers.get("if-modified-since"),
	    "Wed, 02 Dec 2026 03:27:01 GMT");
	assert.equal(count(w), 5);
	/* Now with one more message. */
	s.month("2026-December", [...DEC, { ...DEC[0], msgid: "new@example.org",
	    subject: "Another" }], 104, "Sat, 12 Dec 2026 03:27:01 GMT");
	s.asked.length = 0;
	await run(w, s, at("2026-12-12 04:30"));
	assert.equal(s.asked.length, 3);
	assert.equal(count(w), 6);
	assert.equal((await w.store.month("dns-operations", "2026-12"))[1].page,
	    "000105");
});

test("an ETag does as well as a date", async () => {
	const w = new World();
	const s = archive();
	const dec = s.files.get(`${LIST.base}2026-December.txt.gz`)!;
	delete dec.modified;
	dec.etag = "\"v1\"";
	await run(w, s, at("2026-12-10 12:00"));
	s.asked.length = 0;
	await run(w, s, at("2026-12-11 04:30"));
	assert.equal(s.asked[1].headers.get("if-none-match"), "\"v1\"");
	assert.equal(s.asked.length, 2);
});

test("a new month: the one before is asked for three days more", async () => {
	const w = new World();
	const s = archive();
	await run(w, s, at("2026-12-31 12:00"));
	const texts = async (day: string) => {
		s.asked.length = 0;
		await run(w, s, at(`${day} 05:00`));
		return s.paths().filter((p) => p.endsWith(".gz"));
	};
	/* January has no file until its first message. */
	assert.deepEqual(await texts("2027-01-01"),
	    ["2027-January.txt.gz", "2026-December.txt.gz"]);
	await texts("2027-01-02");
	assert.deepEqual(await texts("2027-01-03"),
	    ["2027-January.txt.gz", "2026-December.txt.gz"]);
	assert.deepEqual(await texts("2027-01-04"), ["2027-January.txt.gz"]);
	assert.equal(count(w), 5);
});

test("a list filed by the quarter is asked for by it", async () => {
	const w = new World();
	const s = archive();
	const q = { number: 2, list: "q", about: "by the quarter",
	    collection: "operations",
	    quarterly: true as const, first: "2026-04",
	    base: "https://lists.example.org/pipermail/q/" };
	const go = async (day: string) => {
		s.asked.length = 0;
		for (let i = 0; i < 9; i++)
			await step({ ...crawl(w, s, at(`${day} 05:00`) + i * MIN),
			    sources: [q] });
		return s.asked.slice(1).map((a) => a.url.slice(q.base.length));
	};
	s.files.set(`${q.base}2026q2.txt.gz`,
	    { body: new Uint8Array(gzipSync(textOf(OCT))) });
	s.files.set(`${q.base}2026q2/date.html`, { body: indexOf(OCT, 7) });
	assert.deepEqual(await go("2026-12-10"), ["2026q4.txt.gz",
	    "2026q3.txt.gz", "2026q2.txt.gz", "2026q2/date.html"]);
	assert.equal((await w.store.month("q", "2026-04")).length, 2);
	/* The one before is asked for when a quarter begins, not a month. */
	assert.deepEqual(await go("2027-01-03"),
	    ["2027q1.txt.gz", "2026q4.txt.gz"]);
	assert.deepEqual(await go("2027-01-04"), ["2027q1.txt.gz"]);
	assert.deepEqual(await go("2027-02-01"), ["2027q1.txt.gz"]);
});

test("once a year: a removal reaches us", async () => {
	const w = new World();
	const s = archive();
	await run(w, s, at("2026-12-10 12:00"));
	s.month("2026-October", [OCT[1]], 101, "Wed, 01 Dec 2027 03:27:01 GMT");
	const rows = await w.store.months("dns-operations");
	const oct = (now: string) => nextTask(at(now), { ...LIST },
	    rows.map((r) => r.month === "2026-10" ? r :
	    { ...r, checked: at(now) }).concat(monthsOf({ first: "2027-01" }, at(now))
	    .map((month) => ({ month, checked: at(now), modified: null,
	    etag: null, index_due: 0, messages: 0 }))));
	assert.equal(oct("2027-12-09 12:00"), null);
	assert.equal(oct("2027-12-11 12:00")?.month, "2026-10");
	await run(w, s, at("2027-12-11 12:00"), 80);
	assert.deepEqual((await w.store.month("dns-operations", "2026-10"))
	    .map((m) => m.page), ["000101"]);
	/* It cannot be found any more, either. */
	assert.equal((await w.store.find({ match: "\"graphs\"", sort: "newest",
	    limit: 9, offset: 0 })).total, 0);
});

test("robots.txt is obeyed, and read again each hour", async () => {
	const w = new World();
	const s = archive();
	const robots = "https://lists.example.org/robots.txt";
	s.files.set(robots, { body: "User-agent: tieke\nDisallow: /pipermail/" });
	const now = at("2026-12-10 12:00");
	await step(crawl(w, s, now));
	assert.match(await step(crawl(w, s, now + MIN)), /closes .* to us/);
	/* Nothing more for a day; then robots.txt, and nothing else. */
	assert.equal(await step(crawl(w, s, now + 23 * 60 * MIN)), "paused");
	assert.deepEqual(s.paths(), [robots]);
	s.files.delete(robots);
	await run(w, s, now + 25 * 60 * MIN);
	assert.equal(count(w), 5);
	/* In a long run, too: an hour on, it is read before anything else. */
	const w2 = new World();
	const s2 = archive();
	await step(crawl(w2, s2, now));
	await step(crawl(w2, s2, now + MIN));
	await step(crawl(w2, s2, now + 60 * MIN));
	assert.equal(s2.paths()[2], robots);
});

test("a robots.txt that redirects on its own server", async () => {
	const robots = `${ORIGIN}/robots.txt`;
	const to = (location: string) => new Response("", { status: 302,
	    headers: { location } });
	const now = at("2026-12-10 12:00");
	const world = (rules: string) => {
		const w = new World();
		const s = archive();
		const real = { url: `${ORIGIN}/rules/2` };
		s.files.set(real.url, { body: rules });
		const f = async (url: string, init: RequestInit) => {
			const r = await s.fetch(url, init);
			return url === robots ? to("/rules/1") :
			    url === `${ORIGIN}/rules/1` ? to("2") : r;
		};
		return { w, s, go: (t: number) =>
		    step({ ...crawl(w, s, t), fetch: f }) };
	};
	/* A step a run, and nothing else until the end of them. */
	const a = world("");
	assert.equal(await a.go(now), "robots.txt redirects");
	assert.equal(await a.go(now + MIN), "robots.txt redirects");
	assert.equal(await a.go(now + 2 * MIN), "robots.txt read");
	await a.go(now + 3 * MIN);
	assert.deepEqual(a.s.paths(), [robots, `${ORIGIN}/rules/1`,
	    `${ORIGIN}/rules/2`, "2026-December.txt.gz"]);
	/* An hour on, it begins again from the beginning. */
	await a.go(now + 62 * MIN);
	assert.equal(a.s.paths().at(-1), robots);
	/* So it does if it was left half way. */
	await a.go(now + 180 * MIN);
	assert.equal(a.s.paths().at(-1), robots);
	/* What it finds there is obeyed. */
	const b = world("User-agent: *\nDisallow: /pipermail/");
	for (let i = 0; i < 3; i++)
		await b.go(now + i * MIN);
	assert.match(await b.go(now + 3 * MIN), /closes .* to us/);
	assert.equal(b.s.asked.length, 3);
	/* Five steps, and no more. */
	const w = new World();
	const s = archive();
	s.answer = () => to("/rules/x");
	for (let i = 0; i < 5; i++)
		assert.equal(await step(crawl(w, s, now + i * MIN)),
		    "robots.txt redirects");
	assert.match(await step(crawl(w, s, now + 5 * MIN)), /^stopped: /);
	assert.equal(await step(crawl(w, s, now + 6 * MIN)), "paused");
	assert.equal(s.asked.length, 6);
	/* The pause outlasts the way it had come: it begins again. */
	await step(crawl(w, s, now + 65 * MIN));
	assert.equal(s.paths().at(-1), robots);
});

test("no robots.txt that can be read, no crawl", async () => {
	for (const answer of [() => new Response("", { status: 503 }),
	    () => new Response("", { status: 301,
	    headers: { location: "https://elsewhere.example/" } }),
	    () => new Response("", { status: 302,
	    headers: { location: "http://lists.example.org/robots.txt" } }),
	    () => new Response("", { status: 302 }),
	    () => new Response("", { status: 302,
	    headers: { location: "https://" } }),
	    () => new Response("x".repeat(600 * 1024)),
	    () => { throw new TypeError("no route"); }]) {
		const w = new World();
		const s = archive();
		s.answer = answer;
		const now = at("2026-12-10 12:00");
		assert.match(await step(crawl(w, s, now)), /^stopped: /);
		assert.equal(await step(crawl(w, s, now + 59 * MIN)), "paused");
		assert.equal(s.asked.length, 1);
	}
});

test("a server in trouble is left alone, longer each time", async () => {
	const w = new World();
	const s = archive();
	let now = at("2026-12-10 12:00");
	await step(crawl(w, s, now));
	s.answer = () => new Response("", { status: 500 });
	const waits: number[] = [];
	for (let i = 0; i < 7; i++) {
		now += MIN;
		await step(crawl(w, s, now));
		const until = (await w.store.pause(ORIGIN)).until;
		waits.push((until - now) / (60 * MIN));
		now = until;
	}
	assert.deepEqual(waits, [1, 2, 4, 8, 16, 24, 24]);
	/* Retry-After, when it asks for longer. */
	s.answer = () => new Response("", { status: 429,
	    headers: { "retry-after": "172800" } });
	await step(crawl(w, s, now));
	assert.equal((await w.store.pause(ORIGIN)).until - now, 48 * 60 * MIN);
	/* Then it is well again, and so are we. */
	s.answer = null;
	await run(w, s, now + 49 * 60 * MIN);
	assert.equal((await w.store.pause(ORIGIN)).failures, 0);
	assert.equal(count(w), 5);
});

test("Retry-After, in both forms", () => {
	const now = at("2026-12-10 12:00");
	assert.equal(retryAfter(null, now), 0);
	assert.equal(retryAfter("120", now), 120000);
	assert.equal(retryAfter("Thu, 10 Dec 2026 12:01:00 GMT", now), 60000);
	assert.equal(retryAfter("Thu, 10 Dec 2020 12:01:00 GMT", now), 0);
	assert.equal(retryAfter("999999999", now), 7 * 86400000);
	assert.equal(retryAfter("soon", now), 0);
});

test("a file that is no use does not stop the rest, or lose what we had",
    async () => {
	const w = new World();
	const s = archive();
	const nov = `${LIST.base}2026-November.txt.gz`;
	const good = s.files.get(nov)!;
	s.files.set(nov, { body: "<html>Sorry</html>" });
	s.files.delete(`${LIST.base}2026-October/date.html`);
	await run(w, s, at("2026-12-10 12:00"));
	assert.equal(count(w), 3);
	const oct = await w.store.month("dns-operations", "2026-10");
	assert.deepEqual(oct.map((m) => m.page), [null, null]);
	assert.equal((await w.store.held())[0].problems, 2);
	assert.equal(w.r2.has("pipermail/dns-operations/2026-11.txt.gz"), false);

	const w2 = new World();
	s.files.set(nov, good);
	await run(w2, s, at("2026-12-10 12:00"));
	const dec = `${LIST.base}2026-December.txt.gz`;
	for (const [i, body] of ["<html>", gzipSync("Moved."), null].entries()) {
		if (body === null)
			s.files.delete(dec);
		else
			s.files.set(dec, { body });
		await run(w2, s, at(`2026-12-1${i + 1} 12:00`));
		assert.equal(count(w2), 5);
		assert.ok((await w2.store.originals(LIST.list, "2026-12"))
		    .text!.length > 100);
	}
});

test("two runs never overlap, and one that died is forgotten", async () => {
	const w = new World();
	const s = archive();
	const now = at("2026-12-10 12:00");
	assert.equal(await w.store.lease(now, 5 * MIN), true);
	assert.equal(await step(crawl(w, s, now + MIN)), "another run is going");
	assert.equal(s.asked.length, 0);
	assert.equal(await step(crawl(w, s, now + 5 * MIN)), "robots.txt read");
});

test("a new reading indexes again without asking anyone", async () => {
	const w = new World();
	const s = archive();
	const now = await run(w, s, at("2026-12-10 12:00"));
	s.asked.length = 0;
	w.sqlite.exec("UPDATE months SET parser = 99; DELETE FROM messages");
	await run(w, s, now);
	assert.equal(s.asked.length, 0);
	assert.equal(count(w), 5);
});

test("a month whose original is lost is fetched again", async () => {
	const w = new World();
	const s = archive();
	const now = await run(w, s, at("2026-12-10 12:00"));
	w.r2.clear();
	w.sqlite.exec("UPDATE months SET parser = 0 WHERE month = '2026-11'");
	s.asked.length = 0;
	await run(w, s, now);
	assert.deepEqual(s.paths().filter((p) => !p.endsWith("robots.txt")),
	    ["2026-November.txt.gz", "2026-November/date.html"]);
	assert.equal(s.asked[0].headers.get("if-modified-since"), null);
	assert.equal(count(w), 5);
});

test("a message withheld on request stays out", async () => {
	const w = new World();
	const s = archive();
	const now = await run(w, s, at("2026-12-10 12:00"));
	w.sqlite.exec("INSERT INTO withheld VALUES ('dns-operations', " +
	    "'a2@example.org'); UPDATE months SET parser = 0 " +
	    "WHERE month = '2026-11'");
	await run(w, s, now);
	const nov = await w.store.month("dns-operations", "2026-11");
	/* The other keeps its ID. */
	assert.deepEqual(nov.map((m) => [m.seq, m.page]), [[2, "000103"]]);
	assert.equal((await w.store.find({ match: "\"cured\"", sort: "newest",
	    limit: 9, offset: 0 })).total, 0);
});

test("a big month goes to D1 in pieces", async () => {
	const w = new World();
	const s = new Server();
	s.month("2026-October", Array.from({ length: 900 }, (_, i) => ({
	    ...NOV[0], msgid: `${i}@x`, subject: `S ${i}`,
	    body: "é ".repeat(3000) })), 1, "x");
	const src = { ...LIST };
	const f = s.files.get(`${LIST.base}2026-October.txt.gz`)!;
	await w.store.putText(src.list, "2026-10", f.body as Uint8Array,
	    { checked: 1, modified: null, etag: null });
	assert.equal(await indexMonth(w.store, src, "2026-10"), 900);
	assert.equal(count(w), 900);
});

test("the crawler says who it is", () => {
	assert.equal(userAgent("1.2.3"),
	    "tieke/1.2.3 (+https://tieke.mcp.strandkip.nl/crawler)");
});
