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

/* An archive that was given to us: the tool, the reading, the filing. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { type Env, handleRequest } from "../src/app.ts";
import { crawlerHtml, crawlerText } from "../src/crawlerpage.ts";
import { indexMonth, MAX_GIVEN, step, unpack } from "../src/crawl.ts";
import { parseMailbox, untar, when, who } from "../src/mailbox.ts";
import { sourceOf } from "../src/sources.ts";
import { lists, read, search } from "../src/tools.ts";
import { byMonth, messages, tar, utf8 } from "../tools/mailboxes.ts";
import { at, Server, World } from "./world.ts";

const NAMED = sourceOf("namedroppers")!;
const now = at("2026-12-30 18:00");
const iso = (t: number | null) => t === null ? null :
    new Date(t * 1000).toISOString().slice(0, 19);

/* As SRI-NIC's TOPS-20 kept them; the length is not relied on. */
const TOPS = ` 4-Mar-83 12:32:45-PST,190;000000000001
Mail-From: ANA created at  4-Mar-83 12:32:29
Date:  4 Mar 1983 1232-PST
From: ANA at EXAMPLE-NIC
Subject: Contents of the list
To: list at EXAMPLE-NIC

It is complete.
-------
31-Mar-83 20:53:33-PST,99;000000000001
Date: 31 Mar 1983 2046-PST
From: Bo Bright <BO@EXAMPLE-ISI>
Subject: Re: Contents of the list
Message-ID: <1@example.org>

Good.
From here on it is ours.
`;
const LISTSERV = `${"=".repeat(73)}
Date:         Fri, 1 Mar 1996 14:37:25 JST
From:         Cy Clone <cy@EXAMPLE.ORG>
Subject:      Transfers

One.
${"=".repeat(73)}

A line of those in a message is only a line.
${"=".repeat(73)}
Date:         Fri, 1 Mar 1996 15:00:00 GMT
From:         di@example.org (Di Dove)
Subject:      Re: Transfers

Two.
`;
const unix = (day: string, more: string, body: string) =>
    `From owner@example.org ${day}\nReceived: from example.org\n${more}` +
    `\n${body}\n\n`;
const mbox = (more: string, body: string) => parseMailbox(byMonth(messages(
    unix("Fri Mar  5 09:00:00 1999", `From: Ana <ana@example.org>\n${more}`,
    body))).months.get("1999-03")!)[0];

test("dates, in the forms they took", () => {
	for (const [v, t] of [
	    ["4 Mar 1983 1232-PST", "1983-03-04T20:32:00"],
	    ["14-Mar-83 18:53:33-PST", "1983-03-15T02:53:33"],
	    ["Thu, 31 Jan 85 23:47:36 est", "1985-02-01T04:47:36"],
	    ["Fri, 1 Mar 1996 14:37:25 JST", "1996-03-01T05:37:25"],
	    ["Fri, 1 Mar 1996 14:37:25 +0530", "1996-03-01T09:07:25"],
	    ["Sat, 5 Jun 2004 10:00:00 -0800 (PST)", "2004-06-05T18:00:00"],
	    ["5 June 2004 10:00", "2004-06-05T10:00:00"],
	    ["Thu, 20 Jan 100 06:53:24 -0800", null],
	    ["45 Mar 1999 10:00:00", null], ["1 Mug 1999 10:00:00", null],
	    ["1 Mar 1999 25:00:00", null], ["soon", null], ["", null]] as const)
		assert.equal(iso(when(v)), t, v);
});

test("who wrote it, in the forms that took", () => {
	for (const [v, author, address] of [
	    ["ANA at EXAMPLE-NIC", "ANA at EXAMPLE-NIC", "ANA at EXAMPLE-NIC"],
	    ["Bo Bright <BO@ISI>", "Bo Bright", "BO at ISI"],
	    ["\"Clone, Cy\" <cy@example.org>", "Clone, Cy", "cy at example.org"],
	    ["di@example.org (Di Dove)", "Di Dove", "di at example.org"],
	    ["", "", ""]])
		assert.deepEqual(who(v), { author, address }, v);
});

