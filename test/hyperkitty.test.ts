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

/* Mailman 3's archives: the file, the links, and the crawler's part. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { monthUrl, pageUrl, readLink, textUrl } from "../src/archive.ts";
import { indexMonth, step } from "../src/crawl.ts";
import { hashOf, parseExport } from "../src/hyperkitty.ts";
import { sourceOf } from "../src/sources.ts";
import { read, search } from "../src/tools.ts";
import { at, crawl, exportOf, mail, NOV, OCT, part, Server, World } from
    "./world.ts";

const RIPE = sourceOf("dns-wg")!;
const MIN = 60_000;
const PLAIN = "text/plain; charset=\"utf-8\"";
const one = (parts: string[], from?: string) =>
    parseExport(exportOf([{ ...OCT[0], parts, from }]))[0];

test("a message's hash", async () => {
	/* The example in Mailman's src/mailman/archiving/docs/common.rst. */
	assert.equal(await hashOf("12345"), "RSZCG7IGPHFIRW3EMTVMMDNJMNCVCOLE");
});

test("an export: headers, dates, replies", () => {
	const ms = parseExport(exportOf([...OCT, ...NOV]));
	assert.deepEqual(ms.map((m) => [m.seq, m.author, m.msgid, m.parent]), [
		[1, "Ana Anders", "a1@example.org", null],
		[2, "Bo Bright", "b1@example.org", "a1@example.org"],
		[3, "Ana Anders", "a2@example.org", "b1@example.org"],
		[4, "Cy Clone", "c1@example.org", null]]);
	/* When it was sent, not when it was archived, five seconds on. */
	assert.equal(ms[0].sent, OCT[0].date.getTime() / 1000);
	assert.equal(ms[0].address, "someone at example.org");
	assert.equal(ms[1].body, OCT[1].body);
	const bad = exportOf([OCT[0]]).replace(/\nDate: .*/, "\nDate: soon");
	assert.equal(parseExport(bad)[0].sent, OCT[0].date.getTime() / 1000 + 5);
});

test("an export: the forms a From header takes", () => {
	const who = (from: string) => {
		const m = one([part(PLAIN, "7bit", "x")], from);
		return [m.author, m.address];
	};
	assert.deepEqual(who("ana@example.org"),
	    ["ana at example.org", "ana at example.org"]);
	assert.deepEqual(who("\"Anders, Ana\" <ana@example.org>"),
	    ["Anders, Ana", "ana at example.org"]);
	assert.deepEqual(who("=?utf-8?q?=C5=A0ana?= <ana@example.org>"),
	    ["Šana", "ana at example.org"]);
});

