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
 * The front page, as text for programs and as HTML for people. The HTML
 * is static and self-contained but for its artwork and fonts, and there
 * is no script. Workers serves the Strandkip icon, the favicons and
 * Poppins from public/ as static assets. The artwork is Joe Abley's,
 * all rights reserved (LICENCE.artwork), not ISC.
 *
 * The layout follows korimako's and whēkau's, so that Strandkip's MCP
 * servers look alike to people: keep them in step.
 */

import { REQUESTS_PER_MINUTE, SEARCHES_PER_MINUTE } from "./limits.ts";
import { SOURCES } from "./sources.ts";

const SOURCE = "https://github.com/strandkip/tieke";
export const ISSUES = `${SOURCE}/issues`;
/* Where Joe asked for problems and suggestions to go (29 November 2026). */
export const CONTACT = "jabley@strandkip.nl";

const TOOLS: [string, string][] = [
	["dns_mail_search", "messages found by words or phrases in their " +
	    "subjects and text, by author and by date, each with an extract " +
	    "and a link to the archive"],
	["dns_mail_read", "one message, its whole thread, or a list's month"],
	["dns_mail_lists", "the lists held, and the dates each covers"],
];

/*
 * Strandkip's MCP servers, listed on each one's front page in place
 * of a central index. Keep this list the same in each of them.
 */
export const SERVERS: { name: string; host: string; about: string }[] = [
	{ name: "korimako", host: "korimako.mcp.strandkip.nl",
	    about: "DNS for agents: queries like dig, and delegation audits" },
	{ name: "whēkau", host: "whekau.mcp.strandkip.nl",
	    about: "the IETF and IANA, for agents" },
	{ name: "tīeke", host: "tieke.mcp.strandkip.nl",
	    about: "DNS mailing lists, for agents" },
];

