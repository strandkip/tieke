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
	/* Its archive, with a final slash. */
	base: string;
	/* Mailman 3's archive; without this, Mailman 2's pipermail. */
	kind?: "hyperkitty";
	/* Its first month, YYYY-MM. */
	first: string;
	/* Its last, if it has closed: it is not asked for news any more. */
	last?: string;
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
	/* A few messages with impossible dates are filed before 1999. */
	{ number: 3, list: "bind-users",
	    about: "ISC's list for users of BIND 9",
	    base: "https://lists.isc.org/pipermail/bind-users/",
	    first: "1999-01" },
	{ number: 4, list: "unbound-users",
	    about: "NLnet Labs' list for users of Unbound, closed in 2026",
	    base: "https://lists.nlnetlabs.nl/pipermail/unbound-users/",
	    first: "2007-11", last: "2026-09" },
	{ number: 5, list: "nsd-users",
	    about: "NLnet Labs' list for users of NSD, closed in 2026",
	    base: "https://lists.nlnetlabs.nl/pipermail/nsd-users/",
	    first: "2003-07", last: "2026-04" },
	{ number: 6, list: "ldns-users",
	    about: "NLnet Labs' list for users of ldns, closed in 2026",
	    base: "https://lists.nlnetlabs.nl/pipermail/ldns-users/",
	    first: "2005-05", last: "2026-01" },
	{ number: 7, list: "dnssec-trigger",
	    about: "NLnet Labs' list for users of dnssec-trigger, closed in 2026",
	    base: "https://lists.nlnetlabs.nl/pipermail/dnssec-trigger/",
	    first: "2011-09", last: "2026-01" },
	{ number: 8, list: "dns-wg", kind: "hyperkitty",
	    about: "the RIPE DNS working group's list",
	    base: "https://mailman.ripe.net/archives/list/dns-wg@ripe.net/",
	    first: "1992-06" },
	{ number: 9, list: "pdns-users",
	    about: "PowerDNS's list for users of its name servers",
	    base: "https://mailman.powerdns.com/pipermail/pdns-users/",
	    first: "2003-02" },
	{ number: 10, list: "dnsdist",
	    about: "PowerDNS's list about its load balancer, dnsdist",
	    base: "https://mailman.powerdns.com/pipermail/dnsdist/",
	    first: "2015-08" },
	{ number: 11, list: "knot-dns-users", kind: "hyperkitty",
	    about: "CZ.NIC's list for users of Knot DNS",
	    base: "https://lists.nic.cz/hyperkitty/list/" +
	    "knot-dns-users@lists.nic.cz/",
	    first: "2011-11" },
	{ number: 12, list: "opendnssec-user",
	    about: "for users of OpenDNSSEC, at NLnet Labs",
	    base: "https://lists.nlnetlabs.nl/pipermail/opendnssec-user/",
	    first: "2009-07" },
];

export const originOf = (s: Source): string => new URL(s.base).origin;

export const sourceOf = (list: string): Source | undefined =>
    SOURCES.find((s) => s.list === list);
