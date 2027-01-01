# tīeke

A remote [MCP](https://modelcontextprotocol.io) server that searches the
archives of DNS mailing lists for agents. RFCs say how the DNS should
work. The people who run it have spent decades telling each other how it
does, on mailing lists that agents seldom find. It runs on Cloudflare
Workers.

The tīeke, or saddleback, is a New Zealand bird. In Māori tradition it
guards ancient treasure. Here, the treasure is decades of old mail about
the DNS.

## What it does

| Tool | What |
|---|---|
| `dns_mail_search` | Messages found by words, `"phrases"`, `word*` and `-word` in their subjects and text, by author and by date, each with an extract and a link to the archive. Lines quoted from other messages are not searched, so a match is what its author wrote. |
| `dns_mail_read` | One message, by its link or its ID, with an outline of its thread; the whole thread, without what the messages quote from each other; or a list's month. |
| `dns_mail_lists` | The lists held, the dates each covers, and when its archive was last asked for news. |

It holds 23 lists:

- [dns-operations](https://lists.dns-oarc.net/pipermail/dns-operations/),
  DNS-OARC's public list for DNS operators, from February 2006;
- [as112-ops](https://lists.dns-oarc.net/pipermail/as112-ops/), for the
  operators of AS112's anycast DNS servers, from December 2006;
- [dns-wg](https://mailman.ripe.net/archives/list/dns-wg@ripe.net/), the
  RIPE DNS working group's list, from June 1992;
- [bind-users](https://lists.isc.org/pipermail/bind-users/), ISC's list
  for users of BIND 9, from 1999;
- [pdns-users](https://mailman.powerdns.com/pipermail/pdns-users/) and
  [dnsdist](https://mailman.powerdns.com/pipermail/dnsdist/), PowerDNS's
  lists for users of its software, from 2003 and 2015;
- [knot-dns-users](https://lists.nic.cz/hyperkitty/list/knot-dns-users@lists.nic.cz/)
  and
  [knot-resolver-users](https://lists.nic.cz/hyperkitty/list/knot-resolver-users@lists.nic.cz/),
  CZ.NIC's lists for users of its software, from 2011 and 2018;
- [dnsmasq-discuss](https://lists.thekelleys.org.uk/pipermail/dnsmasq-discuss/),
  for users and developers of dnsmasq, from October 2004;
- [getdns-users](https://lists.getdnsapi.net/pipermail/users/), for users
  of the getdns library and Stubby, from February 2014;
- [ksk-rollover](https://lists.icann.org/hyperkitty/list/ksk-rollover@icann.org/),
  ICANN's list about changing the root zone's key-signing key, from
  September 2014;
- [opendnssec-user](https://lists.nlnetlabs.nl/pipermail/opendnssec-user/),
  for users of OpenDNSSEC, at NLnet Labs, from July 2009;
- [unbound-users](https://lists.nlnetlabs.nl/pipermail/unbound-users/),
  [nsd-users](https://lists.nlnetlabs.nl/pipermail/nsd-users/),
  [ldns-users](https://lists.nlnetlabs.nl/pipermail/ldns-users/) and
  [dnssec-trigger](https://lists.nlnetlabs.nl/pipermail/dnssec-trigger/),
  NLnet Labs' lists for users of its software, from 2003 until they
  closed in 2026;
- and some that have ended:
  [bind-workers](https://lists.isc.org/pipermail/bind-workers/) (1999 to
  2022), [bind10-dev](https://lists.isc.org/pipermail/bind10-dev/) and
  [bind10-users](https://lists.isc.org/pipermail/bind10-users/) (2009 to
  2014) at ISC; [pdns-dev](https://mailman.powerdns.com/pipermail/pdns-dev/)
  (2003 to 2021) at PowerDNS; and
  [dsc](https://lists.dns-oarc.net/pipermail/dsc/) and
  [dnscap-users](https://lists.dns-oarc.net/pipermail/dnscap-users/) (2006
  to 2024) at DNS-OARC;
- [namedroppers](https://antiquery.org/pipermail/namedroppers/), where the
  DNS was designed and argued over, from March 1983 to July 2011, with some
  gaps. Randy Bush gave it to us as mailbox files, and its pages are our own
  ([docs/given.md](docs/given.md)).

Searches are answered from tīeke's own index and never reach the
archive's server. The design and its reasons are in
[docs/decisions/0002-design.md](docs/decisions/0002-design.md).

People can read all of these but RIPE's, search them and ask them questions
at [Antiquery](https://antiquery.org/), which is part of tīeke:
[docs/decisions/0009-pages-for-reading.md](docs/decisions/0009-pages-for-reading.md).

If you run a list, [antiquery.org/contribute](https://antiquery.org/contribute)
says how to have it here.

## The crawler

The copy is kept up to date by a crawler that makes at most one request
a minute to each server, does what robots.txt says, and says who it is.
https://tieke.mcp.strandkip.nl/crawler says what it fetches, how often,
and how to turn it away.

The messages belong to the people who wrote them. tīeke is not run by
those who run the lists. A message that is removed from its archive goes
from here too when its month is next checked, which can take a year for
an old one. To have one taken out sooner, ask as below;
[docs/removals.md](docs/removals.md) says how it is done.

## Using it

Add `https://tieke.mcp.strandkip.nl/mcp` as a custom connector in your
MCP client. In Claude that is under Customize, Connectors, Add custom
connector. There is no authentication.

The limits, per client address, are 120 requests and 30 searches a
minute. A JSON-RPC batch may hold 20 messages, and each counts as a
request. An IPv6 client is counted by its /64. Connectors in claude.ai
reach tīeke from Anthropic's addresses, so everyone using it from there
shares one allowance.

The front page, `/`, answers in plain text to programs and as a web page
to browsers.

## Problems and suggestions

If it doesn't seem to work, or you have an idea, open an
[issue](https://github.com/strandkip/tieke/issues) or a pull request. To
use e-mail instead, the [front page](https://tieke.mcp.strandkip.nl/#contact)
has the address.

## Privacy and retention

tīeke keeps nothing about its clients. It logs no requests, and Workers
Logs are turned off in `wrangler.jsonc`. For the limits, Cloudflare
counts each address's requests over a minute. It keeps the messages for as
long as the archive does, unless one is withheld on request. Cloudflare
keeps its usual request metrics for the account, which tīeke cannot
change.

## Building and testing

`make test` runs the tests with Node.js 22.13 or later and needs no
packages. They run the crawler against a made-up archive, and the index
on Node.js's own SQLite. `make fuzz` runs more rounds of the fuzzer.

The rest needs `npm ci` first, which installs wrangler and TypeScript:

    make check     # tests, type check, dry-run bundle
    make dev       # run it locally at http://localhost:8787/mcp

[docs/setup.md](docs/setup.md) describes how to deploy it. Every push to
`main` that passes the tests is deployed.

## Licence

ISC; see [LICENCE](LICENCE). The code was written mostly with an AI
model (Claude, by Anthropic), and it is not settled whether copyright
applies to such code. Where it does, these are the terms, and where it
does not, nothing restricts its use: the end of LICENCE says so. None of
this covers the messages, which are not in this repository.

Nor does it cover the Strandkip artwork in `public/` (`strandkip.svg`,
`favicon.svg`, `favicon-32.png`, `apple-touch-icon.png` and
`antiquery*`). That is all
rights reserved: see [LICENCE.artwork](LICENCE.artwork). Do not use it
without permission, and remove or replace it if you run tīeke yourself.
It is copied unchanged from strandkip/private, `graphics/`. The Poppins
fonts are subsets of the originals, under the SIL Open Font License in
`public/Poppins-OFL.txt`.

This repository follows the
[Strandkip conventions](https://github.com/strandkip/conventions),
except where [docs/decisions](docs/decisions/) says otherwise.
