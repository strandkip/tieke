/*
 * Copyright (c) 2026 Joe Abley
 *
 * Permission to use, copy, modify, and distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 *
 * Where any part of this software is not protected by copyright, the
 * author claims no rights in it, and anyone may use, copy, modify and
 * distribute it for any purpose without restriction. The disclaimer
 * above applies to it too.
 */

/*
 * The service's limits, in one place for the front page and the error
 * messages. The first two are enforced by the rate limiting bindings in
 * wrangler.jsonc, which Cloudflare fixes at deploy time;
 * test/app.test.ts checks that they agree.
 */

/* Requests to /mcp per client address, per minute (LIMITER). */
export const REQUESTS_PER_MINUTE = 120;

/* dns_mail_search calls per client, per minute (SEARCH_LIMITER). */
export const SEARCHES_PER_MINUTE = 30;

/*
 * Questions put to the model (src/ask.ts): per client, per minute
 * (ASK_LIMITER), and how many messages it reads for one, and how much of
 * each. ASKS_PER_DAY, in wrangler.jsonc, is for everybody together.
 */
export const ASKS_PER_MINUTE = 5;
export const ASK_MESSAGES = 12;
export const ASK_TEXT = 2000;
/* The largest form with a question in it. */
export const MAX_ASK = 8 * 1024;

/* Messages in one JSON-RPC batch; each counts as a request. */
export const BATCH_MAX = 20;

/* The largest request body: a search is short. */
export const MAX_BODY = 64 * 1024;

/* A search's words: how many, and how many characters in all. */
export const MAX_TERMS = 16;
export const MAX_QUERY = 400;

/* Matches in one answer, and how deep a search may be read. */
export const MATCHES = 20;
export const MAX_MATCHES = 50;
export const MAX_DEPTH = 1000;

/* Characters in one answer, by default and at most. */
export const PAGE_LENGTH = 40_000;
export const MAX_PAGE_LENGTH = 200_000;
