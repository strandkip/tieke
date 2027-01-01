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

import { extract, MODEL } from "../src/ask.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { type Env, handleRequest } from "../src/app.ts";
import { indexMonth } from "../src/crawl.ts";
import { bodyHtml, byline, condition, threads, untagged } from "../src/reading.ts";
import { COLLECTIONS, SOURCES, sourceOf } from "../src/sources.ts";
import type { MonthRow, Reply } from "../src/store.ts";
import { at, exportOf, indexOf, mail, type Mail, textOf, World } from "./world.ts";

const now = at("2026-12-10 12:00");
const HOST = "lists.example";
const NSD = sourceOf("nsd-users")!;
const HOSTILE = "\"><script>alert(1)</script><b onload='x'>";

async function put(w: World, list: string, month: string, ms: Mail[],
    index: Mail[] = ms): Promise<void> {
	const s = sourceOf(list)!;
	await w.store.putText(list, month, new Uint8Array(gzipSync(textOf(ms))),
	    { checked: now, modified: null, etag: null });
	await w.store.putIndex(list, month,
	    new TextEncoder().encode(indexOf(index, 100)));
	await indexMonth(w.store, s, month);
}

const MARCH = [
	mail("Ana Anders", "2017-03-05 09:00:00", "[nsd-users] zone transfers",
	    "a@example.org", "It stops. See https://www.example.com/log?a=1&b=2."),
	mail("Bo Bright", "2017-03-05 10:00:00", "Re: [nsd-users] zone transfers",
	    "b@example.org", "> It stops.\nWhich <version>?", "a@example.org"),
	mail(HOSTILE, "2017-03-06 10:00:00", HOSTILE, "c@example.org", HOSTILE),
];

const w = new World();
await put(w, "nsd-users", "2017-03", MARCH);
await put(w, "nsd-users", "2017-05", [mail("Cy Clone", "2017-05-01 10:00:00",
    "zonefile", "d@example.org", "transfers")], []);
/* RIPE's list is held, but is not to be read here. */
async function export_(w: World, list: string, month: string, ms: Mail[]):
    Promise<void> {
	await w.store.putText(list, month, new Uint8Array(gzipSync(exportOf(ms))),
	    { checked: now, modified: null, etag: null });
	await indexMonth(w.store, sourceOf(list)!, month);
}
await export_(w, "dns-wg", "2017-03", [mail("Di Dove", "2017-03-01 10:00:00",
    "transfers", "e@example.org", "Not for reading here.")]);

const env = (more: Partial<Env> = {}): Env => ({ DB: w.db,
    ARCHIVE: w.bucket, READING_HOST: HOST, READING_OPEN: "yes", ...more });
const go = (path: string, e = env(), init?: RequestInit) =>
    handleRequest(new Request(`https://${HOST}${path}`, init), e, now);
const text = async (path: string) => (await go(path)).text();

test("what robots may read", async () => {
	const robots = async (o: string) =>
	    (await go("/robots.txt", env({ READING_OPEN: o }))).text();
	assert.equal(await robots("yes"), "User-agent: *\nDisallow: /search\n");
	/* Or they would never see that a page says noindex. */
	assert.equal(await robots("unlisted"), "User-agent: *\nDisallow:\n");
	const r = await go("/");
	assert.equal(r.headers.get("x-robots-tag"), null);
	assert.doesNotMatch(await r.text(), /noindex/);
});