export const esc = (s: string) => s.replace(/&/g, "&amp;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const sentence = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

/* This server's own page, for the pages for people to link to. */
export const TIEKE = "https://tieke.mcp.strandkip.nl/";
/* The pages for people: src/reading.ts. */
const ANTIQUERY = "https://antiquery.org/";

/* How to add it, as each one's documentation has it (1 January 2027). */
const CONNECT = (host: string): [string, string][] => [
	["Claude", "Customize, Connectors, Add custom connector, then the URL"],
	["Claude Code", "claude mcp add --transport http tieke " +
	    `https://${host}/mcp`],
	["ChatGPT", "on the web, Plugins, the plus button, Add custom MCP " +
	    "server, then the URL"],
];

const LIMITS = `${REQUESTS_PER_MINUTE} requests and ${SEARCHES_PER_MINUTE} ` +
    "searches a minute, per client address (per /64 for IPv6)";
const PRIVACY = "nothing about the requests is logged or kept, beyond " +
    "Cloudflare's count for each address, for these limits";

export function aboutText(version: string, host: string): string {
	const w = Math.max(...TOOLS.map(([n]) => n.length));
	return `tīeke ${version}

DNS mailing lists, for agents. A remote MCP server that searches the
archives of the lists where DNS operators talk to each other.

Endpoint:  POST https://${host}/mcp
Protocol:  MCP Streamable HTTP, stateless, JSON responses
Auth:      none

To add it:
${CONNECT(host).map(([who, how]) => `  ${who}: ${how}`).join("\n")}

Tools:
${TOOLS.map(([n, d]) => `  ${n.padEnd(w)}  ${d}`).join("\n")}

Lists:
${SOURCES.map((s) => `  ${s.list}: ${s.about}\n    ${s.base}`).join("\n")}

Limits: ${LIMITS}.
Privacy: ${PRIVACY}.
Crawler: https://${host}/crawler says what it fetches, how often, and
how to turn it away.

The messages belong to the people who wrote them, and every answer links
to the archive they came from. tīeke is not run by those who run the
lists.

For people: ${ANTIQUERY} has most of these archives to read,
search and ask questions of.

Strandkip's MCP servers:
${SERVERS.map((x) => `  ${x.name}${x.name === "tīeke" ? " (this one)" : ""}: ` +
    `${x.about}\n    https://${x.host}/mcp`).join("\n")}

Problems, suggestions, and messages to be taken out of the copy here:
open an issue or a pull request at
${ISSUES}, or send e-mail to ${CONTACT}.

Source, licence (ISC) and the AI-assistance disclosure:
${SOURCE}
`;
}

export const FONTS = `@font-face { font-family: Poppins; font-weight: 700; font-display: swap;
  src: url(/poppins-bold.woff2) format("woff2"); }
@font-face { font-family: Poppins; font-weight: 600; font-display: swap;
  src: url(/poppins-semibold.woff2) format("woff2"); }`;

const STYLE = `<style>
${FONTS}
:root {
  --navy: #2B4459; --slate: #3F6079; --coral: #FF7A5C;
  --coral-dark: #E8593C; --gull: #EEF3F6;
  --bg: #FFFFFF; --text: #22323F; --muted: #5C7C93; --heading: var(--navy);
  --card: var(--gull); --rule: var(--coral); --accent: var(--coral-dark);
  --code-bg: var(--navy); --code-text: var(--gull);
  color-scheme: light dark;
}
@media (prefers-color-scheme: dark) {
  :root { --bg: #17242F; --text: #DCE5EB; --muted: #93A9B9;
    --heading: var(--gull); --card: #213342; --accent: var(--coral);
    --code-bg: #0F1820; }
}
* { box-sizing: border-box; }
html { background: var(--bg); }
body { margin: 0 auto; max-width: 46rem; padding: 2.5rem 1rem 3rem;
  color: var(--text); background: var(--bg);
  font: 17px/1.6 system-ui, -apple-system, "Segoe UI", Roboto,
    "Helvetica Neue", Arial, sans-serif; }
header { display: flex; align-items: center; gap: 1.25rem; }
header img { width: 132px; height: auto; flex: none; }
h1, h2 { font-family: Poppins, system-ui, sans-serif; color: var(--heading);
  line-height: 1.2; }
h1 { font-size: 3rem; font-weight: 700; margin: 0;
  padding-bottom: .3rem; border-bottom: 3px solid var(--rule);
  display: inline-block; }
.tagline { margin: .5rem 0 0; font-family: Poppins, system-ui, sans-serif;
  font-weight: 600; font-size: .85rem; letter-spacing: .1em;
  text-transform: uppercase; color: var(--accent); }
h2 { font-size: 1.3rem; font-weight: 600; margin: 2.5rem 0 .75rem; }
p { margin: 0 0 1rem; }
a { color: var(--accent); text-underline-offset: 2px; }
code { font: .92em/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas,
  monospace; }
.endpoint { display: block; padding: .9rem 1.1rem; border-radius: 10px;
  background: var(--code-bg); color: var(--code-text);
  overflow-wrap: anywhere; user-select: all; font-size: 1rem; }
.endpoint + ul { margin-top: 1rem; }
.tools { display: grid; gap: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); }
.tool { background: var(--card); border-radius: 12px; padding: 1.1rem 1.2rem;
  border-top: 4px solid var(--coral); }
.tool h3 { margin: 0 0 .4rem; font-size: 1.05rem; color: var(--heading); }
.tool p { margin: 0; font-size: .95rem; }
ul { padding-left: 1.2rem; margin: 0 0 1rem; }
li { margin: .25rem 0; }
.small { font-size: .9rem; color: var(--muted); }
footer { margin-top: 3rem; padding-top: 1rem;
  border-top: 1px solid color-mix(in srgb, var(--muted) 35%, transparent);
  font-size: .9rem; color: var(--muted); }
@media (max-width: 30rem) {
  header { flex-direction: column; align-items: flex-start; gap: .5rem; }
  header img { width: 96px; }
  h1 { font-size: 2.4rem; }
}
</style>`;

/* A page's frame: its head, its header and its footer. */
export function shell(title: string, about: string, tagline: string,
    version: string, main: string): string {
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(about)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
${STYLE}
</head>
<body>
<header>
<img src="/strandkip.svg" alt="The Strandkip gull in a straw hat, herding three small robots" width="240" height="220">
<div>
<h1>tīeke</h1>
<p class="tagline">${esc(tagline)}</p>
</div>
</header>
${main}
<footer>
<p>tīeke ${esc(version)}. The tīeke, or saddleback, is a New Zealand
bird that, in Māori tradition, guards ancient treasure. Here, the
treasure is decades of old mail about the DNS.</p>
<p>Written mostly by AI coding agents, with a human herding them.
<a href="${SOURCE}">Source, ISC licence and the AI-assistance
disclosure</a>. A Strandkip Robot Herding project; the Strandkip
artwork is &copy; Joe Abley, all rights reserved.</p>
</footer>
</body>
</html>
`;
}

export function aboutHtml(version: string, host: string): string {
	return shell("tīeke: DNS mailing lists, for agents",
	    "DNS mailing lists, for agents: a remote MCP server that searches " +
	    "the archives of the lists where DNS operators talk to each other.",
	    "DNS mailing lists, for agents", version, `
<h2>What it is</h2>
<p>A remote <a href="https://modelcontextprotocol.io">MCP</a> server that
searches the archives of DNS mailing lists. RFCs say how the DNS should
work. The people who run it have spent decades telling each other how it
does, and tīeke helps agents find what they said.</p>
<p>Not an agent? <a href="${ANTIQUERY}">Antiquery</a> is for people: read the
archives there, search them, or ask them a question.</p>

<h2>Connect</h2>
<p>Add this URL to your MCP client as a remote server. It speaks
Streamable HTTP and needs no authentication.</p>
<code class="endpoint">${esc(`https://${host}/mcp`)}</code>
<ul>
${CONNECT(host).map(([who, how]) => `<li><strong>${esc(who)}</strong>: ` +
    `${how.startsWith("claude ") ? `<code>${esc(how)}</code>` :
    `${esc(how)}.`}</li>`).join("\n")}
</ul>
<p>Then ask it something, such as: what have operators said about
resolvers that ignore TTLs?</p>

<h2>Tools</h2>
<div class="tools">
${TOOLS.map(([n, d]) => `<div class="tool">
<h3><code>${n}</code></h3>
<p>${esc(sentence(d))}.</p>
</div>`).join("\n")}
</div>

<h2>Lists</h2>
<ul>
${SOURCES.map((s) => `<li><a href="${esc(s.base)}">${esc(s.list)}</a>: ` +
    `${esc(s.about)}</li>`).join("\n")}
</ul>
<p class="small">The messages belong to the people who wrote them, and every
answer links to the archive they came from. tīeke is not run by those who
run the lists. There is a page about <a href="/crawler">its crawler</a>, and
how to turn it away.</p>

<h2>Limits and privacy</h2>
<ul>
<li>${esc(LIMITS)}.</li>
<li>${esc(sentence(PRIVACY))}.</li>
</ul>

<h2 id="contact">Problems and suggestions</h2>
<p>If you find a problem, if you have a request or an idea or if you simply
want to express yourself as an empowered individual with hopes and dreams, open
an <a href="${ISSUES}">issue</a> or a pull request on GitHub, or send e-mail to
<a href="mailto:${CONTACT}">${CONTACT}</a>.</p>

<h2>Strandkip's MCP servers</h2>
<ul>
${SERVERS.map((x) => x.name === "tīeke" ?
    `<li><strong>${esc(x.name)}</strong> (this one): ${esc(x.about)}</li>` :
    `<li><a href="https://${esc(x.host)}/">${esc(x.name)}</a>: ` +
    `${esc(x.about)}</li>`).join("\n")}
</ul>
`);
}

export function wantsHtml(accept: string | null): boolean {
	return accept !== null && /\btext\/html\b/.test(accept);
}