test("three kinds of mailbox, by the month", () => {
	const r = byMonth([...messages(LISTSERV), ...messages(TOPS),
	    ...messages(unix("Tue Mar  5 09:00:00 1996", "From: x@example.org\n",
	    "Three."))]);
	/* Nine in the evening on the 31st in California is April in UTC. */
	assert.deepEqual([...r.months.keys()], ["1983-03", "1983-04", "1996-03"]);
	assert.equal(r.messages, 5);
	const all = [...r.months.values()].map(parseMailbox);
	assert.deepEqual(all.flat().map((m) => [m.seq, iso(m.sent), m.author,
	    m.body]), [
		[1, "1983-03-04T20:32:00", "ANA at EXAMPLE-NIC",
		    "It is complete.\n-------"],
		[1, "1983-04-01T04:46:00", "Bo Bright",
		    "Good.\nFrom here on it is ours."],
		[1, "1996-03-01T05:37:25", "Cy Clone", `One.\n${"=".repeat(73)}` +
		    "\n\nA line of those in a message is only a line."],
		[2, "1996-03-01T15:00:00", "Di Dove", "Two."],
		[3, "1996-03-05T09:00:00", "x at example.org", "Three."]]);
});

test("a line in a message that looks like a separator", () => {
	const line = "From x@example.org Sat Mar  6 09:00:00 1999";
	/* As the list's own software would have left it, and after a blank. */
	const body = `Look:\n${line}\nFrom: me\n\n${line}\nand so on`;
	const r = byMonth(messages(unix("Fri Mar  5 09:00:00 1999",
	    "From: a@example.org\n", body)));
	assert.equal(r.messages, 1);
	assert.deepEqual([...r.months.values()].flatMap(parseMailbox)
	    .map((m) => m.body), [body]);
});

test("a message that is there twice is kept once", () => {
	const again = TOPS.replace("20:53:33", "21:53:33");
	const r = byMonth([...messages(TOPS), ...messages(again)]);
	assert.deepEqual([r.messages, r.twice], [2, 2]);
	/* Two from one person in the same second are two. */
	assert.equal(byMonth([...messages(TOPS), ...messages(TOPS
	    .replace("It is", "It is not"))]).messages, 3);
});

test("answers that do not say what they answer", () => {
	const say = (day: string, subject: string, id: string, more = "") =>
	    unix(day, `From: a@example.org\nSubject: ${subject}\n` +
	    `Message-ID: <${id}>\n${more}`, id);
	const { months } = byMonth(messages(
	    say("Fri Mar  5 09:00:00 1999", "[dnsext] zone cuts", "1@x") +
	    say("Fri Mar  5 10:00:00 1999", "Re: [dnsext] Re: Zone  cuts", "2@x") +
	    say("Fri Mar  5 11:00:00 1999", "Re: zone cuts", "3@x",
		"In-Reply-To: <2@x>\n") +
	    say("Fri Mar  5 12:00:00 1999", "Re: zone cuts", "9@x",
		"References: <2@x>\n") +
	    say("Fri Apr  2 09:00:00 1999", "re: zone cuts", "4@x") +
	    say("Sat Apr  3 09:00:00 1999", "zone cuts", "5@x") +
	    say("Sun Apr  4 09:00:00 1999", "Re: zone cuts", "6@x") +
	    say("Sat Sep  4 09:00:00 1999", "Re: zone cuts", "7@x") +
	    say("Sat Sep  4 10:00:00 1999", "Re: ", "8@x")));
	const all = [...months.values()].flatMap(parseMailbox);
	/* One that says what it answers is left as it was. */
	assert.equal([...months.values()].join("").match(/^X-Tieke/gm)?.length,
	    3);
	assert.deepEqual(all.map((m) => m.parent),
	    [null, "1@x", "2@x", "2@x", "1@x", null, "5@x", null, null]);
});

