# 0014. Contributing lists

- **Status:** Accepted. Joe proposed it (1 January 2027)
- **Recorded:** 1 January 2027

## Decision

Antiquery has a page, `/contribute`, for people who run mailing lists: what
their list gets by being here, and how to bring it. Every page links to it.
It promises nothing that does not exist.

Those who want to send us their messages will be able to, over HTTPS with a
token. This is agreed in outline and not built:

- **A token is good for one list.** With it, a server sends messages as they
  come, or whole mailbox files. The same message sent twice is kept once.
- **A shell script is first.** It sends whatever has been added to a mailbox
  file since it last ran, from cron. It is for Mailman 2, which usually keeps
  each list's mail in such a file, and it is the way to import old files too,
  in place of putting them in R2 by hand ([given.md](../given.md)).
- **A plugin for Mailman 3 is second,** once somebody would use it. Its
  archivers are plugins already.

- **The same token takes messages out.** A list's manager gives a message's
  link or Message-ID, and it is withheld, as [removals.md](../removals.md)
  does by hand, or put back. It reaches our copy of their own list and
  nothing else: not their archive, nor replies that quote the message (Joe).

The script is to be written when there are files to send: NLnet Labs may have
some.

## Considered

- **Subscribing to lists, and receiving posts by e-mail.** Posts would come
  within a minute. But Cloudflare refuses mail that fails its sender's DMARC
  policy, a list's software unsubscribes addresses that refuse mail, and only
  the archive would show that it had. Fetching the archives once a day is
  steadier (Joe).
- **Mailman 2's setting for an outside archiver.** For public lists it takes
  the place of Mailman's own archive, which their owners will want to keep.
