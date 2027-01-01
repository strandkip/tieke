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
 * The mailing lists held, and the collections that they are in (decision
 * 0013). Adding a list takes a decision record.
 */

export interface Collection {
	/* Part of its page's address: never change one. */
	id: string;
	name: string;
	about: string;
}

/* In the order that Antiquery's front page has them. */
export const COLLECTIONS: Collection[] = [
	{ id: "operations", name: "DNS Operations",
	    about: "where the people who run the DNS compare notes" },
	{ id: "protocol-development", name: "Protocol Development",
	    about: "where the DNS was designed, and argued over" },
	{ id: "isc", name: "ISC",
	    about: "BIND 9, and BIND 10 while it lasted" },
	{ id: "nlnet-labs", name: "NLnet Labs",
	    about: "Unbound, NSD and the DNSSEC tools made alongside them" },
	{ id: "powerdns", name: "PowerDNS",
	    about: "its name servers, and its load balancer, dnsdist" },
	{ id: "cz-nic", name: "CZ.NIC",
	    about: "Knot DNS and Knot Resolver" },
	{ id: "other-software", name: "Other Software",
	    about: "DNS software from everybody else" },
];

export interface Source {
	/* Part of every message's row number: never change or reuse one. */
	number: number;
	list: string;
	about: string;
	/* The collection that it is in, by its id. */
	collection: string;
	/* Its archive, with a final slash. */
	base: string;
	/*
	 * Mailman 3's archive; or one that was given to us, whose `base` is
	 * then our own pages; without this, Mailman 2's pipermail.
	 */
	kind?: "hyperkitty" | "given";
	/* Who gave it to us, if they are to be thanked by name. */
	from?: string;
	/*
	 * Filed by the quarter, as pipermail can. Each goes by its first
	 * month here, so `first` and `last` must be such months.
	 */
	quarterly?: true;
	/* Its messages may be read here, by people (docs/decisions/0009). */
	reading?: true;
	/* Its first month, YYYY-MM. */
	first: string;
	/* Its last, if it has closed: it is not asked for news any more. */
	last?: string;
}

