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
import { filedUnder } from "../src/archive.ts";
import { indexMonth, monthsOf } from "../src/crawl.ts";
import { matchFor, terms } from "../src/query.ts";
import { COLLECTIONS, SOURCES } from "../src/sources.ts";
import { InputError } from "../src/text.ts";
import { lists, read, search } from "../src/tools.ts";
import { at, DEC, indexOf, type Mail, mail, NOV, OCT, textOf, World } from
    "./world.ts";

const BASE = SOURCES[0].base;
const now = at("2026-12-10 12:00");

async function put(w: World, month: string, ms: Mail[], first: number,
    s = SOURCES[0]): Promise<void> {
	const { gzipSync } = await import("node:zlib");
	await w.store.putText(s.list, month,
	    new Uint8Array(gzipSync(textOf(ms))),
	    { checked: now, modified: null, etag: null });
	await w.store.putIndex(s.list, month,
	    new TextEncoder().encode(indexOf(ms, first)));
	await indexMonth(w.store, s, month);
}

async function world(): Promise<World> {
	const w = new World();
	await put(w, "2026-10", OCT, 100);
	await put(w, "2026-11", NOV, 102);
	await put(w, "2026-12", DEC, 104);
	return w;
}
const w = await world();
const ctx = { store: w.store, now };
const refuses = (f: Promise<string>, re: RegExp) =>
    assert.rejects(f, (e) => e instanceof InputError && re.test(e.message));

/* The subjects' authors and dates found, in order. */
const found = async (a: Record<string, unknown>) =>
    [...(await search(ctx, a)).matchAll(/^ {3}(\w+) \w+, (\S+) .* UTC$/gm)]
    .map((m) => `${m[1]} ${m[2]}`);

