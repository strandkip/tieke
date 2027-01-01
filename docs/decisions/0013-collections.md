# 0013. Collections, and more lists to read

- **Status:** Accepted. Joe asked for collections, and chose to show every
  list but RIPE's (1 January 2027)
- **Recorded:** 1 January 2027

## Decision

Every list is in one collection. Antiquery's front page has a card for each
collection: its name, its busiest lists, its years, how many messages it has
and how many came each year. The card leads to the collection's page, which
has the cards of its lists.

| Collection | Lists |
| --- | --- |
| DNS Operations | dns-operations, as112-ops, ksk-rollover, dns-wg (not shown) |
| Protocol Development | namedroppers |
| ISC | bind-users, bind-workers, bind10-dev, bind10-users |
| NLnet Labs | unbound-users, nsd-users, ldns-users, dnssec-trigger, opendnssec-user |
| PowerDNS | pdns-users, dnsdist, pdns-dev |
| CZ.NIC | knot-dns-users, knot-resolver-users |
| Other Software | dnsmasq-discuss, dsc, dnscap-users, getdns-users |

A search from the front page looks in everything, and can be narrowed to some
collections. One from a collection's page looks in that collection, and can
be narrowed to some of its lists. Questions follow the same rule.

What is ticked is where it looks (Joe). The boxes are all ticked to begin with,
and with none ticked the page says so, and neither searches nor asks. They
were once all clear to begin with, which meant everywhere, and misled.

Of Find and Ask, the one that was pressed to get a page is filled in on it, even
if it was pressed with nothing to find. On a page that neither gave, such as the
search page reached by a link, both are plain (Joe).

Protocol Development is not called "IETF": lists from elsewhere belong in it
too (Joe).

Antiquery's front page links to tīeke's, as the search interface for agents.
Tīeke's page links back near its top, and says how to add it to some clients.

## Which lists can be read

All but dns-wg. Decision 0009 would have had each list's owner asked first.
Joe decided not to wait for that, for lists that their owners publish to
everybody already. dns-wg stays out because RIPE NCC's terms say not to
re-distribute what is on its site (decision 0006); searching it from tīeke
goes on as before.

An owner who would rather not have a copy here can say so, as the foot of
every page explains, and taking a list down is one line in `src/sources.ts`.

- **Each message links to the original** in its list's own archive.
- **Addresses are shown only where the archive shows them.** HyperKitty's
  pages give a sender's name alone, though its exports have the address, so
  messages from there are shown without it.

## How

- `COLLECTIONS` in `src/sources.ts` has their names and their order on the
  front page. One with nothing in it to read is not shown.
- A collection's page is `/collection/ID/`. Lists and messages keep the
  addresses they had.
- A search has `collection=ID`, any number of them, or `within=ID` and
  `list=NAME`. The two are kept apart so that a search begun from a
  collection offers its lists, and one begun from the front page goes on
  offering collections. If an address has both, `within` is what counts, and
  one that names no collection shown is ignored. Addresses from before, with `list=` alone, still
  work.
- An address that names no collection or list looks everywhere, as the front
  page's search does. The form adds `chosen=1`, since a browser sends nothing
  for a box that is clear.
