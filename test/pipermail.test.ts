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
import { addPages, ownWords, parseIndex, parseMonth,
    pipermailMonth } from "../src/pipermail.ts";
import { indexOf, mail, NOV, OCT, separator, textOf } from "./world.ts";

test("months' names", () => {
	assert.equal(pipermailMonth("2008-07"), "2008-July");
	assert.equal(pipermailMonth("2026-12"), "2026-December");
});

test("a month's messages", () => {
	const ms = parseMonth(textOf(OCT));
	assert.equal(ms.length, 2);
	assert.equal(ms[1].author, "Bo Bright");
	assert.equal(ms[1].address, "bobright at example.org");
	assert.equal(ms[1].parent, "a1@example.org");
	assert.equal(ms[1].msgid, "b1@example.org");
	assert.equal(new Date(ms[1].sent * 1000).toISOString(),
	    "2026-10-05T10:00:00.000Z");
	assert.equal(ms[0].body, OCT[0].body);
	assert.deepEqual(ms.map((m) => m.seq), [1, 2]);
});

test("folded and encoded headers, References, controls, no subject", () => {
	const d = new Date("2026-10-05T09:00:00Z");
	const [m, n] = parseMonth(`${separator(d)}\n` +
	    "From: ask at example.org (=?ISO-8859-1?Q?Ask_Bj=F8rn?=)\n" +
	    "Subject: [ops] =?utf-8?b?w6k=?=\n =?utf-8?q?t=C3=A9?= and\n more\n" +
	    "References: <x@y> <z@y>\n\nA\u001b[31mred\u202e\n" +
	    `${separator(d)}\nFrom: plain\n\nhello\n`);
	assert.equal(m.author, "Ask Bjørn");
	assert.equal(m.subject, "[ops] été and more");
	assert.equal(m.parent, "z@y");
	assert.equal(m.body, "A[31mred");
	assert.equal(n.author, "plain");
	assert.equal(n.address, "plain");
	assert.equal(n.subject, "(no subject)");
	assert.equal(n.msgid, null);
	assert.equal(n.parent, null);
});

test("a separator quoted in a body does not begin a message", () => {
	const q = mail("Ana Anders", "2026-10-05 09:00:00", "x", "q@x",
	    `Look:\n${separator(new Date(0))}\nand no header follows.`);
	const ms = parseMonth(textOf([q]));
	assert.equal(ms.length, 1);
	assert.match(ms[0].body, /no header follows/);
});

test("a message that is there twice is taken once", () => {
	const ms = parseMonth(textOf([OCT[0], OCT[0], OCT[1]]));
	assert.deepEqual(ms.map((m) => m.seq), [1, 3]);
	addPages(ms, parseIndex(indexOf(OCT, 7)));
	assert.deepEqual(ms.map((m) => m.page), ["000007", "000008"]);
});

test("a very long message is cut", () => {
	const [m] = parseMonth(textOf([{ ...OCT[0], body: "x".repeat(500000) }]));
	assert.ok(m.body.length < 401000);
	assert.match(m.body, /\[cut here/);
});

test("the date index, in the order it lists them", () => {
	const es = parseIndex(indexOf([NOV[1]], 9) + indexOf([NOV[0]], 8));
	assert.deepEqual(es, [
		{ page: "000009", author: "Cy Clone",
		    subject: "Anycast & <drains>" },
		{ page: "000008", author: "Ana Anders",
		    subject: "Resolvers and NSEC3" }]);
});

const many = (n: number) => Array.from({ length: n }, (_, i) =>
    mail("Ana Anders", "2026-10-05 09:00:00", `Subject ${i}`, `m${i}@x`, "hi"));

test("pages when the index has more, or fewer", () => {
	const all = many(6);
	const run = (text: typeof all, index: string) => {
		const ms = parseMonth(textOf(text));
		addPages(ms, parseIndex(index));
		return ms.map((m) => m.page === null ? null : Number(m.page));
	};
	const whole = indexOf(all, 1);
	assert.deepEqual(run(all, whole), [1, 2, 3, 4, 5, 6]);
	/* Mail has come since the text file was made. */
	assert.deepEqual(run(all.slice(0, 4), whole), [1, 2, 3, 4]);
	/* One is gone from the text file alone. */
	assert.deepEqual(run(all.filter((_, i) => i !== 2), whole),
	    [1, 2, 4, 5, 6]);
	/* One that the index lacks gets no number, and moves no other. */
	assert.deepEqual(run(all, indexOf(all.filter((_, i) => i !== 2), 1)),
	    [1, 2, null, 3, 4, 5]);
	/* One whose subject reads otherwise there, between two that match. */
	assert.deepEqual(run(all, whole.replace("Subject 3", "S?bject")),
	    [1, 2, 3, 4, 5, 6]);
	assert.deepEqual(run(all, ""), [null, null, null, null, null, null]);
});

test("pages when the index lists them out of order", () => {
	const [a, b, c, d] = many(4);
	const line = (m: typeof a, page: number) => indexOf([m], page);
	const index = line(a, 4) + line(b, 1) + line(c, 3) + line(d, 2);
	const run = (text: typeof a[]) => {
		const ms = parseMonth(textOf(text));
		addPages(ms, parseIndex(index));
		return ms.map((m) => m.page === null ? null : Number(m.page));
	};
	/* The text file is in the order of the list, as PowerDNS's are. */
	assert.deepEqual(run([a, b, c, d]), [4, 1, 3, 2]);
	/* Or in the order of the numbers, as others' are. */
	assert.deepEqual(run([b, d, c, a]), [1, 2, 3, 4]);
	/* In neither, and then the ends do not get each other's pages. */
	const ms = parseMonth(textOf([d, b, c, a]));
	addPages(ms, parseIndex(indexOf([a, b, c, d], 1)));
	assert.deepEqual(ms.map((m) => m.page), [null, "000002", "000003",
	    null]);
});

test("own words leave out what is quoted", () => {
	assert.equal(ownWords("On Monday, Ana wrote:\n> a\n>> b\n  > c\n\n\n\n" +
	    "Yes: 1 > 0\n| d"), "On Monday, Ana wrote:\n\nYes: 1 > 0");
});
