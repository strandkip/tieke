# 0007. PowerDNS's, Knot DNS's and OpenDNSSEC's lists

- **Status:** Accepted. Joe asked for PowerDNS's and Knot DNS's lists, and
  for others about operations and implementation (30 December 2026)
- **Recorded:** 30 December 2026

## Decision

tīeke also holds:

| List | Archive | From |
|---|---|---|
| pdns-users | https://mailman.powerdns.com/pipermail/pdns-users/ | February 2003 |
| dnsdist | https://mailman.powerdns.com/pipermail/dnsdist/ | August 2015 |
| knot-dns-users | https://lists.nic.cz/hyperkitty/list/knot-dns-users@lists.nic.cz/ | November 2011 |
| opendnssec-user | https://lists.nlnetlabs.nl/pipermail/opendnssec-user/ | July 2009 |

A robots.txt that redirects is followed, on the same server only, up to
five times.

## Reason

With the lists for BIND, Unbound and NSD, these cover most of the open
source name servers in wide use, and signing in production.

**opendnssec-user is wanted soon.** NLnet Labs
[says](https://nlnetlabs.nl/support/mailing-lists/) that its old lists
are "available for archival purposes until 2027". That page does not name
opendnssec-user, but it is on the same server. When an archive goes, what
tīeke holds of it stays, but its links to the messages will lead nowhere.

## What the servers tell robots

Read on 30 December 2026:

- **mailman.powerdns.com** redirects robots.txt to its page of lists,
  which is HTML and has no rules in it. Until now the crawler stopped at
  any redirect. RFC 9309, section 2.3.1.2, says that a crawler should
  follow at least five, so now it does. Each step is a request, so it
  takes a minute like any other. A redirect to another server still stops
  the crawler: RFC 9309 would allow it, but we take only a server's own
  word about itself. Nothing else that redirects is followed.
- **lists.nic.cz** has no robots.txt (404), and the list's page says
  `INDEX, FOLLOW`.
- **lists.nlnetlabs.nl** has none either (decision 0005).

## Pages in another order

A pipermail text file does not name its messages' pages, so tīeke lines it
up with the month's date index. It had taken both to be in the order of
the pages' numbers. In some of PowerDNS's months they are not: the text
file and the index are both in order of date, and the numbers are not. In
March 2012, 18 of 66 messages would have had no link. Elsewhere, as in
bind-users for July 2008, the text file does follow the numbers and the
index lists them otherwise. So both orders are tried, and the one that
finds more pages is kept. Of 2,992 messages in 26 sampled months from
PowerDNS, ISC, NLnet Labs and DNS-OARC, one has no link. A message that
is out of place in both orders gets none, rather than another's.
