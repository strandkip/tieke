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

/* The mailing lists held. Adding one takes a decision record. */

export interface Source {
	/* Part of every message's row number: never change or reuse one. */
	number: number;
	list: string;
	about: string;
	/* Its pipermail archive, with a final slash. */
	base: string;
	/* Its first month, YYYY-MM. */
	first: string;
}

export const SOURCES: Source[] = [
	{ number: 1, list: "dns-operations",
	    about: "DNS-OARC's public list for DNS operators",
	    base: "https://lists.dns-oarc.net/pipermail/dns-operations/",
	    first: "2006-02" },
	{ number: 2, list: "as112-ops",
	    about: "for operators of AS112's anycast DNS servers, at DNS-OARC",
	    base: "https://lists.dns-oarc.net/pipermail/as112-ops/",
	    first: "2006-12" },
];

export const sourceOf = (list: string): Source | undefined =>
    SOURCES.find((s) => s.list === list);
