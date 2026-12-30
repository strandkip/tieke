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

/* Where things are in each kind of archive. */

import { pipermailMonth } from "./pipermail.ts";
import { type Source, SOURCES } from "./sources.ts";

/* The month after 2026-12 is 2027-01. */
function after(month: string): string {
	const [y, m] = month.split("-").map(Number);
	return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/* The month that a list files this one's messages under. */
export function filedUnder(s: Pick<Source, "quarterly">, month: string):
    string {
	if (!s.quarterly)
		return month;
	const m = Number(month.slice(5));
	return `${month.slice(0, 5)}${String(m - (m - 1) % 3).padStart(2, "0")}`;
}

/* What pipermail calls a month, or a quarter: 2008-July, 2021q2. */
export function dirOf(s: Source, month: string): string {
	return s.quarterly ?
	    `${month.slice(0, 4)}q${Math.ceil(Number(month.slice(5)) / 3)}` :
	    pipermailMonth(month);
}

/* The file that holds a month's messages. */
export function textUrl(s: Source, month: string): string {
	if (s.kind !== "hyperkitty")
		return `${s.base}${dirOf(s, month)}.txt.gz`;
	const address = s.base.split("/").at(-2);
	return `${s.base}export/${address}-${month}.mbox.gz?` +
	    `start=${month}-01&end=${after(month)}-01`;
}

/* The page with the numbers of a month's messages, where there is one. */
export const indexUrl = (s: Source, month: string): string =>
    `${s.base}${dirOf(s, month)}/date.html`;

/* The archive's own page for a month, for people. */
export function monthUrl(s: Source, month: string): string {
	return s.kind === "hyperkitty" ?
	    `${s.base}${month.slice(0, 4)}/${Number(month.slice(5))}/` :
	    `${s.base}${dirOf(s, month)}/thread.html`;
}

export function pageUrl(s: Source, month: string, page: string): string {
	return s.kind === "hyperkitty" ? `${s.base}message/${page}/` :
	    `${s.base}${dirOf(s, month)}/${page}.html`;
}

/*
 * The list and the page that a message's link names, or null. A
 * pipermail link names its month too, as 2008-July, or its quarter.
 */
export function readLink(link: string):
    { source: Source; page: string; dir: string | null } | null {
	const v = link.replace(/^http:/, "https:").replace(/%40/, "@");
	const source = SOURCES.find((s) => v.startsWith(s.base));
	if (source === undefined)
		return null;
	const rest = v.slice(source.base.length);
	/* A thread's page has the message after its #, or is for its first. */
	if (source.kind === "hyperkitty") {
		const m = /^(?:message|thread)\/([A-Z2-7]{32})\/?(?:#([A-Z2-7]{32})?)?$/
		    .exec(rest);
		return m === null ? null :
		    { source, page: m[2] ?? m[1], dir: null };
	}
	const m = /^([0-9]{4}(?:-[A-Z][a-z]+|q[1-4]))\/([0-9]{1,10})\.html(?:#.*)?$/
	    .exec(rest);
	return m === null ? null : { source, page: m[2], dir: m[1] };
}