test("a date that cannot be right gives way to when it came", () => {
	const sent = (date: string) => iso(mbox(`Date: ${date}\n`, "x").sent);
	assert.equal(sent("Fri, 5 Mar 1999 08:00:00 GMT"), "1999-03-05T08:00:00");
	assert.equal(sent("Fri, 5 Feb 1999 08:00:00 GMT"), "1999-02-05T08:00:00");
	assert.equal(sent("Thu, 5 Mar 1998 08:00:00 GMT"), "1999-03-05T09:00:00");
	assert.equal(sent("Mon, 8 Mar 1999 08:00:00 GMT"), "1999-03-05T09:00:00");
});

test("text in old encodings", () => {
	assert.equal(utf8("caf\xe9"), "café");
	assert.equal(utf8("caf\xc3\xa9"), "café");
	assert.equal(utf8("charset=iso-8859-2\n\n\xb9"), "charset=iso-8859-2\n\nš");
	assert.equal(utf8("charset=no-such-thing\n\n\xe9"),
	    "charset=no-such-thing\n\né");
	assert.equal(utf8("charset=iso-2022-jp\n\n\x1b$B4A\x1b(B"),
	    "charset=iso-2022-jp\n\n漢");
});

test("MIME: what is shown, and what is only named", () => {
	const type = (t: string, more = "") => `Content-Type: ${t}\n${more}`;
	const B64 = "Content-Transfer-Encoding: base64\n";
	assert.equal(mbox(type("text/plain; charset=iso-8859-1",
	    "Content-Transfer-Encoding: quoted-printable\n"), "caf=E9").body,
	    "café");
	/* The list's footer comes after what was encoded, as it was. */
	assert.equal(mbox(type("text/plain", B64),
	    `${btoa("resolvers\r\ntime out")}\n\n--\nto unsubscribe`).body,
	    "resolvers\ntime out\n--\nto unsubscribe");
	const alternative = "--in\nContent-Type: text/plain\n\nplain\n" +
	    "--in\nContent-Type: text/html\n\n<b>rich</b>\n--in--\n";
	assert.equal(mbox(type("multipart/mixed; boundary=out"),
	    `This is MIME.\n--out\n${type("multipart/alternative; " +
	    "boundary=\"in\"")}\n${alternative}\n--out\n${type("image/png; " +
	    "name=\"a.png\"", B64)}\nAAAA\n--out\n` +
	    `${type("application/pgp-signature")}\nxx\n--out\n\nfooter\n--out--`)
	    .body, "plain\n\nfooter\n\n" +
	    "[Attached, and not held here: a.png (image/png)]");
	assert.equal(mbox(type("text/html"), "<head><title>t</title></head>" +
	    "<p>One &lt;two&gt;</p>\n<p>three<br>four</p>").body,
	    "One <two>\nthree\nfour");
	/* It says it has parts, and has none; or is cut short. */
	assert.equal(mbox(type("multipart/mixed; boundary=\"b\""), "words").body,
	    "words");
	assert.equal(mbox(type("multipart/mixed; boundary=\"b\""),
	    "--b\n\nhalf a").body, "half a");
	/* However deep it goes, it ends. */
	const deep = "--b\nContent-Type: multipart/mixed; boundary=b\n\n";
	assert.doesNotThrow(() => mbox(type("multipart/mixed; boundary=b"),
	    deep.repeat(5000)));
});

const file = (months: Record<string, string>) => new Uint8Array(tar(
    Object.entries(months).map(([m, text]) =>
    ({ name: `${m}.mbox.gz`, body: gzipSync(text) }))));

test("a tar file, whole or not at all", () => {
	const t = file({ "1983-03": "one", "1983-04": "two" });
	assert.deepEqual(untar(t)?.map((f) => f.name),
	    ["1983-03.mbox.gz", "1983-04.mbox.gz"]);
	/* Cut in its last file, though what is left ends as a tar file does. */
	const half = t.slice(0, 1536 + 1024);
	half.fill(0, 1536 + 10);
	half.set(new TextEncoder().encode("00000007777"), 1024 + 124);
	assert.equal(untar(half), null);
	for (const n of [0, 100, 520, 1024, 1500])
		assert.equal(untar(t.subarray(0, n)), null, String(n));
	/* Only empty blocks end it. */
	const odd = t.slice();
	odd[odd.length - 1] = 1;
	assert.equal(untar(odd), null);
	assert.equal(untar(new Uint8Array(2048).fill(65)), null);
});

