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

/* HTTP routing, rate limiting and the request body limit. */

import type { Ai } from "./ask.ts";
import { clientKey } from "./client.ts";
import { crawlerHtml, crawlerText } from "./crawlerpage.ts";
import { askPage, type Asking, readingPage } from "./reading.ts";
import { BATCH_MAX, MAX_ASK, MAX_BODY, SEARCHES_PER_MINUTE } from
    "./limits.ts";
import { handleRpc, VERSION } from "./mcp.ts";
import { aboutHtml, aboutText, wantsHtml } from "./page.ts";
import { readCapped, Store } from "./store.ts";

interface RateLimit {
	/* delta is what the call counts as; 1 if it is left out. */
	limit(o: { key: string; delta?: number }):
	    Promise<{ success: boolean }>;
}

export interface Env {
	/* The index, and the originals. */
	DB: D1Database;
	ARCHIVE: R2Bucket;
	/* Workers rate limiting bindings; absent in tests. */
	LIMITER?: RateLimit;
	SEARCH_LIMITER?: RateLimit;
	ASK_LIMITER?: RateLimit;
	/* Workers AI, and how many questions a day; without both, none. */
	AI?: Ai;
	ASKS_PER_DAY?: string;
	/* The host name of the pages for reading; none if it is not set. */
	READING_HOST?: string;
	/* Who may read them: "no" (nobody), "unlisted" or "yes". */
	READING_OPEN?: string;
}

function json(body: unknown, status = 200, extra: HeadersInit = {}):
    Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json", ...extra },
	});
}

function rpcError(status: number, code: number, message: string,
    extra: HeadersInit = {}): Response {
	return json({ jsonrpc: "2.0", id: null, error: { code, message } },
	    status, extra);
}

const CSP = "default-src 'none'; style-src 'unsafe-inline'; " +
    "img-src 'self'; font-src 'self'; " +
    "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/*
 * The pages for people to read the archives in: src/reading.ts. Unlisted,
 * anyone who knows the address may read them, and robots are told to keep
 * out.
 */
async function reading(req: Request, url: URL, env: Env, now: number):
    Promise<Response> {
	const open = env.READING_OPEN === "yes";
	const headers: Record<string, string> = {
		"content-type": "text/html; charset=utf-8",
		"content-security-policy": CSP.replace("form-action 'none'",
		    "form-action 'self'"),
		/* Not no-referrer, or a browser hides the origin of our form. */
		"referrer-policy": "same-origin",
		"cache-control": open ? "public, max-age=300" : "private, no-store",
	};
	if (!open)
		headers["x-robots-tag"] = "noindex, nofollow";
	const plain = (status: number, text: string, more = {}) =>
	    new Response(text, { status, headers: { ...headers,
	    "content-type": "text/plain; charset=utf-8", ...more } });
	const most = Number(env.ASKS_PER_DAY ?? "0");
	const asks = env.AI !== undefined && most >= 1;
	const asking = asks && url.pathname === "/ask" && req.method === "POST";
	if (!asking && req.method !== "GET" && req.method !== "HEAD")
		return plain(405, "method not allowed\n",
		    { allow: "GET, HEAD" });
	if (!open && env.READING_OPEN !== "unlisted")
		return plain(403, "not open yet\n");
	/*
	 * Unlisted, robots must be able to read the noindex, so nothing is
	 * closed. Open, searches are, or a robot could follow them for ever.
	 */
	if (url.pathname === "/robots.txt")
		return plain(200, `User-agent: *\nDisallow:${open ? " /search" :
		    ""}\n`);
	const key = clientKey(req.headers.get("cf-connecting-ip"));
	const limiter = asking ? env.ASK_LIMITER :
	    url.pathname === "/search" ? env.SEARCH_LIMITER : env.LIMITER;
	if (limiter && !(await limiter.limit({ key })).success)
		return plain(429, "too many requests; try again in a minute\n",
		    { "retry-after": "60" });
	const store = new Store(env.DB, env.ARCHIVE);
	let page;
	if (asking) {
		/* Only from our own form: another site's could spend the day's. */
		if (req.headers.get("origin") !== url.origin)
			return plain(403, "ask from the page itself\n");
		const body = await readCapped(req.body, MAX_ASK);
		if (body === null)
			return plain(413, "too long\n");
		headers["cache-control"] = "private, no-store";
		const with_: Asking = { ai: env.AI!, most };
		page = await askPage(new URLSearchParams(
		    new TextDecoder().decode(body)), store, now, open, with_);
	} else
		page = await readingPage(url, store, now, open, asks);
	if (page.to !== undefined)
		return new Response(null, { status: 301, headers: { ...headers,
		    location: page.to } });
	return new Response(req.method === "HEAD" ? null : page.html,
	    { status: page.status, headers });
}

