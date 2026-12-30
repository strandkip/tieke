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
 * The page about the crawler, which its User-Agent links to: for whoever
 * runs a server that it visits. What it says must stay true of
 * src/crawl.ts.
 */

import { userAgent } from "./crawl.ts";
import { esc, ISSUES, shell } from "./page.ts";
import { TOKEN } from "./robots.ts";
import { CRAWLED } from "./sources.ts";

const RULES = [
	"It makes at most one request a minute to each server.",
	"It reads robots.txt before each run, and again each hour of a long " +
	    "one, and does what it says (RFC 9309). A robots.txt that " +
	    "redirects is followed on the same server, a step a minute. If " +
	    "it cannot be read, or is on another server, the crawler stops.",
	"It fetches each past month's messages once, as one file (a " +
	    "quarter's, where an archive is filed so), and for a " +
	    "Mailman 2 archive the month's date index. Once a year it asks " +
	    "for the file again, if it has changed, so that messages removed " +
	    "from the archive are removed here too. A Mailman 3 server does " +
	    "not say whether it has, so from there it is fetched again.",
	"It asks for the current month's file once a day, unless the list " +
	    "has closed, and for the " +
	    "previous month's in the first three days of a month, again " +
	    "only if it has changed, where the server can say so. For an " +
	    "archive filed by the quarter, read quarter for month.",
	"If the server answers 429 or 5xx, or not at all, it waits an hour, " +
	    "then two, up to a day, or as long as Retry-After asks.",
	"Searches are answered from our own copy, and never reach the " +
	    "archive's server.",
];

const STOP = ["User-agent: " + TOKEN, "Disallow: /"];

export function crawlerText(version: string, host: string): string {
	return `tīeke's crawler

tīeke searches the archives of DNS mailing lists for AI agents and the
people they work for: https://${host}/. To do that without
troubling the archives' servers, it keeps a copy. The crawler that
fetches it calls itself

  ${userAgent(version)}

It fetches from:
${CRAWLED.map((s) => `  ${s.base}`).join("\n")}

${RULES.map((r) => `- ${r}`).join("\n")}

To turn it away, put this in robots.txt:

${STOP.map((l) => `  ${l}`).join("\n")}

To have a message taken out of the copy here, or to ask anything else,
open an issue at ${ISSUES}.
`;
}

export function crawlerHtml(version: string, _host: string): string {
	return shell("tīeke's crawler", "What tīeke's crawler fetches, how " +
	    "often, and how to turn it away.", "The crawler", version, `
<h2>What it is for</h2>
<p><a href="/">tīeke</a> searches the archives of DNS mailing lists for AI
agents and the people they work for. To do that without troubling the
archives' servers, it keeps a copy. The crawler that fetches it calls
itself:</p>
<code class="endpoint">${esc(userAgent(version))}</code>

<h2>What it does</h2>
<p>It fetches from ${CRAWLED.map((s) => `<a href="${esc(s.base)}">` +
    `${esc(s.base)}</a>`).join(", ")}.</p>
<ul>
${RULES.map((r) => `<li>${esc(r)}</li>`).join("\n")}
</ul>

<h2>Turning it away</h2>
<p>Put this in robots.txt:</p>
<code class="endpoint">${STOP.map(esc).join("<br>")}</code>

<h2>Anything else</h2>
<p>To have a message taken out of the copy here, or to ask anything else,
open an <a href="${ISSUES}">issue</a>.</p>
`);
}