test("shut until it is opened", async () => {
	for (const shut of [undefined, "no", "true"]) {
		const e = env({ READING_OPEN: shut });
		for (const path of ["/", "/about", "/contribute", "/status",
		    "/search?q=zone",
		    "/pipermail/nsd-users/2017-March/000100.html"]) {
			const r = await go(path, e);
			assert.equal(r.status, 403);
			assert.equal(await r.text(), "not open yet\n");
		}
	}
	/* Unlisted, it can be read, and every page tells robots to keep out. */
	for (const path of ["/", "/pipermail/nsd-users/2017-March/000100.html"]) {
		const r = await go(path, env({ READING_OPEN: "unlisted" }));
		assert.equal(r.status, 200);
		assert.match(r.headers.get("x-robots-tag")!, /noindex/);
		assert.equal(r.headers.get("cache-control"), "private, no-store");
		assert.match(await r.text(), /<meta name="robots" content="noindex/);
	}
	const r = await go("/");
	assert.equal(r.headers.get("x-robots-tag"), null);
	assert.doesNotMatch(await r.text(), /noindex/);
	/* Its pages are at its own name alone, and tīeke's at tīeke's. */
	const other = (path: string, e = env()) => handleRequest(
	    new Request(`https://tieke.example${path}`), e, now);
	assert.equal((await other("/pipermail/nsd-users/")).status, 404);
	assert.equal((await go("/mcp")).status, 404);
	assert.equal((await go("/pipermail/nsd-users/",
	    env({ READING_HOST: undefined }))).status, 404);
});

test("only the lists that may be read here", async () => {
	const front = await text("/");
	for (const s of SOURCES) {
		const status = (await go(`/pipermail/${s.list}/`)).status;
		assert.equal(status, s.reading ? 200 : 404, s.list);
		assert.equal(s.reading === true, s.list !== "dns-wg");
	}
	assert.doesNotMatch(front, /dns-wg/);
	assert.doesNotMatch(await text("/collection/operations/"), /dns-wg/);
	assert.equal((await go("/pipermail/dns-wg/2017-March/n1.html")).status,
	    404);
	/* Nor does a search find what is in the others, asked for or not. */
	for (const list of ["", "&list=dns-wg", "&list=nsd-users"]) {
		const found = await text(`/search?q=transfers${list}`);
		assert.match(found, /3 messages/);
		assert.doesNotMatch(found, /Di Dove|Not for reading/);
	}
	const found = await text(
	    "/search?q=transfers&within=operations&list=dns-wg");
	assert.match(found, /Nothing found in these/);
	assert.doesNotMatch(found, /dns-wg/);
});

test("collections", async () => {
	const x = new World();
	const e = env({ DB: x.db, ARCHIVE: x.bucket });
	const get = async (path: string) => (await go(path, e)).text();
	const one = (n: string) => [mail("Ana Anders", "2017-03-05 09:00:00",
	    `keys ${n}`, `${n}@example.org`, "zone")];
	await put(x, "nsd-users", "2017-03", [...one("a"), ...one("b")]);
	await put(x, "ldns-users", "2018-03", one("c"));
	await put(x, "bind-users", "2017-03", one("d"));
	await export_(x, "knot-dns-users", "2017-03", one("f"));
	/* A card each, that adds up its lists, and names the busiest. */
	const front = await get("/");
	const cards = front.split("<li>").slice(1);
	assert.equal(cards.length, COLLECTIONS.length);
	const card = cards.find((c) => c.includes('href="/collection/nlnet-labs/"'))!;
	assert.match(card, /nsd-users, ldns-users, unbound-users and 2 others</);
	assert.match(card, /2003 to 2026, 3 messages</);
	assert.match(front, /href="\/search">More ways/);
	assert.match(front, /href="https:\/\/tieke\.mcp\.strandkip\.nl\/">Search interface for agents/);
	assert.doesNotMatch(front, /\/pipermail\//);
	/* Its page has its lists, and searches them alone. */
	const page = await get("/collection/nlnet-labs/");
	assert.equal(page.match(/href="\/pipermail\//g)?.length, 5);
	assert.match(page, /name="within" value="nlnet-labs"/);
	assert.match(page, /href="\/search\?within=nlnet-labs">More ways/);
	assert.match(await get("/pipermail/nsd-users/"),
	    /<a href="\/collection\/nlnet-labs\/">NLnet Labs</);
	const search = async (q: string) => {
		const p = await get(`/search?q=zone${q}`);
		return [Number(/>([0-9]+) messages?[,<]/.exec(p)?.[1] ?? 0), p] as
		    const;
	};
	assert.equal((await search(""))[0], 5);
	assert.equal((await search("&collection=isc"))[0], 1);
	assert.equal((await search("&collection=isc&collection=cz-nic"))[0], 2);
	assert.equal((await search("&collection=none"))[0], 5);
	assert.equal((await search("&within=none"))[0], 5);
	const [n, labs] = await search("&within=nlnet-labs");
	assert.equal(n, 3);
	/* Its lists can be chosen, and the other collections cannot. */
	assert.equal(labs.match(/type="checkbox" name="list"/g)?.length, 5);
	assert.doesNotMatch(labs, /name="collection"/);
	assert.match(labs, /q=zone&amp;within=nlnet-labs&amp;since=2017/);
	assert.match(labs, /Search just the <a href="\/collection\/nlnet-labs\/">NLnet Labs<\/a> collection \(or <a href="\/search\?q=zone">search all collections<\/a>, instead\)/);
	assert.equal((await search("&within=nlnet-labs&list=ldns-users"))[0], 1);
	/* With one list, there is nothing to choose. */
	assert.doesNotMatch((await search("&within=protocol-development"))[1],
	    /checkbox/);
	/* A tick is where it looks: all, those chosen, or nowhere. */
	const ticks = (p: string) => [
	    ...p.matchAll(/type="checkbox"[^>]* value="([a-z0-9-]+)" checked/g)]
	    .map((m) => m[1]);
	assert.equal(ticks((await search(""))[1]).length, COLLECTIONS.length);
	assert.equal(ticks(await get("/search")).length, COLLECTIONS.length);
	assert.equal(ticks(labs).length, 5);
	assert.deepEqual(ticks((await search("&chosen=1&collection=isc"))[1]),
	    ["isc"]);
	assert.deepEqual(ticks((await search("&within=nlnet-labs&chosen=1" +
	    "&list=ldns-users"))[1]), ["ldns-users"]);
	assert.match(labs, /type="hidden" name="chosen" value="1"/);
	for (const q of ["q=zone&chosen=1", "q=zone&chosen=1&collection=none",
	    "q=zone&within=nlnet-labs&chosen=1", "q=&by=anders&chosen=1",
	    "q=&chosen=1"]) {
		const r = await go(`/search?${q}`, e);
		assert.equal(r.status, 400);
		const p = await r.text();
		assert.match(p, /Nothing is ticked/);
		assert.deepEqual(ticks(p), []);
		assert.match(p, /type="checkbox"/);
		assert.doesNotMatch(p, /class="found"/);
	}
	/* One from elsewhere is not in it. */
	assert.equal((await search("&within=nlnet-labs&list=bind-users"))[0], 3);
	/* Lists from two collections, as an older address may have. */
	const [both, older] = await search("&list=bind-users&list=ldns-users");
	assert.equal(both, 2);
	assert.match(older, /value="bind-users" checked/);
	assert.match(older, /value="ldns-users" checked/);
	/* Paging, and a year, keep to the collections chosen. */
	assert.match((await search("&collection=isc"))[1],
	    /q=zone&amp;collection=isc&amp;since=2017/);
	assert.equal((await search("&collection=nlnet-labs&since=2017"))[0], 3);
	assert.equal((await search("&collection=nlnet-labs&since=2018"))[0], 0);
	/* One begun from a collection stays in it, whatever else is asked. */
	assert.equal((await search("&within=nlnet-labs&collection=isc"))[0], 3);
	/* One that is not there is as if it were not said. */
	assert.doesNotMatch((await search("&within=none"))[1], /name="within"/);
	for (const path of ["/collection/", "/collection/none/",
	    "/collection/isc/x"])
		assert.equal((await go(path, e)).status, 404, path);
	assert.equal((await go("/collection/isc", e)).headers.get("location"),
	    "/collection/isc/");
});

test("a page for those who run lists", async () => {
	const page = await text("/contribute");
	assert.match(page, /<h1>Contribute a list</);
	/* What is not built is not promised. */
	assert.match(page, /have\s+not\s+built\s+this\s+yet/);
	assert.match(page, /href="https:\/\/tieke\.mcp\.strandkip\.nl\/crawler"/);
	for (const path of ["/", "/search", "/collection/isc/",
	    "/pipermail/nsd-users/", "/pipermail/namedroppers/"])
		for (const to of ["about", "contribute", "status"])
			assert.ok((await text(path)).includes(`href="/${to}"`),
			    `${path} to ${to}`);
});

test("the page about it all", async () => {
	const page = await text("/about");
	assert.match(page, /<h1>About Antiquery</);
	/* It names the model that is asked. */
	assert.ok(page.includes(MODEL.split("/").at(-1)!), MODEL);
	assert.match(page, /href="https:\/\/tieke\.mcp\.strandkip\.nl\/crawler"/);
});

test("the status of each list", async () => {
	const page = await text("/status");
	const row = (list: string) => page.split("<tr>").find((r) =>
	    r.includes(`href="/pipermail/${list}/"`))!;
	for (const s of SOURCES)
		assert.equal(row(s.list) !== undefined, s.reading === true, s.list);
	assert.doesNotMatch(page, /dns-wg/);
	assert.match(page, /We hold 4 messages from 22 lists/);
	assert.match(page, /21 lists of 22 are not up to date/);
	const nsd = row("nsd-users");
	assert.match(nsd, /href="https:\/\/lists\.nlnetlabs\.nl\/pipermail\/nsd-users\/">lists\.nlnetlabs\.nl</);
	assert.match(nsd, /Filling in, 2 of 274 months/);
	assert.match(nsd, /arrived">10 Dec 2026</);
	assert.match(nsd, /First message">5 Mar 2017</);
	assert.match(nsd, /Last message">1 May 2017</);
	assert.match(nsd, /Messages" class="n">4</);
	assert.match(row("dnsmasq-discuss"), /Filling in, 0 of 89 quarters/);
	assert.match(row("namedroppers"), /from Randy Bush.*Given to us/);
});

test("when a list is up to date", () => {
	const open = sourceOf("dns-operations")!;
	const all = 251;
	const h = (settled: number, hours: number) => ({ list: "", messages: 1,
	    first: 1, last: 1, arrived: 1, months: 1, problems: 0, settled,
	    checked: now - hours * 3600_000 });
	const says = (s: typeof open, x: ReturnType<typeof h> | undefined,
	    paused = false) => {
		const c = condition(s, x, paused, now);
		return `${c.ok} ${c.says}`;
	};
	assert.equal(says(open, h(all - 2, 30)), "true Up to date");
	assert.equal(says(open, h(all - 3, 1)),
	    "false Filling in, 248 of 251 months");
	assert.equal(says(open, undefined), "false Filling in, 0 of 251 months");
	assert.equal(says(open, h(all, 40)), "false Late");
	assert.equal(says(open, h(all, 1), true), "false Waiting for its server");
	/* One that has closed is not asked for news, so is never late. */
	assert.equal(says(NSD, h(274, 9999), true), "true Closed, and complete");
});

test("when something new last arrived", async () => {
	const x = new World();
	const s = NSD;
	const DAY = 86400_000;
	const arrived = async () => (await x.store.held())[0].arrived;
	const file = async (ms: Mail[], when: number) => {
		await x.store.putText(s.list, "2017-03",
		    new Uint8Array(gzipSync(textOf(ms))),
		    { checked: when, modified: null, etag: null }, false);
		await indexMonth(x.store, s, "2017-03");
	};
	await file(MARCH.slice(0, 1), now);
	assert.equal(await arrived(), now);
	/* The same again is not news, nor is being asked. */
	await file(MARCH.slice(0, 1), now + DAY);
	assert.equal(await arrived(), now);
	await file(MARCH, now + 2 * DAY);
	assert.equal(await arrived(), now + 2 * DAY);
	/* Nor is a message taken out. */
	await file(MARCH.slice(1), now + 3 * DAY);
	assert.equal(await arrived(), now + 2 * DAY);
	/* A server is paused until its time, and no longer. */
	await x.store.setPause("https://a.example", { until: now + 1,
	    failures: 1, why: "" });
	assert.deepEqual([...await x.store.paused(now)], ["https://a.example"]);
	assert.equal((await x.store.paused(now + 1)).size, 0);
	/* The page knows whose server that is, and says so of its lists. */
	const y = new World();
	for (let i = 0; i < 260; i++)
		await y.store.unusable("dns-operations", `x${i}`, "", now);
	const status = async () => (await (await go("/status",
	    env({ DB: y.db, ARCHIVE: y.bucket }))).text()).split("<tr>")
	    .find((r) => r.includes('href="/pipermail/dns-operations/"'))!;
	assert.match(await status(), /Up to date<small>checked 10 Dec 2026, 12:00</);
	/* One that has closed has nothing more to be asked for. */
	for (let i = 0; i < 280; i++)
		await y.store.unusable("nsd-users", `x${i}`, "", now);
	const all = await (await go("/status",
	    env({ DB: y.db, ARCHIVE: y.bucket }))).text();
	const nsd = all.split("<tr>").find((r) =>
	    r.includes('href="/pipermail/nsd-users/"'))!;
	assert.match(nsd, /Status">Closed, and complete<\/td>/);
	await y.store.setPause("https://lists.dns-oarc.net",
	    { until: now + 1, failures: 1, why: "" });
	assert.match(await status(), /class="bad">Waiting for its server/);
});

test("who is named on a card", () => {
	const held = (n: number) => SOURCES.slice(0, n).map((s, i) =>
	    ({ s, rows: [{ month: "2017-03", messages: i }] as MonthRow[] }));
	assert.equal(byline(held(1)), "dns-operations");
	assert.equal(byline(held(2)), "as112-ops and dns-operations");
	assert.equal(byline(held(4)),
	    "unbound-users, bind-users, as112-ops and dns-operations");
	assert.equal(byline(held(5)),
	    "nsd-users, unbound-users, bind-users and 2 others");
});

test("a message from Mailman 3, and one from a quarter", async () => {
	const x = new World();
	const e = env({ DB: x.db, ARCHIVE: x.bucket });
	await export_(x, "knot-dns-users", "2017-03", [mail("Ana Anders",
	    "2017-03-05 09:00:00", "keys", "12345", "zone")]);
	const month = await (await go(
	    "/pipermail/knot-dns-users/2017-March/thread.html", e)).text();
	const path = "/pipermail/knot-dns-users/2017-March/" +
	    "RSZCG7IGPHFIRW3EMTVMMDNJMNCVCOLE.html";
	assert.ok(month.includes(`href="${path}"`));
	const m = await go(path, e);
	assert.equal(m.status, 200);
	const page = await m.text();
	assert.ok(page.includes("href=\"https://lists.nic.cz/hyperkitty/list/" +
	    "knot-dns-users@lists.nic.cz/message/" +
	    "RSZCG7IGPHFIRW3EMTVMMDNJMNCVCOLE/\">original</a>"));
	/* Its own archive's pages do not show an address. */
	assert.doesNotMatch(page, /someone at example/);
	await put(x, "dnsmasq-discuss", "2017-01", [mail("Ana Anders",
	    "2017-03-05 09:00:00", "leases", "a@example.org", "zone")]);
	assert.match(await (await go("/pipermail/dnsmasq-discuss/", e)).text(),
	    /January to March 2017: 1 message"/);
	const q = await go("/pipermail/dnsmasq-discuss/2017q1/000100.html", e);
	assert.equal(q.status, 200);
	assert.match(await q.text(),
	    /dnsmasq-discuss\/2017q1\/000100\.html">original/);
});

test("a list, a month and a message", async () => {
	const list = await text("/pipermail/nsd-users/");
	assert.match(list, /4 messages/);
	assert.match(list, /aria-label="March 2017: 3 messages" href="\/pipermail\/nsd-users\/2017-March\/thread\.html">3</);
	assert.match(list, /Still being copied: 272 older months/);
	const month = await text("/pipermail/nsd-users/2017-March/thread.html");
	/* The answer is under what it answers, without its subject again. */
	assert.match(month, /000100\.html">zone transfers<\/a> <span class="who">Ana Anders, 5 Mar<\/span><ul><li class="reply"[^>]*><a href="[^"]*000101\.html">Bo Bright, 5 Mar<\/a>/);
	assert.match(month, /2017-May\/thread\.html">May 2017 →/);
	for (const v of ["date", "subject", "author"])
		assert.equal((await text(`/pipermail/nsd-users/2017-March/${v}.html`))
		    .match(/<li><a href/g)?.length, 3);
	const m = await text("/pipermail/nsd-users/2017-March/000101.html");
	assert.match(m, /<h1>Re: zone transfers<\/h1>/);
	assert.match(m, /<span class="q">&gt; It stops\.<\/span>\nWhich &lt;version&gt;\?/);
	assert.match(m, /5 March 2017, 10:00 UTC/);
	assert.match(m, /aria-current="page">Bo Bright, 5 Mar</);
	assert.match(m, /000100\.html">← Earlier/);
	assert.match(m, /000102\.html">Later/);
	/* One whose page is not known can be read all the same. */
	const may = await text("/pipermail/nsd-users/2017-May/thread.html");
	assert.match(may, /2017-May\/n1\.html/);
	assert.equal((await go("/pipermail/nsd-users/2017-May/n1.html")).status,
	    200);
});

test("nothing in a message becomes markup", async () => {
	for (const path of ["2017-March/thread.html", "2017-March/author.html",
	    "2017-March/000102.html", "2017-March/000101.html"]) {
		const page = await text(`/pipermail/nsd-users/${path}`);
		assert.doesNotMatch(page, /<script|<b onload|undefined|\[object/);
	}
	for (const q of ["alert", HOSTILE, `${HOSTILE} zone`]) {
		const page = await text(`/search?q=${encodeURIComponent(q)}`);
		assert.doesNotMatch(page, /<script|<b onload|undefined/);
	}
	const csp = (await go("/")).headers.get("content-security-policy")!;
	assert.match(csp, /default-src 'none'/);
	assert.match(csp, /form-action 'self'/);
	assert.doesNotMatch(csp, /script-src/);
	assert.equal(bodyHtml("a javascript:alert(1) http://[ b"),
	    "<pre>a javascript:alert(1) http://[ b</pre>");
	assert.equal(bodyHtml("(https://a.example/x?b=1&c=\"y)."),
	    "<pre>(<a href=\"https://a.example/x?b=1&amp;c=\" rel=\"nofollow " +
	    "noopener noreferrer\">https://a.example/x?b=1&amp;c=</a>&quot;y)." +
	    "</pre>");
});

test("addresses that lead elsewhere, or nowhere", async () => {
	for (const [from, to] of [["/pipermail/", "/"],
	    ["/pipermail/nsd-users", "/pipermail/nsd-users/"],
	    ["/pipermail/nsd-users/2017-March/",
	    "/pipermail/nsd-users/2017-March/thread.html"]]) {
		const r = await go(from);
		assert.equal(r.status, 301);
		assert.equal(r.headers.get("location"), to);
	}
	for (const path of ["/x", "/pipermail/none/", "/pipermail/nsd-users/x",
	    "/pipermail/nsd-users/2017-Marsh/thread.html",
	    "/pipermail/nsd-users/2003-June/thread.html",
	    "/pipermail/nsd-users/2017-March/000999.html",
	    /* In March, not May. */
	    "/pipermail/nsd-users/2017-May/000100.html",
	    "/pipermail/nsd-users/2017-March.txt.gz"])
		assert.equal((await go(path)).status, 404, path);
	const a = await go("/pipermail/nsd-users/attachments/2017/x.html");
	assert.equal(a.status, 404);
	assert.ok((await a.text()).includes(
	    `href="${NSD.base}attachments/2017/x.html"`));
	assert.equal((await go("/", env(), { method: "POST" })).status, 405);
	assert.equal(await (await go("/", env(), { method: "HEAD" })).text(), "");
	assert.equal((await go("/search?q=-")).status, 400);
	const no = { limit: async () => ({ success: false }) };
	assert.equal((await go("/", env({ LIMITER: no }))).status, 429);
	assert.equal((await go("/search?q=a", env({ SEARCH_LIMITER: no })))
	    .status, 429);
});

test("a search, narrowed", async () => {
	const x = new World();
	const e = env({ DB: x.db, ARCHIVE: x.bucket });
	const find = async (q: string) =>
	    (await go(`/search?${q}`, e)).text();
	const count = (page: string) =>
	    Number(/>([0-9]+) messages?[,<]/.exec(page)?.[1] ?? 0);
	await put(x, "nsd-users", "2017-03", MARCH.slice(0, 2));
	await put(x, "nsd-users", "2018-01", [
	    mail("Ana Anders", "2018-01-01 00:00:00", "keys", "k@example.org",
	    "zone transfers and keys")]);
	await put(x, "ldns-users", "2017-12", [
	    mail("Cy Clone", "2017-12-31 23:59:59", "drill", "l@example.org",
	    "zone transfers with drill")]);
	await export_(x, "dns-wg", "2017-03", [mail("Di Dove",
	    "2017-03-01 10:00:00", "transfers", "m@example.org", "Not here.")]);
	const all = await find("q=transfers");
	assert.equal(count(all), 4);
	/* How many there are in each list and year, whatever is chosen. */
	assert.match(all, /value="nlnet-labs"[^>]*> NLnet Labs <span class="who">4</);
	assert.match(all, /value="isc"[^>]*> ISC <span class="who">0</);
	for (const page of [await find("q=transfers&within=nlnet-labs"),
	    await find("q=transfers&list=nsd-users")]) {
		assert.match(page, /value="nsd-users"[^>]*> nsd-users <span class="who">3</);
		assert.match(page, /value="ldns-users"[^>]*> ldns-users <span class="who">1</);
	}
	assert.match(all, /aria-label="2017: 3 messages"/);
	assert.match(all, /aria-label="2018: 1 message"/);
	assert.match(await find("q=transfers&list=nsd-users"),
	    /aria-label="2017: 2 messages"/);
	assert.match(all, /Most from <a href="[^"]*by=Ana\+Anders">Ana Anders<\/a> 2/);
	assert.doesNotMatch(all, /Di Dove|dns-wg/);
	assert.match(all, /nsd-users, 1 answer</);
	/* A year begins and ends on the second. */
	assert.equal(count(await find("q=transfers&since=2017&until=2017")), 3);
	assert.equal(count(await find("q=transfers&since=2018")), 1);
	assert.equal(count(await find("q=transfers&until=2016")), 0);
	/* Given backwards, they are turned round. */
	assert.equal(count(await find("q=transfers&since=2018&until=2017")), 4);
	assert.equal(count(await find(
	    "q=transfers&list=ldns-users&list=nsd-users&until=2017")), 3);
	assert.equal(count(await find("q=transfers&list=dns-wg")), 4);
	assert.equal(count(await find("q=&by=anders")), 2);
	assert.equal(count(await find("q=transfers&by=clone")), 1);
	assert.equal(count(await find("q=transfers&in=subject")), 2);
	/* Some of the words will do, but only if none has them all. */
	const some = await find("q=why+do+transfers+stop+at+drill");
	assert.match(some, /These have some of them/);
	assert.equal(count(some), 4);
	const both = await find("q=transfers+drill");
	assert.equal(count(both), 1);
	assert.doesNotMatch(both, /some of them/);
	assert.match(await find("q=transfers+drill&list=nsd-users"),
	    /Nothing found in these[^]*q=transfers\+drill"/);
	/* Nor does it let on that a list not read here has it. */
	for (const q of ["nowhere", "here"])
		assert.match(await find(`q=${q}`), /Nothing found\.</);
});

test("a search with more than one page", async () => {
	const x = new World();
	const e = env({ DB: x.db, ARCHIVE: x.bucket });
	await put(x, "nsd-users", "2017-03", Array.from({ length: 25 }, (_, i) =>
	    mail(HOSTILE, `2017-03-05 09:00:${String(i + 10)}`, `s${i}`,
	    `p${i}@example.org`, "zone")));
	const first = await (await go("/search?q=zone&sort=oldest", e)).text();
	assert.match(first, /25 messages, 1 to 20/);
	for (const q of ["collection=nlnet-labs", "within=nlnet-labs"]) {
		const p = await (await go(`/search?q=zone&${q}`, e)).text();
		const to = /<a href="([^"]*)">More/.exec(p)![1].replace(/&amp;/g, "&");
		assert.ok(to.includes(q));
		assert.match(await (await go(to, e)).text(), /25 messages, 21 to 25/);
	}
	const more = /<a href="([^"]*)">More/.exec(first)![1]
	    .replace(/&amp;/g, "&");
	const second = await (await go(more, e)).text();
	assert.match(second, /25 messages, 21 to 25/);
	assert.match(second, />s24</);
	assert.doesNotMatch(second, /More →|<script|<b onload/);
	assert.match(second, /← Back/);
	await put(x, "ldns-users", "2017-03", [mail("Bo Bright",
	    "2017-03-06 09:00:00", "t", "t@example.org", "zone")]);
	const people = await (await go("/search?q=zone", e)).text();
	assert.match(people, /Most from /);
	assert.doesNotMatch(people, /<script|<b onload/);
	const by = await (await go(`/search?q=zone&by=${
	    encodeURIComponent(HOSTILE)}`, e)).text();
	assert.doesNotMatch(by, /<script|<b onload/);
});

const form = (q: string, headers = {}) => ({ method: "POST", body: q,
    headers: { "content-type": "application/x-www-form-urlencoded",
    origin: `https://${HOST}`, ...headers } });

test("a question, answered from the messages", async () => {
	const x = new World();
	await put(x, "nsd-users", "2017-03", MARCH);
	await export_(x, "dns-wg", "2017-03", [mail("Di Dove",
	    "2017-03-01 10:00:00", "transfers", "m@example.org", "Not here.")]);
	const heard: string[] = [];
	let answers: string[] = [];
	const AI = { run: async (_: string, input: any) => {
		heard.push(input.messages[1].content);
		if (answers.length === 0)
			throw new Error("secret question");
		/* Workers AI's models answer in one shape or the other. */
		const t = answers.shift();
		return heard.length % 2 === 1 ? { response: t } :
		    { choices: [{ message: { content: t } }] };
	} };
	const e = env({ DB: x.db, ARCHIVE: x.bucket, AI, ASKS_PER_DAY: "5" });
	const put_ = async (q: string, more = {}) => {
		heard.length = 0;
		const r = await go("/ask", { ...e, ...more }, form(q));
		return { status: r.status, page: await r.text(), r };
	};
	answers = ["1. zone transfers\n- nonsense here\n\"",
	    "It stops [1], for a reason I made up [2].\n\nEverybody knows it.",
	    "It stops [1], they say [2][99].\n\n" +
	    `${HOSTILE} [x](http://x.example) [2]` + "\n\nI say so."];
	const one = await put_("q=why+do+transfers+stop");
	assert.equal(one.status, 200);
	assert.match(one.page, /It stops <a class="cite" href="\/pipermail\/nsd-users\/2017-March\/000101\.html">\[1\]<\/a>/);
	assert.doesNotMatch(one.page, /\[99\]|<script|<b onload|href="http:\/\/x|Di Dove/);
	assert.match(one.page, /<h2>Source Material<\/h2>/);
	assert.match(one.page, /Answer derived using AI from[^]*Always review the source/);
	assert.equal(one.r.headers.get("cache-control"), "private, no-store");
	assert.match(heard[1], /\[1\] nsd-users, 2017-03-05, from Bo Bright/);
	/* It is checked against what it cites, and shown only as corrected. */
	assert.equal(heard.length, 3);
	assert.match(heard[2], /\[2\] nsd-users[^]*The answer:\nIt stops \[1\]/);
	assert.doesNotMatch(heard[2], /Everybody knows/);
	assert.doesNotMatch(one.page, /made up|I say so/);
	/* What a message quotes is not taken for its author's words. */
	assert.doesNotMatch(heard[1], /> It stops|Not here/);
	/* One that cites nothing it was given is not shown. */
	for (const t of ["Because I say so.", "It is so [44].", "NOT FOUND [1]"]) {
		answers = ["transfers", t];
		const r = await put_("q=transfers");
		assert.match(r.page, /do not seem to/);
		assert.ok(!r.page.includes(t.slice(0, 8)), t);
	}
	answers = ["transfers", "It is so [1].", "NOT FOUND"];
	assert.doesNotMatch((await put_("q=transfers", { ASKS_PER_DAY: "9" }))
	    .page, /It is so/);
	/* Nor is what went wrong, which could quote the question. */
	const bad = await put_("q=transfers", { ASKS_PER_DAY: "9" });
	assert.equal(bad.status, 503);
	assert.doesNotMatch(bad.page, /secret/);
	/* That was six, and five are allowed; the next waits for tomorrow, and asks nobody. */
	const late = await put_("q=transfers");
	assert.equal(late.status, 429);
	assert.equal(heard.length, 0);
	assert.equal(await x.store.takeAsk("2026-12-11", 1), true);
	assert.equal(await x.store.takeAsk("2026-12-11", 1), false);
	/* Within the collection asked from, which the page keeps to. */
	answers = ["transfers"];
	const isc = await put_("q=transfers&within=isc", { ASKS_PER_DAY: "99" });
	assert.match(isc.page, /do not seem to/);
	assert.match(isc.page, /name="within" value="isc"/);
	assert.match(isc.page, /Search just the <a href="\/collection\/isc\/">ISC<\/a> collection \(or <a href="\/search\?q=transfers">search all collections</);
	/* With nothing ticked nobody is asked, and it is not counted. */
	const none = await put_("q=transfers&chosen=1", { ASKS_PER_DAY: "1" });
	assert.equal(none.status, 400);
	assert.match(none.page, /Nothing is ticked/);
	assert.equal(heard.length, 0);
	/* The button that gave a page is filled in on it, whatever it says. */
	const ASKED = /<button>Find<[^]*<button class="pressed"[^>]*>Ask</;
	const FOUND = /<button class="pressed">Find<[^]*<button formaction[^>]*>Ask</;
	const NEITHER = /<button>Find<[^]*<button formaction[^>]*>Ask</;
	const empty = await put_("q=");
	assert.equal(empty.status, 400);
	for (const r of [one, bad, late, isc, none, empty])
		assert.match(r.page, ASKED, String(r.status));
	for (const q of ["q=transfers", "q=zzzz", "q=transfers&chosen=1", "q=%3F",
	    "q=", "q=&chosen=1&collection=isc"])
		assert.match(await (await go(`/search?${q}`, e)).text(), FOUND, q);
	for (const path of ["/", "/collection/isc/", "/search",
	    "/search?within=isc"])
		assert.match(await (await go(path, e)).text(), NEITHER, path);
	/* Within the years asked for. */
	answers = ["transfers"];
	assert.match((await put_("q=transfers&since=2018",
	    { ASKS_PER_DAY: "99" })).page, /do not seem to/);
	assert.equal(heard.length, 1);
});

test("the part of a long message that a question is about", () => {
	const notes = ["Hi,", "Version 2 is out.",
	    ...Array.from({ length: 200 }, (_, i) => `- Fix an error in ${i}.`)];
	notes[150] = "- Fix #1130: Loads of logs: \"validation";
	notes[151] = "  failure\" for unsigned zones.";
	const got = extract(notes.join("\n"), "error logs validation", 600);
	assert.ok(got.length <= 600);
	assert.match(got, /^Hi,\nVersion 2 is out\./);
	assert.match(got, /\n\.\.\.\n[^]*#1130[^\n]*\n  failure" for/);
	assert.equal(extract("Short.", "x", 600), "Short.");
	/* In the middle of a line that is a whole paragraph, too. */
	const long = `${"some words ".repeat(300)}the cure is here, ` +
	    "more words ".repeat(300);
	const part = extract(`${long}\n${"x".repeat(9000)}`, "cure", 600);
	assert.match(part, /the cure is here/);
	assert.ok(part.length <= 600);
});

test("a question that is not to be asked", async () => {
	const AI = { run: async () => assert.fail("asked") };
	const e = env({ AI, ASKS_PER_DAY: "5" });
	const status = async (q: string, more = {}, headers = {}) =>
	    (await go("/ask", { ...e, ...more }, form(q, headers))).status;
	assert.equal(await status("q=a", {}, { origin: "https://x.example" }), 403);
	assert.equal(await status("q=a", {}, { origin: "null" }), 403);
	assert.equal(await status("q=%3F"), 400);
	assert.equal(await status(`q=${"a".repeat(9000)}`), 413);
	assert.equal(await status("q=a", { READING_OPEN: "no" }), 403);
	assert.equal(await status("q=a", { ASK_LIMITER:
	    { limit: async () => ({ success: false }) } }), 429);
	assert.equal(await status("q=a", { ASKS_PER_DAY: "0" }), 405);
	assert.equal(await status("q=a", { AI: undefined }), 405);
	assert.equal((await go("/ask", e)).headers.get("location"), "/search");
	/* The button is there only if it does something. */
	assert.match(await (await go("/", e)).text(), /formaction="\/ask"/);
	assert.doesNotMatch(await text("/"), /formaction/);
	assert.doesNotMatch(await text("/search?q=zone"), /formaction/);
});

const reply = (id: number, msgid: string | null, parent: string | null) =>
    ({ id, msgid, parent }) as Reply;
const shape = (ms: Reply[]) => threads(ms).map((x) => [x.m.id, x.depth]);

test("threads, forged ones too", () => {
	assert.deepEqual(shape([reply(1, "a", null), reply(2, "b", null),
	    reply(3, "c", "a"), reply(4, "d", "c"), reply(5, "e", "a"),
	    reply(6, null, "elsewhere")]),
	    [[1, 0], [3, 1], [4, 2], [5, 1], [2, 0], [6, 0]]);
	/* Itself, a loop, and two with one Message-ID: each comes once. */
	assert.deepEqual(shape([reply(1, "a", "a"), reply(2, "b", "c"),
	    reply(3, "c", "b"), reply(4, "a", null)]),
	    [[1, 0], [4, 0], [2, 0], [3, 1]]);
	const long = Array.from({ length: 20000 }, (_, i) =>
	    reply(i, `m${i}`, i === 0 ? null : `m${i - 1}`));
	assert.equal(threads(long).at(-1)?.depth, 19999);
});

test("the list's own tag is left out of subjects", () => {
	const u = (subject: string) => untagged({ list: "nsd-users", subject });
	assert.equal(u("[nsd-users] a"), "a");
	assert.equal(u("Re: [NSD-users] a"), "Re: a");
	assert.equal(u("[other] a"), "[other] a");
	assert.equal(u("a [nsd-users] b"), "a [nsd-users] b");
	assert.equal(u("[nsd-users] "), "(no subject)");
	assert.equal(u(""), "(no subject)");
});
