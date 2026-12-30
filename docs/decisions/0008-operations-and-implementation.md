# 0008. More lists about operations and implementation

- **Status:** Accepted. Joe asked for suggestions, to "concentrate on
  operations and implementation, not standards or policy", and for
  ksk-rollover (30 December 2026)
- **Recorded:** 30 December 2026

## Decision

tīeke also holds:

| List | At | Months |
|---|---|---|
| knot-resolver-users | lists.nic.cz | January 2018 on |
| ksk-rollover | lists.icann.org | September 2014 on |
| dnsmasq-discuss | lists.thekelleys.org.uk | October 2004 on |
| getdns-users | lists.getdnsapi.net | February 2014 on |
| bind-workers | lists.isc.org | June 1999 to February 2022 |
| bind10-dev | lists.isc.org | May 2009 to May 2014 |
| bind10-users | lists.isc.org | March 2010 to May 2014 |
| pdns-dev | mailman.powerdns.com | February 2003 to September 2021 |
| dsc | lists.dns-oarc.net | July 2006 to September 2024 |
| dnscap-users | lists.dns-oarc.net | April 2015 to September 2024 |

## Reason

Users' lists say what goes wrong, and developers' lists why. The seven
that are finished or nearly so cost their servers little and will not
change. ksk-rollover is partly about policy, but it is also where the
people changing the root zone's key and the people running resolvers
talked while it was done.

getdns-users is called only `users` on its own server. Its messages are
known here by the longer name.

## Filed by the quarter

dnsmasq-discuss has a file for each quarter, `2021q2.txt.gz`, not each
month. tīeke keeps a quarter under its first month, and a request for any
month of it gives all three. The quarter before is asked for again in the
first three days of a quarter, as the month before is elsewhere. The
second quarter of 2021 is the largest file: 315 messages, 1.3 MB of text.

## What the servers tell robots

Read on 30 December 2026:

- **lists.thekelleys.org.uk** answers 403 for robots.txt, and serves the
  archive. As for lists.isc.org (decision 0005), that is no rules, by RFC
  9309, section 2.3.1.3.
- **lists.icann.org** and **lists.getdnsapi.net** have none (404).
- The pages of ksk-rollover and knot-resolver-users say `INDEX, FOLLOW`.
- The other servers are as decisions 0002, 0005 and 0007 say.

One month was read from each pipermail list, and two from some: 590
messages, each of which found its page.

## Left out

- **dane-users**, at list.sys4.de, about running DANE for mail. The
  server does not send its intermediate certificate, so a client that
  checks certificates strictly cannot connect. Try again if that changes.
- **yadifa-users**. The list existed, but no archive of it was found.
