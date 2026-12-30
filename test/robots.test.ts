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
import { allowed } from "../src/robots.ts";

const P = "/pipermail/dns-operations/2008-July.txt.gz";

test("robots.txt, by RFC 9309", () => {
	const cases: [string, boolean][] = [
		["", true],
		["User-agent: *\nDisallow:", true],
		["User-agent: *\nDisallow: /", false],
		["user-agent:*\r\ndisallow:/pipermail # all of it", false],
		["User-agent: *\nDisallow: /mailman/", true],
		/* Our own group replaces the one for everybody. */
		["User-agent: *\nDisallow: /\n\nUser-agent: Tieke\nAllow: /", true],
		["User-agent: *\nAllow: /\n\nUser-agent: tieke/9\nDisallow: /",
		    false],
		["User-agent: tieke\nDisallow:\n\nUser-agent: *\nDisallow: /",
		    true],
		/* Agents may share a group, and a name may have two. */
		["User-agent: other\nUser-agent: tieke\nDisallow: /", false],
		["User-agent: tieke\nDisallow: /x\nUser-agent: tieke\n" +
		    "Disallow: /pipermail/", false],
		["User-agent: tiekeish\nDisallow: /", true],
		["User-agent: other\nDisallow: /", true],
		/* The longest match wins, and allow a tie. */
		["User-agent: *\nDisallow: /\nAllow: /pipermail/", true],
		["User-agent: *\nAllow: /pipermail/\nDisallow: " +
		    "/pipermail/dns-operations/", false],
		["User-agent: *\nDisallow: /pipermail/\nAllow: /pipermail/", true],
		/* Wildcards. */
		["User-agent: *\nDisallow: /*.gz$", false],
		["User-agent: *\nDisallow: /*.txt$", true],
		["User-agent: *\nDisallow: /*/dns-*/2008", false],
		["User-agent: *\nDisallow: /%70ipermail/", false],
		/* Rules before any agent belong to nobody. */
		["Disallow: /", true],
		["\ufeffUser-agent: *\nDisallow: /", false],
	];
	for (const [text, want] of cases)
		assert.equal(allowed(text, P), want, text);
});

test("wildcards cannot be made slow", () => {
	const t = Date.now();
	allowed(`User-agent: *\nDisallow: /${"*a".repeat(200000)}$`,
	    `/${"a".repeat(2000)}b`);
	assert.ok(Date.now() - t < 2000);
});
