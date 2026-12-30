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
 * Text helpers: a long answer a piece at a time, HTML entities, RFC
 * 2047 encoded words, and checks on arguments.
 */

/* A mistake in what the client asked for: its message is the answer. */
export class InputError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "InputError";
	}
}

export type Args = { [k: string]: unknown };

export function oneOf<T extends string>(v: unknown, name: string,
    allowed: readonly T[], dflt: T): T {
	if (v === undefined)
		return dflt;
	if (typeof v !== "string" || !(allowed as readonly string[]).includes(v))
		throw new InputError(`${name} must be one of ${allowed.join(", ")}`);
	return v as T;
}

export function int(v: unknown, name: string, lo: number, hi: number,
    dflt: number): number {
	if (v === undefined)
		return dflt;
	if (typeof v !== "number" || !Number.isInteger(v) || v < lo || v > hi)
		throw new InputError(`${name} must be a whole number from ` +
		    `${lo} to ${hi}`);
	return v;
}

export function str(v: unknown, name: string, max: number):
    string | undefined {
	if (v === undefined)
		return undefined;
	if (typeof v !== "string" || v.trim() === "" || v.length > max)
		throw new InputError(`${name} must be text of 1 to ${max} ` +
		    "characters");
	return v.trim();
}

/* A day, YYYY-MM-DD, as seconds since 1970 at its start in UTC. */
export function day(v: unknown, name: string): number | undefined {
	if (v === undefined)
		return undefined;
	if (typeof v === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v)) {
		const t = Date.parse(`${v}T00:00:00Z`);
		/* Date.parse may roll 30 February over into March. */
		if (!Number.isNaN(t) && new Date(t).toISOString().startsWith(v))
			return t / 1000;
	}
	throw new InputError(`${name} must be a day, YYYY-MM-DD`);
}

const fmt = (n: number) => n.toLocaleString("en-GB");

/* One piece of a text, under a line saying what it is and which piece. */
export function piece(what: string, text: string, offset: number,
    length: number): string {
	const total = text.length;
	const start = Math.min(offset, total);
	let end = Math.min(start + length, total);
	/* End on a line if one ends in the last tenth of the window. */
	if (end < total) {
		const nl = text.lastIndexOf("\n", end - 1);
		if (nl > start + length * 0.9)
			end = nl + 1;
	}
	if (start === 0 && end === total)
		return `${what}\n\n${text}`;
	let s = `${what}\n(characters ${fmt(start)} to ${fmt(end)} of ` +
	    `${fmt(total)})\n\n${text.slice(start, end)}`;
	if (!s.endsWith("\n"))
		s += "\n";
	if (end < total)
		s += `\n[${fmt(total - end)} characters more: ask again with ` +
		    `offset ${end}]\n`;
	return s;
}

const NAMED: { [k: string]: string } = { lt: "<", gt: ">", quot: "\"",
    amp: "&", nbsp: " ", apos: "'" };

/* HTML entities, as Mailman writes them: a few names, and numbers. */
export function entities(s: string): string {
	return s.replace(/&(?:#([0-9]{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,4}));/gi,
	    (all, dec, hex, name) => {
		if (name !== undefined)
			return NAMED[name.toLowerCase()] ?? all;
		const c = dec !== undefined ? Number(dec) : parseInt(hex, 16);
		return c > 0 && c <= 0x10ffff && !(c >= 0xd800 && c < 0xe000) ?
		    String.fromCodePoint(c) : all;
	});
}

/* RFC 2047's encoded words. What does not decode is left as it was. */
export function decodeWords(s: string): string {
	return s.replace(/(=\?[^?\s]{1,40}\?[bq]\?[^?\s]*\?=)\s+(?==\?[^?\s]{1,40}\?[bq]\?)/gi,
	    "$1").replace(/=\?([^?\s*]{1,40})(?:\*[^?\s]*)?\?([bq])\?([^?\s]*)\?=/gi,
	    (all, charset: string, enc: string, text: string) => {
		try {
			const raw = enc.toLowerCase() === "b" ? atob(text) :
			    text.replace(/_/g, " ").replace(/=([0-9a-f]{2})/gi,
			    (_, h) => String.fromCharCode(parseInt(h, 16)));
			return new TextDecoder(charset).decode(
			    Uint8Array.from(raw, (c) => c.charCodeAt(0)));
		} catch {
			return all;
		}
	});
}

/*
 * Takes out control characters, bidirectional ones included, which
 * could hide or reorder text in a header or a body.
 */
export function clean(s: string): string {
	return s.replace(
	    /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,
	    "");
}
