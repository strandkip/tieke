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
 * Random damage to what the archive sends and to what clients ask. The
 * parsers must never throw, and must be quick; the tools must answer or
 * refuse. `make fuzz` runs more of it. TIEKE_SEED repeats a run.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { addPages, ownWords, parseIndex, parseMonth } from
    "../src/pipermail.ts";
import { parseExport } from "../src/hyperkitty.ts";
import { parseMailbox, untar, when, who } from "../src/mailbox.ts";
import { allowed } from "../src/robots.ts";
import { InputError } from "../src/text.ts";
import { read, search } from "../src/tools.ts";
import { DEC, exportOf, indexOf, NOV, OCT, part, textOf, World } from "./world.ts";

const ROUNDS = Number(process.env.TIEKE_FUZZ ?? "400");
const SEED = Number(process.env.TIEKE_SEED ?? Date.now() % 1e9);
let state = SEED;
function rnd(n: number): number {
	state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
	return Math.floor(state / 0x80000000 * n);
}
const BITS = ["\n", "\nFrom ", "From: ", "Subject: ", "=?utf-8?B?", "?=",
    "=?x?Q?=ZZ?=", "Message-ID: <", ">", "<LI><A HREF=\"", "&#x110000;",
    "&#0;", "&amp", "\0", "\ud800", "\u202e", "*", "$", "\"", "-", "%",
    "References: ", "--===============0343857246315408806==\n",
    "\n\n", "=C3", "=\n", "boundary=\"", "Content-Type: ", "In-Reply-To: <a1@example.org>\n", "User-agent: *\n",
    "Disallow: /", "é", " ", "9999999999", "(", ")", "Date: x\n", "\r"];

function damage(s: string): string {
	for (let i = 1 + rnd(6); i > 0; i--) {
		const a = rnd(s.length + 1);
		const b = Math.min(s.length, a + rnd(40));
		const what = rnd(3);
		s = s.slice(0, a) + (what === 0 ? "" : what === 1 ?
		    BITS[rnd(BITS.length)] : s.slice(a, b).repeat(2)) + s.slice(b);
	}
	return s;
}

test(`the parsers never throw (seed ${SEED})`, () => {
	const all = [...OCT, ...NOV, ...DEC];
	const text = textOf(all);
	const index = indexOf(all, 1);
	const mbox = exportOf(all.map((m, i) => ({ ...m, parts: i % 2 ? undefined :
	    [part("text/plain; charset=\"utf-8\"", i % 4 ? "base64" :
	    "quoted-printable", i % 4 ? "aGVsbG8=" : "caf=C3=A9 =\nx"),
	    part("image/png", "base64", "AAAA",
	    "Content-Disposition: attachment; filename=\"a.png\"\n")] })));
	for (let i = 0; i < ROUNDS; i++) {
		const ms = parseMonth(damage(text));
		addPages(ms, parseIndex(damage(index)));
		const pages = ms.map((m) => m.page).filter((p) => p !== null);
		assert.equal(new Set(pages).size, pages.length);
		assert.equal(new Set(ms.map((m) => m.seq)).size, ms.length);
		for (const m of [...ms, ...parseExport(damage(mbox)),
		    ...parseMailbox(damage(mbox))]) {
			assert.ok(Number.isFinite(m.sent));
			assert.doesNotMatch(m.subject + m.author, /[\0-\x1f\x7f]/);
			ownWords(m.body);
		}
		allowed(damage("User-agent: tieke\nDisallow: /a*b$\nAllow: /\n"),
		    "/pipermail/x");
	}
});

test(`the tools answer or refuse (seed ${SEED})`, async () => {
	const w = new World();
	const ctx = { store: w.store, now: Date.UTC(2026, 11, 10) };
	const calls: (() => Promise<string>)[] = [
		() => search(ctx, { query: damage("nsec3 \"a b\" -c d*"),
		    from: rnd(2) ? damage("ana") : undefined }),
		() => read(ctx, { message: damage("dns-operations/2026-10/1") }),
		() => read(ctx, { month: damage("2026-10") }),
	];
	for (let i = 0; i < ROUNDS; i++)
		try {
			await calls[i % calls.length]();
		} catch (e) {
			if (!(e instanceof InputError))
				throw e;
		}
});

test("nothing makes the parsers slow", () => {
	const n = 300_000;
	for (const s of [" ", "=?", "=?a?Q?", "\n", "\n>", "From ", "(", "<",
	    "&", "&#", "\nFrom a  Mon Oct  5 09:00:00 2026\n", "<LI>",
	    "<LI><A HREF=\"000001.html\">x", "\t\n", "a ", "=", "=C3", "= ",
	    "--b\n", "--b\n\n", "name=\"", "charset=", "<b", "<head>", "<head", "< ", "> ", "</p>",
	    "&lt;", "1 Mar 1999 ", "1-", "--b\nContent-Type: multipart/mixed; " +
	    "boundary=b\n\n"]) {
		const long = s.repeat(Math.ceil(n / s.length));
		const t = Date.now();
		parseMonth(`From a  Mon Oct  5 09:00:00 2026\nSubject: ${long}` +
		    `\nFrom: ${long}\n\n${long}`);
		ownWords(long);
		for (const e of ["quoted-printable", "base64"])
			parseExport(`From a@b Mon Oct  5 09:00:00 2026\nFrom: ${long}\n` +
			    `Content-Type: multipart/mixed; boundary="b"\n\n--b\n` +
			    `Content-Type: text/plain; ${long}\n` +
			    `Content-Transfer-Encoding: ${e}\n\n${long}\n--b--\n`);
		for (const type of ["text/html", "multipart/mixed; boundary=b",
		    "multipart/alternative; boundary=b"])
			parseMailbox(`From a Mon Oct  5 09:00:00 2026\nFrom: ${long}\n` +
			    `Date: ${long}\nContent-Type: ${type}\n\n${long}`);
		when(long);
		who(long);
		untar(new TextEncoder().encode(long));
		addPages(parseMonth(textOf(OCT)), parseIndex(long));
		const took = Date.now() - t;
		assert.ok(took < 3000, `${JSON.stringify(s)} took ${took} ms`);
	}
});
