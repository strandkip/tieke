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
 * Reading a Mailman 2 archive (pipermail): the monthly text file, which
 * holds the messages, and the month's date index, which holds the
 * numbers that the messages' pages are addressed by. The text file does
 * not say which number a message has, so the two are lined up here.
 *
 * Everything here comes from the network, and a message is written by
 * anyone: nothing here throws, and the work is bounded.
 */

import { clean, decodeWords, entities } from "./text.ts";

/* Raise this when the reading changes: every month is indexed again. */
export const PARSER = 2;

export interface Message {
	/* Its place in the month's file, from 1: part of its ID here. */
	seq: number;
	/*
	 * Its page's number, as in 003124.html, or in Mailman 3 its hash;
	 * null if not known.
	 */
	page: string | null;
	/* When it was sent, in seconds since 1970. */
	sent: number;
	author: string;
	/* As the archive shows it: "name at example.org". */
	address: string;
	subject: string;
	msgid: string | null;
	/* The Message-ID of the message it answers. */
	parent: string | null;
	body: string;
}

export interface Entry {
	page: string;
	author: string;
	subject: string;
}

const NAMES = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];

/* 2008-07 as pipermail's 2008-July. */
export function pipermailMonth(month: string): string {
	return `${month.slice(0, 4)}-${NAMES[Number(month.slice(5)) - 1]}`;
}

/* The most characters of one message that are kept: D1's rows are 2 MB. */
export const MAX_MESSAGE = 400_000;

const SEPARATOR = new RegExp("^From \\S.* {2}(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) " +
    "(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) ([ 0-9][0-9]) " +
    "([0-9]{2}):([0-9]{2}):([0-9]{2}) ([0-9]{4})$");
const MONTHS = "JanFebMarAprMayJunJulAugSepOctNovDec";

/* The archive's own time for a message, in UTC, or null. */
function separator(line: string, re: RegExp): number | null {
	if (!line.startsWith("From ") || line.length > 500)
		return null;
	const m = re.exec(line);
	if (m === null)
		return null;
	return Date.UTC(Number(m[6]), MONTHS.indexOf(m[1]) / 3,
	    Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])) / 1000;
}

export function header(value: string): string {
	return clean(decodeWords(value)).replace(/\s+/g, " ").trim()
	    .slice(0, 1000);
}

/* The first or last <…> in a header. */
function ids(value: string | undefined, last: boolean): string | null {
	const all = (value ?? "").slice(0, 20000).match(/<[^<>\s]{1,400}>/g);
	if (all === null)
		return null;
	return all[last ? all.length - 1 : 0].slice(1, -1);
}

/* "fweimer at bfk.de (Florian Weimer)" as an address and a name. */
function from(value: string): { address: string; author: string } {
	const at = value.indexOf(" (");
	if (at < 0 || !value.trimEnd().endsWith(")"))
		return { address: header(value), author: header(value) };
	const address = header(value.slice(0, at));
	const author = header(value.trimEnd().slice(at + 2, -1));
	return { address, author: author === "" ? address : author };
}

type Headers = Map<string, string>;

/* What the two kinds of archive have differently in a message. */
type Read = (h: Headers, lines: string[], archived: number) =>
    { address: string; author: string; sent: number; body: string };

export function parseMonth(text: string): Message[] {
	return parseMbox(text, SEPARATOR, (h, lines, sent) =>
	    ({ ...from(h.get("from") ?? ""), sent, body: lines.join("\n") }));
}

/*
 * An mbox file, whose separators match re, and have a line after them that
 * begins with next.
 */
export function parseMbox(text: string, re: RegExp, read: Read,
    next = "From: "): Message[] {
	const lines = text.replace(/\r\n?/g, "\n").split("\n");
	const starts: { at: number; sent: number }[] = [];
	for (let i = 0; i + 1 < lines.length; i++) {
		/* A quoted separator in a body has no From: line after it. */
		if (!lines[i + 1].startsWith(next))
			continue;
		const sent = separator(lines[i], re);
		if (sent !== null)
			starts.push({ at: i, sent });
	}
	const out: Message[] = [];
	const seen = new Set<string>();
	starts.forEach((s, n) => {
		const end = n + 1 < starts.length ? starts[n + 1].at : lines.length;
		const h: Headers = new Map();
		let i = s.at + 1;
		let name = "";
		for (; i < end && lines[i] !== ""; i++) {
			const m = /^([A-Za-z-]{1,40}):[ \t]?(.*)$/.exec(lines[i]);
			if (/^[ \t]/.test(lines[i]) && name !== "")
				h.set(name, `${h.get(name)} ${lines[i].trim()}`);
			else if (m !== null) {
				name = m[1].toLowerCase();
				h.set(name, m[2]);
			}
		}
		const msgid = ids(h.get("message-id"), false);
		/* Some months hold a message twice; its page is there once. */
		if (msgid !== null) {
			if (seen.has(msgid))
				return;
			seen.add(msgid);
		}
		const r = read(h, lines.slice(i + 1, end), s.sent);
		let body = clean(r.body).trimEnd();
		if (body.length > MAX_MESSAGE)
			body = `${body.slice(0, MAX_MESSAGE)}\n\n[cut here: the ` +
			    "message is longer]";
		const parent = ids(h.get("in-reply-to"), false) ??
		    ids(h.get("references"), true) ??
		    /* tools/mailboxes.ts works this out where neither is there. */
		    ids(h.get("x-tieke-thread"), false);
		out.push({ seq: n + 1, page: null, sent: r.sent,
		    address: r.address, author: r.author,
		    subject: header(h.get("subject") ?? "") || "(no subject)",
		    msgid, parent: parent === msgid ? null : parent, body });
	});
	return out;
}