test("an export: how a body is encoded, and what is attached", () => {
	const body = (...parts: string[]) => one(parts).body;
	assert.equal(body(part(PLAIN, "8bit", "café")), "café");
	assert.equal(body(part(PLAIN, "quoted-printable",
	    "caf=C3=A9 is =\nopen =3D good")), "café is open = good");
	assert.equal(body(part(PLAIN, "base64", btoa("resolvers\r\ntime out"))),
	    "resolvers\ntime out");
	assert.equal(body(part("text/plain; charset=\"iso-8859-1\"",
	    "quoted-printable", "caf=E9")), "café");
	/* What cannot be decoded is shown as it came. */
	assert.equal(body(part(PLAIN, "base64", "***")), "***");
	const html = part("text/html", "base64", "AAAA",
	    "Content-Disposition: attachment; filename=\"attachment.html\"\n");
	const pdf = part("application/pdf", "base64", "AAAA",
	    "Content-Disposition: attachment; filename=\"slides.pdf\"\n");
	const txt = part(PLAIN, "7bit", "zone data",
	    "Content-Disposition: attachment; filename=\"zone.txt\"\n");
	assert.equal(body(part(PLAIN, "7bit", "hello"), html), "hello");
	assert.equal(body(part(PLAIN, "7bit", "hello"), html, pdf, txt),
	    "hello\n\n[Attached, and not held here: slides.pdf " +
	    "(application/pdf), zone.txt (text/plain)]");
	/* A text file attached to nothing is not what was written. */
	assert.equal(body(txt), "\n\n[Attached, and not held here: zone.txt " +
	    "(text/plain)]");
	assert.match(body(part(PLAIN, "7bit", ""), html), /attachment\.html/);
	/* Only so much of a very long one is decoded, and it is still read. */
	for (const [encoding, line] of [["base64", `${btoa("a".repeat(54))}\n`],
	    ["quoted-printable", `${"=61".repeat(24)}=\n`]]) {
		const long = body(part(PLAIN, encoding,
		    line.repeat(6_000_000 / line.length)));
		assert.match(long, /^a{400000}\n\n\[cut here/);
	}
	/* One that is cut short. */
	const cut = exportOf([OCT[0]]).split("time out")[0];
	assert.equal(parseExport(cut)[0].body, "Our resolvers");
});

test("where things are", () => {
	assert.equal(textUrl(RIPE, "2026-12"), `${RIPE.base}export/` +
	    "dns-wg@ripe.net-2026-12.mbox.gz?start=2026-12-01&end=2027-01-01");
	assert.match(textUrl(RIPE, "1999-05"), /start=1999-05-01&end=1999-06-01$/);
	assert.equal(monthUrl(RIPE, "1999-05"), `${RIPE.base}1999/5/`);
	const [a, b] = ["A", "B"].map((c) => c.repeat(32));
	const url = pageUrl(RIPE, "1999-05", a);
	assert.equal(url, `${RIPE.base}message/${a}/`);
	for (const v of [url, url.replace("@", "%40"), url.slice(0, -1),
	    url.replace("message", "thread"),
	    `${RIPE.base}thread/${b}/#${a}`])
		assert.deepEqual([readLink(v)?.source.list, readLink(v)?.page],
		    ["dns-wg", a]);
	for (const v of [RIPE.base, `${RIPE.base}2026/10/`, `${url}reply`,
	    url.replace("ripe.net/a", "example.org/a")])
		assert.equal(readLink(v), null);
});

test("the crawler: a request a month, and months with no mail", async () => {
	const w = new World();
	const s = new Server();
	const src = { ...RIPE, first: "2026-10" };
	const zip = (t: string) => ({ body: new Uint8Array(gzipSync(t)) });
	s.files.set("https://mailman.ripe.net/robots.txt", { body: "" });
	s.files.set(textUrl(src, "2026-10"), zip(exportOf(OCT)));
	s.files.set(textUrl(src, "2026-11"), zip(""));
	s.files.set(textUrl(src, "2026-12"), zip(exportOf(
	    [mail("Bo Bright", "2026-12-01 08:00:00", "Re: Resolvers and NSEC3",
	    "b9@example.org", "Still zero.", "b1@example.org")])));
	/* RIPE's server has an empty robots.txt, and says so with a 204. */
	const fetch = async (u: string, i: RequestInit) => {
		const r = await s.fetch(u, i);
		return u.endsWith("/robots.txt") ?
		    new Response(null, { status: 204 }) : r;
	};
	const now = at("2026-12-10 12:00");
	const go = async (from: number) => {
		s.asked.length = 0;
		for (let i = 0; i < 8; i++)
			await step({ ...crawl(w, s, from + i * MIN), fetch,
			    sources: [src] });
		return s.asked.slice(1).map((a) => a.url);
	};
	assert.deepEqual(await go(now), ["2026-12", "2026-11", "2026-10"]
	    .map((m) => textUrl(src, m)));
	const [h] = await w.store.held();
	assert.deepEqual([h.messages, h.months, h.settled, h.problems],
	    [3, 2, 3, 0]);

	const ctx = { store: w.store, now };
	const link = pageUrl(RIPE, "2026-10", await hashOf("a1@example.org"));
	assert.ok((await search(ctx, { query: "iterations" })).includes(link));
	const out = await read(ctx, { message: link });
	assert.match(out, /Our resolvers time out/);
	assert.match(out, /Its thread, 3 messages/);
	assert.match(await read(ctx, { month: "2026-10", list: "dns-wg" }),
	    /dns-wg@ripe\.net\/2026\/10\/\n/);

	/* The current month again next day, though it cannot say it is new. */
	s.files.set(textUrl(src, "2026-12"), zip(""));
	assert.deepEqual(await go(at("2026-12-11 12:00")),
	    [textUrl(src, "2026-12")]);
	assert.equal((await w.store.held())[0].messages, 3);
	/* A file that is no use is noted, and put right by a good one. */
	s.files.set(textUrl(src, "2026-12"), { body: "<html>Sorry</html>" });
	await go(at("2026-12-12 12:00"));
	assert.equal((await w.store.held())[0].problems, 1);
	s.files.set(textUrl(src, "2026-12"), zip(exportOf([NOV[1]])));
	await go(at("2026-12-13 12:00"));
	assert.equal((await w.store.held())[0].problems, 0);
	assert.equal((await w.store.held())[0].settled, 3);
	/* And what has changed is indexed again. */
	assert.deepEqual((await w.store.month("dns-wg", "2026-12"))
	    .map((m) => m.subject), [NOV[1].subject]);
	assert.equal(await indexMonth(w.store, src, "2026-10"), 2);
});

test("a query in a robots.txt rule closes the export", async () => {
	const w = new World();
	const s = new Server();
	s.files.set("https://mailman.ripe.net/robots.txt",
	    { body: "User-agent: *\nDisallow: /*?start=" });
	const c = (i: number) => ({ ...crawl(w, s, at("2026-12-10 12:00") +
	    i * MIN), sources: [RIPE] });
	await step(c(0));
	assert.match(await step(c(1)), /closes .*export.* to us/);
	assert.equal(s.asked.length, 1);
});