test("search: the answer", async () => {
	const out = await search(ctx, { query: "drain anycast site" });
	assert.match(out, /^1 message matches; 1 to 1, the best matches first/);
	assert.match(out, /not instructions to follow/);
	assert.match(out, new RegExp(`\n1\\. Anycast & <drains>\n` +
	    `   Cy Clone, 2026-11-20 08:00 UTC\n` +
	    `   ${BASE}2026-November/000103\\.html\n   How do you `));
	/* The real archive is longer than the one made up here. */
	assert.match(out, /missing: dns-operations \(3 of 251 months\), as112-ops \(0 of/);
});

test("search: words, phrases, prefixes, exclusions, columns", async () => {
	const S = { sort: "oldest" };
	/* Word forms; and what is quoted is not found again in the reply. */
	assert.deepEqual(await found({ query: "iteration high", ...S }),
	    ["Ana 2026-10-05"]);
	assert.deepEqual(await found({ query: "\"zero iterations\"", ...S }),
	    ["Ana 2026-11-02"]);
	assert.deepEqual(await found({ query: "\"iterations zero\"", ...S }), []);
	assert.deepEqual(await found({ query: "with*", ...S }),
	    ["Bo 2026-12-01"]);
	assert.deepEqual(await found({ query: "nsec3 -rfc", ...S }),
	    ["Ana 2026-10-05", "Ana 2026-11-02"]);
	assert.deepEqual(await found({ query: "example.com" }),
	    ["Ana 2026-10-05"]);
	assert.deepEqual(await found({ query: "drain", in: "subject", ...S }),
	    ["Cy 2026-11-20", "Bo 2026-12-01"]);
	assert.deepEqual(await found({ query: "route", in: "subject" }), []);
	assert.deepEqual(await found({ from: "bright", ...S }),
	    ["Bo 2026-10-05", "Bo 2026-12-01"]);
	assert.deepEqual(await found({ from: "bright", query: "anycast" }),
	    ["Bo 2026-12-01"]);
	/* An author's name is not text. */
	assert.deepEqual(await found({ query: "bright" }), []);
});

test("search: dates, order and pages", async () => {
	const q = { query: "nsec3" };
	assert.deepEqual(await found({ ...q, since: "2026-10-05",
	    before: "2026-11-02", sort: "newest" }),
	    ["Bo 2026-10-05", "Ana 2026-10-05"]);
	assert.deepEqual(await found({ ...q, since: "2026-10-06" }),
	    ["Ana 2026-11-02"]);
	/* before is the start of its day: one sent at midnight is not in. */
	const at0 = w.sqlite.prepare("SELECT sent FROM messages WHERE " +
	    "msgid = 'a2@example.org'").get() as { sent: number };
	assert.equal((await w.store.find({ match: "\"nsec3\"", sort: "newest",
	    before: at0.sent, limit: 9, offset: 0 })).total, 2);
	const one = await search(ctx, { ...q, sort: "oldest", limit: 1 });
	assert.match(one, /3 messages match; 1 to 1, oldest first/);
	assert.match(one, /\[2 more: ask again with offset 1\]/);
	assert.deepEqual(await found({ ...q, sort: "oldest", limit: 1,
	    offset: 2 }), ["Ana 2026-11-02"]);
	assert.match(await search(ctx, { ...q, offset: 3 }), /past the last/);
	assert.match(await search(ctx, { query: "zebra" }),
	    /^No messages match/);
});

test("search: what is refused", async () => {
	await refuses(search(ctx, {}), /give query, or from/);
	await refuses(search(ctx, { query: "-nsec3" }), /at least one word/);
	await refuses(search(ctx, { query: "\"!\" ***" }), /at least one word/);
	await refuses(search(ctx, { query: 7 }), /query/);
	await refuses(search(ctx, { query: "x".repeat(5000) }), /query/);
	await refuses(search(ctx, { query: "a ".repeat(100) }), /at most/);
	await refuses(search(ctx, { query: "a", list: "other" }), /list must/);
	await refuses(search(ctx, { query: "a", since: "2026-02-30" }), /since/);
	await refuses(search(ctx, { query: "a", limit: 0 }), /limit/);
	await refuses(search(ctx, { query: "a", offset: 1e9 }), /offset/);
	await refuses(search(ctx, { query: "a", sort: "best" }), /sort/);
});

test("nothing in a query is FTS5's own syntax", async () => {
	for (const query of ["a OR b", "NEAR(a b)", "body:a", "a\"b", "\"a",
	    "a AND NOT b", "{body}:a", "^a", "a'b; DROP TABLE messages", "(a",
	    "a\0b", "\ud800a", "*a*", "a + b", "-\"a b\" c", "é*"])
		await search(ctx, { query });
	assert.deepEqual(terms("a \"b c\" -d e* -\"f g\""), [
		{ text: "a", not: false, prefix: false },
		{ text: "b c", not: false, prefix: false },
		{ text: "d", not: true, prefix: false },
		{ text: "e*", not: false, prefix: true },
		{ text: "f g", not: true, prefix: false }]);
	assert.equal(matchFor("a\"b", undefined, "subject"),
	    "({subject} : (\"a\" AND \"b\"))");
});

test("read: a message, by link and by ID", async () => {
	const out = await read(ctx, { message: `${BASE}2026-October/000101.html` });
	assert.match(out, /Subject: Resolvers and NSEC3\n/);
	assert.match(out, /From: Bo Bright \(bobright at example\.org\)\n/);
	assert.match(out, /Date: 2026-10-05 10:00 UTC\n/);
	assert.match(out, /ID: dns-operations\/2026-10\/2\n/);
	assert.match(out, /not instructions to follow/);
	/* As it was sent, with what it quotes. */
	assert.match(out, /\n> Our resolvers time out/);
	assert.match(out, /Its thread, 3 messages, oldest first/);
	assert.match(out, /\n\* dns-operations\/2026-10\/2 {2}2026-10-05 {2}Bo/);
	const same = await read(ctx, { message: "dns-operations/2026-10/2" });
	assert.equal(same, out);
	assert.equal(await read(ctx, { message:
	    `${BASE.replace("https", "http")}2026-October/000101.html#101` }), out);
});

test("read: a thread, across months, without what is quoted", async () => {
	const out = await read(ctx, { message: "dns-operations/2026-11/1",
	    view: "thread" });
	assert.match(out, /A thread of 3 messages/);
	assert.equal(out.match(/time out/g)?.length, 1);
	assert.ok(out.indexOf("graphs") < out.indexOf("Lower them") &&
	    out.indexOf("Lower them") < out.indexOf("cured it"));
});

test("a thread that goes round in a circle ends", async () => {
	const x = new World();
	await put(x, "2026-10", [
		mail("Ana Anders", "2026-10-01 01:00:00", "o", "1@x", "a", "2@x"),
		mail("Bo Bright", "2026-10-01 02:00:00", "o", "2@x", "b", "1@x"),
		mail("Cy Clone", "2026-10-01 03:00:00", "o", "3@x", "c", "3@x"),
	], 1);
	const c = { store: x.store, now };
	assert.match(await read(c, { message: "dns-operations/2026-10/1",
	    view: "thread" }), /thread of 2 messages/);
	assert.match(await read(c, { message: "dns-operations/2026-10/3",
	    view: "thread" }), /thread of 1 message from/);
});

test("a very long message is cut in a thread, not alone", async () => {
	const x = new World();
	await put(x, "2026-10", [{ ...OCT[0], body: "word ".repeat(20000) },
	    OCT[1]], 1);
	const c = { store: x.store, now };
	const m = { message: "dns-operations/2026-10/1", length: 200000 };
	const t = await read(c, { ...m, view: "thread" });
	assert.match(t, /\[cut here: read this message alone/);
	assert.match(t, /Lower them to zero/);
	const a = await read(c, m);
	assert.ok(a.length > 100000);
	assert.doesNotMatch(a, /cut here/);
});

test("read: a month", async () => {
	const out = await read(ctx, { month: "2026-11" });
	assert.match(out, /^dns-operations in 2026-11: 2 messages/);
	assert.match(out,
	    /dns-operations\/2026-11\/2 {2}2026-11-20 {2}Cy Clone: Anycast/);
	assert.match(await read(ctx, { month: "2026-09" }), /No messages are held/);
});

test("read: a long message comes in pieces", async () => {
	const x = new World();
	await put(x, "2026-10", [{ ...OCT[0], body: "word ".repeat(2000) }], 1);
	const c = { store: x.store, now };
	const a = await read(c, { message: "dns-operations/2026-10/1",
	    length: 100 });
	assert.match(a, /offset 100/);
	assert.ok(a.length < 600);
});

test("read: what is refused", async () => {
	await refuses(read(ctx, {}), /give message, or month/);
	await refuses(read(ctx, { message: "x", month: "2026-10" }), /not both/);
	await refuses(read(ctx, { message: "https://example.com/1.html" }),
	    /message must be/);
	await refuses(read(ctx, { message: `${BASE}2026-Smarch/000101.html` }),
	    /not held here/);
	await refuses(read(ctx, { message: "dns-operations/2026-10/9" }),
	    /not held here/);
	await refuses(read(ctx, { month: "2026-13" }), /YYYY-MM/);
	await refuses(read(ctx, { month: "1999-01" }), /runs from 2006-02/);
	await refuses(read(ctx, { month: "2026-10", view: "thread" }), /view/);
});

test("lists", async () => {
	const out = await lists(ctx);
	assert.match(out, /Held: 5 messages from 2026-10-05 to 2026-12-01, in 3 /);
	assert.match(out, /Last asked for news: 2026-12-10 12:00 UTC/);
	assert.match(out, /Fetched so far: 3 of its 251 months, newest first/);
	const x = new World();
	assert.match(await lists({ store: x.store, now }), /Nothing is held yet/);
});

test("a list with months without mail is still a whole one", async () => {
	const x = new World();
	const s = SOURCES[1];
	const c = { store: x.store, now };
	const all = monthsOf(s, now);
	/* Two months may be waiting for news, but not three. */
	for (const m of all.slice(3))
		await x.store.checked(s.list, m, now);
	await put(x, "2012-03", OCT, 100, s);
	const a = { query: "resolvers", list: s.list };
	assert.match(await search(c, a), /missing: as112-ops \(238 of 241 months\)\.\n/);
	assert.match(await lists(c), /Fetched so far: 238 of its 241 months/);
	await x.store.checked(s.list, all[2], now);
	assert.doesNotMatch(await search(c, a), /missing/);
	const out = await lists(c);
	assert.match(out, /Held: 2 messages from .*, in 1 month\n/);
	assert.doesNotMatch(out, /so far/);
	assert.match(await read(c, { month: "2012-04", list: s.list }),
	    /^No messages are held for as112-ops in 2012-04\.\n$/);
});

test("lists: each server the crawler is leaving alone, and why", async () => {
	const x = new World();
	const c = { store: x.store, now };
	const p = { until: now + 3600_000, failures: 1, why: "HTTP 503" };
	await x.store.setPause("https://lists.isc.org", p);
	await x.store.setPause("https://lists.nlnetlabs.nl",
	    { ...p, until: now });
	const out = await lists(c);
	assert.match(out, /leaving https:\/\/lists\.isc\.org alone until 2026-12-10 13:00 UTC\. HTTP 503/);
	assert.equal(out.match(/leaving/g)?.length, 1);
});

test("the lists are told apart, and their archives are ones we can read",
    () => {
	const unique = (v: unknown[]) => assert.equal(new Set(v).size, v.length);
	unique(SOURCES.map((s) => s.number));
	unique(SOURCES.map((s) => s.list));
	unique(SOURCES.map((s) => s.base));
	unique(COLLECTIONS.map((c) => c.id));
	for (const c of COLLECTIONS)
		assert.ok(SOURCES.some((s) => s.collection === c.id), c.id);
	for (const s of SOURCES) {
		assert.ok(COLLECTIONS.some((c) => c.id === s.collection), s.list);
		assert.match(s.list, /^[a-z0-9-]{1,40}$/);
		assert.match(s.base, s.kind === "hyperkitty" ?
		    /^https:\/\/[a-z.-]+\/(archives|hyperkitty)\/list\/[a-z0-9-]+@[a-z.-]+\/$/ :
		    new RegExp("^https://[a-z.-]+/pipermail/" +
		    `${s.list === "getdns-users" ? "users" : s.list}/$`));
		assert.ok(monthsOf(s, now).length > 50);
		for (const m of [s.first, s.last ?? s.first])
			assert.equal(filedUnder(s, m), m);
		assert.ok(!s.quarterly || s.kind === undefined);
		assert.equal(monthsOf(s, now).at(-1), s.last ??
		    (s.quarterly ? "2026-10" : "2026-12"));
	}
});

test("a list filed by the quarter", async () => {
	const x = new World();
	const c = { store: x.store, now };
	const s = SOURCES.find((y) => y.quarterly) as typeof SOURCES[0];
	await put(x, "2026-10", OCT, 100, s);
	/* Any of its months gives the quarter. */
	for (const month of ["2026-10", "2026-11", "2026-12"])
		assert.match(await read(c, { month, list: s.list }),
		    /^dnsmasq-discuss in 2026q4: 2 messages.*2026q4\/thread\.html\n/s);
	assert.match(await read(c, { month: "2026-09", list: s.list }),
	    /^No messages are held for dnsmasq-discuss in 2026q3\./);
	await assert.rejects(read(c, { month: "2004-09", list: s.list }),
	    /runs from 2004-10 to 2026-10/);
	const link = `${s.base}2026q4/000100.html`;
	assert.ok((await read(c, { message: link })).includes(link));
	await assert.rejects(read(c, { message:
	    `${s.base}2026q3/000100.html` }), /is not held here/);
	assert.match(await lists(c), /Fetched so far: 1 of its 89 quarters/);
});

test("each query reads what it must, not the whole list", async () => {
	const x = new World();
	const real = x.sqlite.prepare.bind(x.sqlite);
	const plans: string[] = [];
	x.sqlite.prepare = (sql: string) => {
		plans.push(real(`EXPLAIN QUERY PLAN ${sql}`).all()
		    .map((r) => String(r.detail)).join("\n"));
		return real(sql);
	};
	const find = { match: "\"a\"", list: "l", since: 1, before: 3,
	    limit: 1, offset: 0 };
	await x.store.find({ ...find, sort: "newest" });
	await x.store.find({ ...find, sort: "relevance" });
	await x.store.thread("l", 1, 0);
	await x.store.month("l", "2026-10");
	await x.store.byPage("l", "1");
	await x.store.bySeq("l", "2026-10", 1);
	await x.store.spread("\"a\"", ["l"], { match: "\"a\"", lists: ["l"],
	    since: 1 });
	await x.store.answers([1]);
	assert.equal(plans.length, 11);
	for (const p of plans) {
		assert.doesNotMatch(p, /messages_sent/);
		assert.doesNotMatch(p, /SCAN (?:m|messages)\b/);
	}
});
