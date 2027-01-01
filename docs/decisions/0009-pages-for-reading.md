# 0009. Pages for people to read the archives in

- **Status:** Accepted. Joe asked for "a human-centric browsing view on the
  data", on a host name of its own, beginning with NLnet Labs' lists (30
  December 2026)
- **Recorded:** 30 December 2026

## Decision

tīeke's Worker also serves pages for reading archives in, on a host name
of their own, `READING_HOST` in `wrangler.jsonc`: a list's years and
months, a month's threads, a message with its thread, and a search. Only
lists marked `reading` in `src/sources.ts` are there, at first the five on
NLnet Labs' server.

They are called Antiquery, at antiquery.org: an antiquary's, for queries.
It is for mailing lists' archives and other archived writing about the DNS
(Joe, 30 December 2026). The front page has mailing lists under a heading
of their own, which leaves room for the rest.

They are unlisted at first: anyone who knows the address can read them, but
nothing links to them, and robots are told to keep out ("nobody knows it is
there until we tell them": Joe, 30 December 2026). They are announced, and
`READING_OPEN` becomes `yes`, only once whoever runs the lists has agreed.

They were opened to everybody, search engines included, later the same day:
NLnet Labs was happy with it, and Joe said to go ahead before all of its
lists had been copied. tīeke's page links to them. Only searches are closed
to robots, which could otherwise follow them for ever.

On 1 January 2027 Joe opened the other lists too, without asking their
owners first, and put the lists into collections
([0013](0013-collections.md)).

## Reason

NLnet Labs has moved its lists to a forum and
[keeps the old archives](https://nlnetlabs.nl/support/mailing-lists/) only
"until 2027". tīeke holds the messages, but an agent's tools are no use to a
person following an old link. If a list's owner would like its archive to
stay on the web, it can stay here.

Searching a list and linking to its archive is one thing. Publishing the
archive again is another, and wants the owner's agreement, though the
messages belong to those who wrote them. Something real to look at makes
that easier to ask for.

## How

- **The same Worker.** The messages are in its database, and the pages are
  a few queries each.
- **pipermail's own paths**, such as
  `/pipermail/unbound-users/2017-March/004685.html`, so that one redirect at
  the old server keeps every link to a message working. Its thread, date,
  subject and author indexes are there too.
- **Unlisted.** Every page says `noindex`, in a header and in the HTML, and
  is not cached. `READING_OPEN` set to `no` shuts them altogether, with a
  403. A lock, such as Cloudflare Access, was considered and left out as more
  to look after than it was worth.
- **What is in a message is hostile.** All of it is escaped, the
  Content-Security-Policy allows no script, and forged loops of replies are
  cut.
- **No JavaScript**, and nothing from anywhere else.

## What is missing

- **Attachments.** pipermail keeps them beside the messages, and the crawler
  does not fetch them. A link to one says so, and gives the address of the
  original.
- **The text files**, `2017-March.txt.gz`. They hold whatever has been
  withheld (`docs/removals.md`), so they are not served.
- **Addresses** are as the archive shows them, "name at example.org".

The mailbox files behind an archive have all but the last of these. If a
list's owner gives us them, they can take the place of what was crawled.
