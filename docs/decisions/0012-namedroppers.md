# 0012. namedroppers, from mailbox files

- **Status:** Accepted. Joe wanted "a complete historical namedroppers
  archive" that "we could also host and index" (30 December 2026)
- **Recorded:** 30 December 2026

## Decision

tīeke holds namedroppers, the list where the DNS was designed, from mailbox
files that Randy Bush sent. Joe thinks it fine to say so by name (30
December 2026). It has no public archive of its own to link to,
so its pages are on Antiquery (decision 0009), and links from tīeke go there.

It has about 29,000 messages, from 4 March 1983 to 27 July 2011.

## What is missing

- Anything before March 1983. The first message merges two sites' lists of
  subscribers, so there may have been little or nothing before it.
- The middle of November 1990 to the middle of July 1991, and October to
  December 1991.
- 2 October to the end of December 1999.
- What each message answers, from 1999 on: whatever kept this copy left out
  In-Reply-To and References.
- A few letters in some of the oldest messages, which are garbled.

The page of each message says that there are gaps.

## How

- **A tool, then the Worker.** The files are of three kinds: TOPS-20's, as
  SRI-NIC kept them; LISTSERV's, for early 1996; and Unix's. Some files hold
  years, and some months are in two. `tools/mailboxes.ts` makes one mbox for
  each month, in UTF-8, and the Worker reads only that. It is run once by
  hand, so the Worker need not carry code for mailboxes of 1983.
- **Put in R2 by hand** ([given.md](../given.md)), since the mail may not go
  through GitHub. Nobody's server is asked for anything.
- **Copies.** Some messages are there twice or more, chiefly in 1995. One
  with a Message-ID seen before, or from the same person at the same time
  with the same words, is left out.
- **Threads.** An answer that does not say what it answers is put under the
  first message with its subject, if that subject was in use in the ninety
  days before. It may not be what was answered, and the pages say that it
  was done by subject.
- **Dates.** When a message came is what files it under a month. Its own Date
  is shown, unless it is more than sixty days before that, or two after.
- **MIME.** Text is decoded and shown. HTML is shown as text where there is
  nothing plainer. Attachments are named, not held.
- **Pages** are numbered by month and place, as in
  `1983-March/1983030001.html`.

## Considered

- **Fetching the IETF's copy**, which has the months from April 2002. It is
  less than this has.
- **Reading the files in the Worker as they were given.** It would keep code
  in it for ever that is needed once.