/* The messages in a month's date index, in the order it lists them. */
export function parseIndex(html: string): Entry[] {
	const out: Entry[] = [];
	for (const part of html.split(/<LI>/i).slice(1)) {
		const p = part.slice(0, 5000);
		const m = /^<A HREF="([0-9]{1,10})\.html">/i.exec(p);
		if (m === null)
			continue;
		const rest = p.slice(m[0].length);
		const a = rest.search(/<\/A>/i);
		const i = rest.search(/<I>/i);
		if (a < 0 || i < 0)
			continue;
		out.push({ page: m[1],
		    subject: header(entities(rest.slice(0, a))),
		    author: header(entities(rest.slice(i + 3)
			.split("<", 1)[0])) });
	}
	return out;
}

/* Letters and digits alone, so that odd encodings still compare equal. */
function key(author: string, subject: string): string {
	return `${author} ${subject}`.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/* The largest table that lining up may fill in. */
const MAX_TABLE = 9_000_000;

/*
 * Gives messages their pages' numbers. The text file is in the order in
 * which the index lists the messages, by date, or in the order of their
 * numbers. These are nearly always the same, but not where an archive
 * was put together from pieces, as PowerDNS's was. So it is lined up
 * with both, and the one that finds more pages is kept.
 */
export function addPages(ms: Message[], es: Entry[]): void {
	const listed = lineUp(ms, es);
	const numbered = lineUp(ms, [...es].sort((x, y) =>
	    Number(x.page) - Number(y.page)));
	const found = (p: (string | null)[]) => p.filter((x) => x !== null).length;
	const best = found(listed) > found(numbered) ? listed : numbered;
	ms.forEach((m, i) => { m.page = best[i]; });
}

/*
 * The page of each message, where both lists are in the same order. But
 * either may hold some that the other does not: the index is written as
 * mail arrives and the text file once a day. So this finds the longest
 * common subsequence by author and subject, and then fills in runs of
 * the same length between matches, where only the text differed. A
 * message that still has no match gets no number, rather than a guess.
 */
function lineUp(ms: Message[], es: Entry[]): (string | null)[] {
	const out: (string | null)[] = ms.map(() => null);
	const n = ms.length;
	const m = es.length;
	const w = m + 1;
	if ((n + 1) * w > MAX_TABLE)
		return out;
	const a = ms.map((x) => key(x.author, x.subject));
	const b = es.map((x) => key(x.author, x.subject));
	const t = new Uint16Array((n + 1) * w);
	for (let i = n - 1; i >= 0; i--)
		for (let j = m - 1; j >= 0; j--)
			t[i * w + j] = a[i] === b[j] ? t[(i + 1) * w + j + 1] + 1 :
			    Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
	const pairs: [number, number][] = [[-1, -1]];
	for (let i = 0, j = 0; i < n && j < m;) {
		if (a[i] === b[j])
			pairs.push([i++, j++]);
		else if (t[(i + 1) * w + j] >= t[i * w + j + 1])
			i++;
		else
			j++;
	}
	pairs.push([n, m]);
	/* One that the other list has elsewhere is out of order, not reworded. */
	const texts = new Set(a);
	const pages = new Set(b);
	for (let k = 1; k < pairs.length; k++) {
		const [i0, j0] = pairs[k - 1];
		const [i1, j1] = pairs[k];
		if (i1 - i0 === j1 - j0)
			for (let d = 1; d < i1 - i0; d++)
				if (!pages.has(a[i0 + d]) && !texts.has(b[j0 + d]))
					out[i0 + d] = es[j0 + d].page;
		if (i1 < n)
			out[i1] = es[j1].page;
	}
	return out;
}

/*
 * What a message says itself, for the index: its body less the lines it
 * quotes, so that a search finds who said a thing and not everyone who
 * answered it.
 */
export function ownWords(body: string): string {
	return body.split("\n").filter((l) => !/^\s{0,3}[>|]/.test(l)).join("\n")
	    .replace(/\n{3,}/g, "\n\n").trim();
}