export const SOURCES: Source[] = [
	{ number: 1, list: "dns-operations",
	    collection: "operations",
	    about: "DNS-OARC's public list for DNS operators",
	    base: "https://lists.dns-oarc.net/pipermail/dns-operations/",
	    reading: true,
	    first: "2006-02" },
	{ number: 2, list: "as112-ops",
	    collection: "operations",
	    about: "for operators of AS112's anycast DNS servers, at DNS-OARC",
	    base: "https://lists.dns-oarc.net/pipermail/as112-ops/",
	    reading: true,
	    first: "2006-12" },
	/* A few messages with impossible dates are filed before 1999. */
	{ number: 3, list: "bind-users",
	    collection: "isc",
	    about: "ISC's list for users of BIND 9",
	    base: "https://lists.isc.org/pipermail/bind-users/",
	    reading: true,
	    first: "1999-01" },
	{ number: 4, list: "unbound-users",
	    collection: "nlnet-labs",
	    about: "NLnet Labs' list for users of Unbound, closed in 2026",
	    base: "https://lists.nlnetlabs.nl/pipermail/unbound-users/",
	    reading: true,
	    first: "2007-11", last: "2026-09" },
	{ number: 5, list: "nsd-users",
	    collection: "nlnet-labs",
	    about: "NLnet Labs' list for users of NSD, closed in 2026",
	    base: "https://lists.nlnetlabs.nl/pipermail/nsd-users/",
	    reading: true,
	    first: "2003-07", last: "2026-04" },
	{ number: 6, list: "ldns-users",
	    collection: "nlnet-labs",
	    about: "NLnet Labs' list for users of ldns, closed in 2026",
	    base: "https://lists.nlnetlabs.nl/pipermail/ldns-users/",
	    reading: true,
	    first: "2005-05", last: "2026-01" },
	{ number: 7, list: "dnssec-trigger",
	    collection: "nlnet-labs",
	    about: "NLnet Labs' list for users of dnssec-trigger, closed in 2026",
	    base: "https://lists.nlnetlabs.nl/pipermail/dnssec-trigger/",
	    reading: true,
	    first: "2011-09", last: "2026-01" },
	{ number: 8, list: "dns-wg", kind: "hyperkitty",
	    collection: "operations",
	    about: "the RIPE DNS working group's list",
	    base: "https://mailman.ripe.net/archives/list/dns-wg@ripe.net/",
	    first: "1992-06" },
	{ number: 9, list: "pdns-users",
	    collection: "powerdns",
	    about: "PowerDNS's list for users of its name servers",
	    base: "https://mailman.powerdns.com/pipermail/pdns-users/",
	    reading: true,
	    first: "2003-02" },
	{ number: 10, list: "dnsdist",
	    collection: "powerdns",
	    about: "PowerDNS's list about its load balancer, dnsdist",
	    base: "https://mailman.powerdns.com/pipermail/dnsdist/",
	    reading: true,
	    first: "2015-08" },
	{ number: 11, list: "knot-dns-users", kind: "hyperkitty",
	    collection: "cz-nic",
	    about: "CZ.NIC's list for users of Knot DNS",
	    base: "https://lists.nic.cz/hyperkitty/list/" +
	    "knot-dns-users@lists.nic.cz/",
	    reading: true,
	    first: "2011-11" },
	{ number: 12, list: "opendnssec-user",
	    collection: "nlnet-labs",
	    about: "for users of OpenDNSSEC, at NLnet Labs",
	    base: "https://lists.nlnetlabs.nl/pipermail/opendnssec-user/",
	    reading: true,
	    first: "2009-07" },
	{ number: 13, list: "knot-resolver-users", kind: "hyperkitty",
	    collection: "cz-nic",
	    about: "CZ.NIC's list for users of Knot Resolver",
	    base: "https://lists.nic.cz/hyperkitty/list/" +
	    "knot-resolver-users@lists.nic.cz/",
	    reading: true,
	    first: "2018-01" },
	{ number: 14, list: "ksk-rollover", kind: "hyperkitty",
	    collection: "operations",
	    about: "ICANN's list about changing the root zone's key-signing key",
	    base: "https://lists.icann.org/hyperkitty/list/" +
	    "ksk-rollover@icann.org/",
	    reading: true,
	    first: "2014-09" },
	{ number: 15, list: "dnsmasq-discuss", quarterly: true,
	    collection: "other-software",
	    about: "for users and developers of dnsmasq, DHCP included",
	    base: "https://lists.thekelleys.org.uk/pipermail/dnsmasq-discuss/",
	    reading: true,
	    first: "2004-10" },
	{ number: 16, list: "bind-workers",
	    collection: "isc",
	    about: "ISC's list for people working on BIND, until 2022",
	    base: "https://lists.isc.org/pipermail/bind-workers/",
	    reading: true,
	    first: "1999-06", last: "2022-02" },
	{ number: 17, list: "pdns-dev",
	    collection: "powerdns",
	    about: "PowerDNS's list for its developers, until 2021",
	    base: "https://mailman.powerdns.com/pipermail/pdns-dev/",
	    reading: true,
	    first: "2003-02", last: "2021-09" },
	{ number: 18, list: "dsc",
	    collection: "other-software",
	    about: "about the DNS Statistics Collector, at DNS-OARC, until 2024",
	    base: "https://lists.dns-oarc.net/pipermail/dsc/",
	    reading: true,
	    first: "2006-07", last: "2024-09" },
	{ number: 19, list: "dnscap-users",
	    collection: "other-software",
	    about: "for users of dnscap, at DNS-OARC, until 2024",
	    base: "https://lists.dns-oarc.net/pipermail/dnscap-users/",
	    reading: true,
	    first: "2015-04", last: "2024-09" },
	{ number: 20, list: "bind10-dev",
	    collection: "isc",
	    about: "ISC's list for developers of BIND 10, until 2014",
	    base: "https://lists.isc.org/pipermail/bind10-dev/",
	    reading: true,
	    first: "2009-05", last: "2014-05" },
	{ number: 21, list: "bind10-users",
	    collection: "isc",
	    about: "ISC's list for users of BIND 10, until 2014",
	    base: "https://lists.isc.org/pipermail/bind10-users/",
	    reading: true,
	    first: "2010-03", last: "2014-05" },
	/* The list is called just "users" there. */
	{ number: 22, list: "getdns-users",
	    collection: "other-software",
	    about: "for users of the getdns library and Stubby",
	    base: "https://lists.getdnsapi.net/pipermail/users/",
	    reading: true,
	    first: "2014-02" },
	/* Decision 0012. */
	{ number: 23, list: "namedroppers", kind: "given", from: "Randy Bush",
	    collection: "protocol-development",
	    about: "where the DNS was designed and argued over, from 1983 " +
	    "until 2011",
	    base: "https://antiquery.org/pipermail/namedroppers/",
	    reading: true,
	    first: "1983-03", last: "2011-07" },
];

/* The lists that are fetched from somebody's server. */
export const CRAWLED = SOURCES.filter((s) => s.kind !== "given");

export const originOf = (s: Source): string => new URL(s.base).origin;

export const sourceOf = (list: string): Source | undefined =>
    SOURCES.find((s) => s.list === list);
