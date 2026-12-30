# 0005. Lists on other servers

- **Status:** Accepted. Joe asked for the lists (30 December 2026)
- **Recorded:** 30 December 2026

## Decision

tīeke holds five more lists, all in pipermail archives:

| List | From | To |
|---|---|---|
| ISC's bind-users | January 1999 | now |
| NLnet Labs' unbound-users | November 2007 | September 2026 |
| NLnet Labs' nsd-users | July 2003 | April 2026 |
| NLnet Labs' ldns-users | May 2005 | January 2026 |
| NLnet Labs' dnssec-trigger | September 2011 | January 2026 |

The crawler makes at most one request a minute **to each server**, where
0002 had one a minute in all.

## Reason

These are where people ask how BIND, Unbound and NSD behave, and where
the people who write them answer. NLnet Labs has closed its lists and
moved to a forum, so their archives are finished; they are also the
kind of thing that goes missing when a server is retired.

The limit is there for the servers' sake. With several of them, one
request a minute in all does none of them any good, and would make the
newest lists wait days behind the oldest. No server sees more of us than
before.

## The servers

Looked at on 30 December 2026:

- **lists.nlnetlabs.nl** has no robots.txt (404).
- **lists.isc.org** answers 403 for robots.txt, to curl and to our own User-Agent
  alike, and 200 for the archive. RFC 9309, section 2.3.1.3, treats any 4xx as there being no rules,
  and so does the crawler. If ISC would rather we stayed away, `/crawler`
  says how to tell us, and a robots.txt that can be read will be obeyed.
- The month indexes on both say `noindex,follow`, as DNS-OARC's do, and are
  used only for page numbers (0002).

Three or four months of each list were read by hand, and every message found its page. The largest month there,
March 2001 with 1,658 messages, took under a tenth of a second to read.

## What changes in the crawler

- **Each server has its own pause**, so one that is in trouble, or that
  turns us away, does not stop the others. They are asked at the same time,
  so a slow one does not either.
- **A closed list has a last month** in `src/sources.ts`. Its past months are
  checked once a year for removals, like any others, but it is not asked
  for news each day.
- **A month for each server is indexed each run**, since that many can
  arrive.

Before May 1999, bind-users' archive has only six scattered months, from
December 1903 to January 1999, which look like wrong dates. The list is
taken from January 1999, and the five before that are left out.

NLnet Labs' four lists take about 27 hours to fetch, and bind-users about
11, once each.
