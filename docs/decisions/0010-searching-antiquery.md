# 0010. Searching Antiquery

- **Status:** Accepted. Joe asked for "a bit more of a rich search
  experience across these lists than a simple text box labelled 'Search'"
  (30 December 2026)
- **Recorded:** 30 December 2026

## Decision

A search can be narrowed by list (any number of them), by author, by first
and last year, and to subjects alone. Its page shows:

- how many messages match in each list, whatever lists are chosen;
- a bar for each year, whatever years are chosen, which narrows to it;
- who wrote most of what was found, each leading to their messages;
- how many messages answer each one found.

When no message in any list has every word, it gives those that have some of
them, best first, and says so. People type questions, and a question's words
are seldom all in one message.

The front page has the box alone, and a link to the rest. Since
[0013](0013-collections.md), a search from there is narrowed by collection,
and one from a collection by list.

Antiquery has a gull of its own, a librarian, as its icon and on its front
page.

## Reason

Every part of a search is in its address, so it can be sent to someone, and
the back button works. It is a form and links, with no JavaScript, as the
rest is.

The counts take two more queries, over the messages that match and no
others. They are for people: `dns_mail_search` is as it was.
