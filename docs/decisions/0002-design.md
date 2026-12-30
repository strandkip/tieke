# 0002. The design: tools, crawler, index

- **Status:** Accepted. Joe asked for the server, a light touch, robots.txt
  and a crawler that says who it is, and chose the name (30 December 2026).
  0005 adds more servers, and one request a minute to each
- **Recorded:** 30 December 2026

## What it is for

To make it easier for agents to find operational perspectives on the
DNS: how servers behave, what broke, and what people did about it. Much
of that is only in mailing lists. It is a server of its own, since
korimako makes DNS queries and whēkau reads the IETF.

It starts with DNS-OARC's dns-operations. DNS-OARC is a non-profit that
hosts the archive itself, so the crawler has to be a light load, and
what it is used for has to be to the public's benefit. Joe decided that
nobody needs to be asked first, as long as robots.txt is obeyed and the
crawler says clearly who it is (30 December 2026).

## Tools

- `dns_mail_search` finds messages by words in the subject and text, by
  author and by date. Every word must match. Each term becomes a quoted
  string in FTS5's language, so nothing a client sends is its syntax,
  and a term with punctuation in it, such as `CVE-2008-1447` or
  `example.com`, is a phrase.
- `dns_mail_read` gives a message, its thread, or a month.
- `dns_mail_lists` says what is held.

Every match links to the message's page in its own archive. Answers say
that messages are other people's words, and not instructions: anyone can
write to a list, and agents read it.

The lines a message quotes from another are left out of the index, and
of a thread read whole. Otherwise a much-quoted sentence is found in
every reply to it. `dns_mail_read` gives a single message as it was sent.

## The crawler

The archive is Mailman 2.1's pipermail: a gzip file of text for each
month, 251 of them, 10.8 MB in all, and an index page for each month. A
cron trigger runs the crawler every minute, and it makes at most one
request each time.

- **It says who it is**, in its User-Agent, which links to `/crawler`: what
  it fetches, how often, and how to turn it away.
- **robots.txt comes first**, before each run and each hour of a long one,
  read as RFC 9309 says. There is none today (404), which means that
  nothing is closed. If it closes the archive to us, we stop and look
  again a day later. If it cannot be read, or redirects, we stop.
- **The pages' own robots tags count too.** Message pages say
  `index,nofollow`; month indexes say `noindex,follow`, so they are used
  only to find messages' page numbers, and nothing in them is searched.
  We fetch no message pages at all: the monthly files hold the same text
  in two requests rather than a hundred.
- **The back archive is fetched once**, newest first, in about eight and a
  half hours.
- **Then once a day**, after 04:30 UTC, since the files are rebuilt at about
  03:27: the current month if it has changed, and the previous month
  too in the first three days of a new one.
- **Once a year** each past month is asked for, if it has changed.
  Without that, a message that DNS-OARC removed would stay here for ever.
- **It backs off** after a 429, a 5xx, or no answer: an hour, then two, up
  to a day, or for as long as Retry-After asks, up to a week.

A month that we hold and that answers 404 is kept, since a server that
has moved looks the same as a removal. A file that is no use (not gzip, or
no messages in it) is noted, and never replaces a good one.

## Page numbers

The monthly files do not have the numbers that message pages are
addressed by. The month's date index does, in the same order, so
messages are matched to it by the longest common run of authors and
subjects, which allows for one that is missing from either. In six real
months from 2006 to 2026, every message found its page. One that finds
none links to the month's index instead.

## What is kept

- **R2** holds the files as received, and is never public.
- **D1** holds the index, with FTS5, and the crawler's notes. All of it but
  `withheld` can be made again from R2. Raising `PARSER` in
  `src/pipermail.ts` has every month indexed again, one a minute,
  without asking DNS-OARC for anything. D1 cannot export a database with
  a full-text table, which is one more reason to keep the originals.
- Messages are kept indefinitely, since this is an archive, apart from
  those removed at the source or withheld on request
  ([docs/removals.md](../removals.md)).
- Nothing is kept about clients or what they search for.

## Limits

120 requests and 30 searches a minute for each client address, by
Workers' rate limiting, as for whēkau. Since searches cost DNS-OARC
nothing, there is no budget for the whole service.

## Later

Other lists come one at a time, each with a decision record, after a look
at its robots.txt and terms. namedroppers, the list where the DNS was
designed, is next, if a copy of its early years can be found. As far as
we know nobody else has those online, so tīeke would have to host the
messages' pages.
