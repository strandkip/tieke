# 0011. Asking the archives questions

- **Status:** Proposed. Joe suggested Workers AI, "to allow someone to ask
  general questions and have them answered by an agent with reference to the
  lists", and chose fifty questions a day (30 December 2026)
- **Recorded:** 30 December 2026

## Decision

Antiquery's search box has a second button, Ask. A model run by Workers AI,
`@cf/openai/gpt-oss-120b`, answers from the messages:

1. It turns the question into up to four searches.
2. We run them on the ordinary index, and take the twelve messages that come
   highest in them.
3. It reads those, up to 2,000 characters of each, without what they quote,
   and answers, citing each by number.

The page shows the answer, with each citation a link to its message, and then
every message that was read.

## What keeps it honest

- An answer that cites none of the messages it was given is not shown, nor is
  one that says they do not answer the question. The page says that the lists
  do not seem to answer it.
- The page says that a model wrote it, and that it can be wrong.
- Messages are hostile, and can hold instructions to a model. It is told to
  ignore them, which is no guarantee; so it has no tools, sees nothing that
  is not public, and what it writes is escaped as plain text, in which only
  a citation of a message we gave it becomes a link.

## What it costs

A question is about 7,000 tokens in and at most 2,400 out: well under a cent,
at $0.35 and $0.75 a million (30 December 2026). Three limits hold it there:

- `ASKS_PER_DAY` in `wrangler.jsonc`, 50, for everybody together, counted in
  D1. If every one is used, that is a few dollars a month. `0` turns
  questions off.
- Five a minute for each client address.
- A form sent from another site is refused, so that no other page can spend
  the day's questions. The pages' Referrer-Policy is `same-origin` for this:
  with `no-referrer`, a browser does not say where a form came from.

One person can use up a day. Stopping that would mean keeping addresses,
which we do not.

## What is kept

Nothing but the day and how many questions there have been. Cloudflare
[says](https://developers.cloudflare.com/workers-ai/platform/data-usage/) that
it keeps neither questions nor answers once a request is done, and trains no
model on them. An error is reported without its reason, which could quote the
question.

## Considered

- **Searching by meaning**, with embeddings and Vectorize. It would find
  messages that use other words. It is another copy of the archives to keep
  in step, so it waits until keywords are seen to miss things.
- **A question in the address**, so that an answer could be sent to someone.
  Robots follow addresses, and each visit would cost a question.
