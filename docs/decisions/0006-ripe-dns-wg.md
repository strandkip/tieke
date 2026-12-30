# 0006. RIPE's dns-wg, from Mailman 3

- **Status:** Accepted. Joe asked for the list, and decided to go ahead on
  the reading of RIPE NCC's terms below (30 December 2026)
- **Recorded:** 30 December 2026

## Decision

tīeke holds dns-wg, the list of the RIPE DNS working group, from its
archive at https://mailman.ripe.net/archives/list/dns-wg@ripe.net/.

## Reason

It has been going since June 1992, thirteen years longer than
dns-operations, and it is where European operators have talked about the
DNS for all of that time.

## RIPE NCC's terms, as we read them

The archive is under ripe.net, so the
[terms of service](https://www.ripe.net/about-us/legal/terms-of-service)
apply. Section 3.5 says that a user must not "re-package, download,
compile, re-distribute or re-Use any or all of the data contained on the
Website", "unless this is permitted as part of their Use of the Website".
We read that as letting us do what tīeke does, for these reasons:

- **Automated downloading is part of "Use".** The terms define it as to
  "access, query, browse, view, download or interact either directly or
  through the intermediation of automated means".
- **The archive offers the download.** Each list's page has buttons that
  export a month, or the whole archive, as an mbox, to anyone, without
  signing in. That is the only thing the crawler asks for. A download that
  the site offers is permitted as part of using it.
- **The messages are not RIPE NCC's.** The
  [copyright statement](https://www.ripe.net/legal/copyright-statement.html)
  leaves contributions to mailing lists out of the materials whose reuse
  needs permission: their copyright is their authors'. That is so of
  every list here, and is why answers link to the archive and name the
  author.
- **They are published to be read.** The
  [privacy statement](https://ripe.net/about-us/legal/ripe-ncc-privacy-statement/)
  says that messages, with their authors' names and addresses, are
  published in the archives to support an open and transparent process.
- **It is not for gain**, and searches here never reach RIPE NCC's server.

What RIPE NCC tells robots agrees with that:

- **www.ripe.net's robots.txt closes some mailing list archives and not
  this one.** It names three, `agm-nominations`,
  `members-discuss-unmoderated` and `ripe-list-unmoderated`, all under
  `/ripe/mail/archives/`, where the lists used to be. So robots.txt is
  where RIPE NCC says which archives robots should stay out of, and the
  working groups' are left open.
- **mailman.ripe.net's robots.txt answers 204**, a success with nothing in
  it, which by RFC 9309 closes nothing.
- **The archive's pages say `INDEX, FOLLOW`** to robots, the list's page and
  each message's.

This is a reading by people who are not lawyers, of terms that do not
mention mailing lists, and nobody at RIPE NCC has been asked. If they see
it differently, a line in robots.txt stops the crawler within the hour
(`/crawler`), an issue or a message reaches us, and the list can be taken
out. Look at the terms again if they change. They were read on 30 December
2026, in a copy five days old.

## Mailman 3

The archive is HyperKitty, not pipermail:

- **A month is one request.** The export takes a first and a last day, so
  there is no index to fetch, and the back archive takes about seven hours.
- **A message's page is addressed by a hash** of its Message-ID, SHA-1 in
  base32, so every message with an ID has its link. Checked against RIPE's
  pages and against the example in Mailman's documentation.
- **The export is made on request**, and says neither when it changed nor
  whether it has. So the current month is fetched whole each day, some
  tens of kilobytes, and each past month once a year.
- **A month with no mail is an empty file**, not a 404.
- **HyperKitty makes each message afresh**, with the text first and then
  what was attached. tīeke keeps the text and names the attachments.
- **Addresses are shown as "name at example.org"**, as pipermail does.
  HyperKitty's export has them whole, though its pages show only a sender's name.

A link to one of these messages does not say its month, so messages are
now found by list and page alone, with an index for it
(`migrations/0002_pages.sql`).

Read by hand on 30 December 2026: 94 messages from five spans between 1992
and 2026.