export async function handleRequest(req: Request, env: Env,
    now: number): Promise<Response> {
	const url = new URL(req.url);
	if (env.READING_HOST && url.host === env.READING_HOST)
		return await reading(req, url, env, now);
	const pages = url.pathname === "/" ? [aboutHtml, aboutText] :
	    url.pathname === "/crawler" ? [crawlerHtml, crawlerText] : null;
	if (pages !== null) {
		if (req.method !== "GET" && req.method !== "HEAD")
			return new Response("method not allowed\n", { status: 405,
			    headers: { allow: "GET, HEAD" } });
		/*
		 * People with browsers get a page; programs get text. The
		 * answer depends on Accept, so caches must keep both.
		 */
		const html = wantsHtml(req.headers.get("accept"));
		const body = pages[html ? 0 : 1](VERSION, url.host);
		const headers: Record<string, string> = {
			"content-type": html ? "text/html; charset=utf-8" :
			    "text/plain; charset=utf-8",
			"vary": "Accept",
			"cache-control": "public, max-age=300",
		};
		if (html)
			headers["content-security-policy"] = CSP;
		return new Response(req.method === "HEAD" ? null : body,
		    { headers });
	}
	if (url.pathname !== "/mcp")
		return new Response("not found\n", { status: 404 });
	if (req.method !== "POST")
		return new Response("method not allowed\n", { status: 405,
		    headers: { allow: "POST" } });

	const key = clientKey(req.headers.get("cf-connecting-ip"));
	const limited = async (delta: number): Promise<Response | null> => {
		if (!env.LIMITER ||
		    (await env.LIMITER.limit({ key, delta })).success)
			return null;
		return rpcError(429, -32000,
		    "rate limit exceeded; try again in a minute",
		    { "retry-after": "60" });
	};
	const refused = await limited(1);
	if (refused !== null)
		return refused;

	const ct = (req.headers.get("content-type") ?? "").toLowerCase();
	if (!ct.startsWith("application/json"))
		return rpcError(415, -32700, "send application/json");
	const len = Number(req.headers.get("content-length") ?? "0");
	if (len > MAX_BODY)
		return rpcError(413, -32600, "request too large");
	const bytes = await readCapped(req.body, MAX_BODY);
	if (bytes === null)
		return rpcError(413, -32600, "request too large");
	let body: unknown;
	try {
		body = JSON.parse(new TextDecoder("utf-8",
		    { fatal: true, ignoreBOM: false }).decode(bytes));
	} catch {
		return rpcError(400, -32700, "parse error");
	}
	/*
	 * A batch counts as its messages, not as one request, or it would
	 * be a way round the limit. The first was counted above, before
	 * the body was read.
	 */
	if (Array.isArray(body) && body.length > 1) {
		if (body.length > BATCH_MAX)
			return rpcError(400, -32600,
			    `at most ${BATCH_MAX} messages in a batch`);
		const over = await limited(body.length - 1);
		if (over !== null)
			return over;
	}

	const out = await handleRpc(body, {
		store: new Store(env.DB, env.ARCHIVE),
		now,
		admit: async (tool) => {
			if (tool === "dns_mail_search" && env.SEARCH_LIMITER &&
			    !(await env.SEARCH_LIMITER.limit({ key })).success)
				return "search rate limit exceeded: " +
				    `${SEARCHES_PER_MINUTE} a minute per client ` +
				    "address; try again in a minute";
			return null;
		},
	});
	if (out === null)
		return new Response(null, { status: 202 });
	return json(out);
}
