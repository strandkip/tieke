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
 * What a client asks to find, as an FTS5 expression. Nothing a client
 * sends reaches FTS5's own syntax: every term becomes a quoted string.
 */

import { MAX_TERMS } from "./limits.ts";
import { InputError } from "./text.ts";

interface Term {
	text: string;
	not: boolean;
	prefix: boolean;
}

/*
 * Words, "quoted phrases", -words to leave out, and word* for words that
 * begin so. A word with punctuation in it, such as example.com, is a
 * phrase to FTS5, which splits it there.
 */
export function terms(q: string): Term[] {
	const out: Term[] = [];
	for (const m of q.matchAll(/(-?)(?:"([^"]*)(?:"|$)|([^\s"]+))/g)) {
		const word = m[2] ?? m[3];
		/* FTS5 indexes letters and digits; the rest matches nothing. */
		if (!/[\p{L}\p{N}]/u.test(word))
			continue;
		out.push({ text: word.replace(/\0/g, ""), not: m[1] === "-",
		    prefix: m[3] !== undefined && /[\p{L}\p{N}]\*$/u.test(word) });
	}
	return out;
}

const quoted = (t: Term) =>
    `"${t.text.replace(/"/g, "\"\"")}"${t.prefix ? "*" : ""}`;

export function matchFor(query: string | undefined, from: string | undefined,
    where: "all" | "subject", any = false): string {
	const words = query === undefined ? [] : terms(query);
	const who = from === undefined ? [] :
	    terms(from).map((t) => ({ ...t, not: false }));
	if (words.length + who.length > MAX_TERMS)
		throw new InputError(`at most ${MAX_TERMS} words and phrases`);
	const wanted = words.filter((t) => !t.not);
	if (wanted.length === 0 && who.length === 0)
		throw new InputError("give query, or from, at least one word to " +
		    "find: letters or digits, without a - before it");
	const parts: string[] = [];
	const columns = where === "subject" ? "{subject}" : "{subject body}";
	if (wanted.length > 0)
		parts.push(`${columns} : (${wanted.map(quoted)
		    .join(any ? " OR " : " AND ")})`);
	if (who.length > 0)
		parts.push(`{author} : (${who.map(quoted).join(" AND ")})`);
	const not = words.filter((t) => t.not);
	const all = parts.map((p) => `(${p})`).join(" AND ");
	return not.length === 0 ? all :
	    `(${all}) NOT (${columns} : (${not.map(quoted).join(" OR ")}))`;
}
