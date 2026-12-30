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

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { type Env, handleRequest } from "../src/app.ts";
import * as limits from "../src/limits.ts";
import { TOOLS, VERSION } from "../src/mcp.ts";
import { SERVERS } from "../src/page.ts";
import { at, World } from "./world.ts";

const w = new World();
const env: Env = { DB: w.db, ARCHIVE: w.bucket };
const HOST = "https://tieke.example";
const go = (path: string, init?: RequestInit, e = env) =>
    handleRequest(new Request(HOST + path, init), e, at("2026-12-10 12:00"));
const post = (body: unknown, e = env, headers = {}) => go("/mcp", {
	method: "POST", body: typeof body === "string" ? body :
	JSON.stringify(body),
	headers: { "content-type": "application/json", ...headers } }, e);
const rpc = async (method: string, params?: unknown) =>
    (await (await post({ jsonrpc: "2.0", id: 1, method, params })).json()) as
    { result: any; error?: { code: number } };
const call = (name: string, args: unknown = {}) => ({ jsonrpc: "2.0", id: 1,
    method: "tools/call", params: { name, arguments: args } });

test("the pages, for people and for programs", async () => {
	for (const path of ["/", "/crawler"]) {
		const html = await go(path, { headers: { accept: "text/html" } });
		const page = await html.text();
		assert.match(html.headers.get("content-type")!, /^text\/html/);
		assert.match(html.headers.get("content-security-policy")!,
		    /default-src 'none'/);
		assert.equal(html.headers.get("vary"), "Accept");
		assert.doesNotMatch(page, /<script|undefined|\[object/);
		const text = await go(path);
		assert.match(text.headers.get("content-type")!, /^text\/plain/);
		assert.doesNotMatch(await text.text(), /undefined|\[object/);
		assert.equal(await (await go(path, { method: "HEAD" })).text(), "");
		assert.equal((await go(path, { method: "POST" })).status, 405);
	}
	const front = await (await go("/")).text();
	for (const t of TOOLS)
		assert.ok(front.includes(t.name));
	for (const s of SERVERS)
		assert.ok(front.includes(s.host));
	assert.match(front, /https:\/\/antiquery\.org\/ has some/);
	assert.match(await (await go("/", { headers: { accept: "text/html" } }))
	    .text(), /href="https:\/\/antiquery\.org\/">Antiquery</);
	assert.match(front, /120 requests and 30 searches a minute/);
	const crawler = await (await go("/crawler")).text();
	assert.ok(crawler.includes(`tieke/${VERSION} (+https://`));
	assert.match(crawler, /User-agent: tieke\n +Disallow: \//);
	assert.equal((await go("/other")).status, 404);
});

test("public/ holds what the pages use, and nothing else", async () => {
	const pages = (await Promise.all(["/", "/crawler"].map(async (p) =>
	    (await go(p, { headers: { accept: "text/html" } })).text()))).join("") + await (
	    await handleRequest(new Request("https://lists.example/"), {
	    DB: w.db, ARCHIVE: w.bucket, READING_HOST: "lists.example",
	    READING_OPEN: "yes" }, at("2026-12-10 12:00"))).text();
	const files = readdirSync(new URL("../public", import.meta.url),
	    { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
	    .map((f) => f.name);
	for (const f of files)
		assert.ok(pages.includes(`/${f}`) ||
		    ["favicon.ico", "Poppins-OFL.txt", "_headers"].includes(f), f);
	for (const m of pages.matchAll(/(?:src|href)="\/([\w.-]+\.\w+)"/g))
		assert.ok(files.includes(m[1]), m[1]);
});

test("MCP", async () => {
	const init = await rpc("initialize", { protocolVersion: "2025-06-18" });
	assert.equal(init.result.protocolVersion, "2025-06-18");
	assert.equal(init.result.serverInfo.name, "tieke");
	assert.equal((await rpc("tools/list")).result.tools.length, 3);
	assert.equal((await rpc("nonsense")).error?.code, -32601);
	const r = async (name: string, args?: unknown) =>
	    ((await (await post(call(name, args))).json()) as any).result;
	assert.equal((await r("dns_mail_lists")).isError, false);
	assert.match((await r("dns_mail_search", { q: "a" })).content[0].text,
	    /unknown argument q/);
	assert.equal((await r("dns_mail_search", {})).isError, true);
	assert.equal((await post({ jsonrpc: "2.0",
	    method: "notifications/initialized" })).status, 202);
});

test("requests that are refused", async () => {
	assert.equal((await go("/mcp")).status, 405);
	assert.equal((await post("{")).status, 400);
	assert.equal((await post("\"" + "x".repeat(limits.MAX_BODY))).status, 413);
	assert.equal((await go("/mcp", { method: "POST", body: "{}",
	    headers: { "content-type": "text/plain" } })).status, 415);
	assert.equal((await post(Array(limits.BATCH_MAX + 1)
	    .fill(call("dns_mail_lists")))).status, 400);
});

test("limits, by client, and a batch counts as its messages", async () => {
	const seen: [string, number][] = [];
	const e: Env = { ...env, LIMITER: { limit: async (o) => {
		seen.push([o.key, o.delta ?? 1]);
		return { success: seen.length < 4 };
	} }, SEARCH_LIMITER: { limit: async () => ({ success: false }) } };
	const from = { "cf-connecting-ip": "2001:db8:1:2:3::4" };
	await post([call("dns_mail_lists"), call("dns_mail_lists")], e, from);
	assert.deepEqual(seen.map((s) => s[1]), [1, 1]);
	assert.doesNotMatch(seen[0][0], /3::4/);
	const s = await (await post(call("dns_mail_search", { query: "a" }), e,
	    from)).json() as any;
	assert.match(s.result.content[0].text, /search rate limit/);
	assert.equal((await post(call("dns_mail_lists"), e, from)).status, 429);
});

test("wrangler.jsonc and package.json agree with the source", () => {
	const text = readFileSync(new URL("../wrangler.jsonc", import.meta.url),
	    "utf8");
	const conf = JSON.parse(text.replace(/^\s*\/\/.*$/gm, ""));
	const by = Object.fromEntries(conf.ratelimits.map((r: any) =>
	    [r.name, r.simple]));
	assert.deepEqual(by, {
		LIMITER: { limit: limits.REQUESTS_PER_MINUTE, period: 60 },
		SEARCH_LIMITER: { limit: limits.SEARCHES_PER_MINUTE, period: 60 },
		ASK_LIMITER: { limit: limits.ASKS_PER_MINUTE, period: 60 },
	});
	assert.equal(JSON.parse(readFileSync(new URL("../package.json",
	    import.meta.url), "utf8")).version, VERSION);
});