const KEY = "given/namedroppers.tar";
const given = byMonth(messages(TOPS)).months;

test("filed once, indexed, searched and read", async () => {
	const w = new World();
	const s = new Server();
	const c = { fetch: s.fetch, store: w.store, now, sources: [NAMED],
	    userAgent: "tieke-test/0" };
	assert.equal(await step(c), "nothing to do");
	w.r2.set(KEY, file(Object.fromEntries(given)));
	assert.equal(await step(c), "namedroppers: 2 months filed; " +
	    "namedroppers 1983-04 indexed, 1 messages");
	assert.equal(await step(c), "namedroppers 1983-03 indexed, 1 messages");
	assert.equal(await step(c), "nothing to do");
	/* It is nobody's server that this comes from. */
	assert.equal(s.asked.length, 0);
	for (const page of [crawlerText("0", "x"), crawlerHtml("0", "x")])
		assert.doesNotMatch(page, /antiquery/);
	const ctx = { store: w.store, now };
	const link = "https://antiquery.org/pipermail/namedroppers/1983-April/" +
	    "1983040001.html";
	const found = await search(ctx, { query: "ours" });
	assert.ok(found.includes(link), found);
	assert.match(await read(ctx, { message: link }), /From here on/);
	const all = await lists(ctx);
	assert.match(all, /2 messages from 1983-03-04 to 1983-04-01/);
	assert.match(all, /Randy Bush gave it to us/);
	assert.doesNotMatch(all.slice(all.indexOf("namedroppers:")), /Fetched so/);
	/* The page that the link is to. */
	const env: Env = { DB: w.db, ARCHIVE: w.bucket,
	    READING_HOST: "antiquery.org", READING_OPEN: "yes" };
	const r = await handleRequest(new Request(link), env, now);
	assert.equal(r.status, 200);
	assert.match(await r.text(), /mailbox files came from Randy Bush/);
	/* A better copy takes its place. */
	w.r2.set(KEY, file({ "1983-04": given.get("1983-04")!
	    .replace("Good.", "Splendid.") }));
	await step(c);
	assert.match(await read(ctx, { message: link }), /Splendid/);
});

test("a file that is no use is said to be, once", async () => {
	for (const bad of [new Uint8Array(3000).fill(65), file({}),
	    file({ "1983-03": "x", "2031-01": "x" }), file({ "../x": "x" }),
	    file({ "1970-01": "x", "1983-03": "x" })]) {
		const w = new World();
		w.r2.set(KEY, bad);
		assert.match((await unpack(w.store, NAMED, now))!, /no use/);
		assert.equal(await unpack(w.store, NAMED, now), null);
		assert.match(await lists({ store: w.store, now }), /Nothing is held/);
	}
});

test("a file too large to read is not read", async () => {
	const w = new World();
	const big = new Uint8Array(MAX_GIVEN + 1);
	big.set(file(Object.fromEntries(given)));
	w.r2.set(KEY, big);
	assert.match((await unpack(w.store, NAMED, now))!, /no use/);
	w.r2.set(KEY, big.subarray(0, MAX_GIVEN));
	assert.match((await unpack(w.store, NAMED, now))!, /2 months filed/);
});

test("one with no Message-ID can be withheld by its page", async () => {
	const w = new World();
	w.r2.set(KEY, file(Object.fromEntries(given)));
	await unpack(w.store, NAMED, now);
	w.sqlite.exec("INSERT INTO withheld (list, msgid) VALUES " +
	    "('namedroppers', 'page 1983030001')");
	await indexMonth(w.store, NAMED, "1983-03");
	assert.equal((await w.store.month("namedroppers", "1983-03")).length, 0);
	await indexMonth(w.store, NAMED, "1983-04");
	assert.equal((await w.store.month("namedroppers", "1983-04")).length, 1);
	w.sqlite.exec("INSERT INTO withheld (list, msgid) VALUES " +
	    "('namedroppers', '1@example.org')");
	await indexMonth(w.store, NAMED, "1983-04");
	assert.equal((await w.store.month("namedroppers", "1983-04")).length, 0);
});
