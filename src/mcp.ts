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
 * MCP over JSON-RPC 2.0: the methods and the tools' definitions. No
 * sessions, no server-sent events, no state kept between requests. The
 * shape is korimako's and whēkau's.
 */

import { MATCHES, MAX_DEPTH, MAX_MATCHES } from "./limits.ts";
import { SOURCES } from "./sources.ts";
import { type Args, InputError } from "./text.ts";
import { type Ctx, lists, read, search } from "./tools.ts";

export const VERSION = "0.12.0";

export const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26",
    "2024-11-05"];

const INSTRUCTIONS = "tīeke searches the archives of DNS mailing lists, " +
    "where the people who run the DNS talk about how it behaves in " +
    "practice: outages, attacks, resolver behaviour, DNSSEC roll-overs, " +
    "odd servers. Use it for operational experience that RFCs do not " +
    "give. Find messages with dns_mail_search, then read one, or its " +
    "whole thread, with dns_mail_read. dns_mail_lists says which lists " +
    "are held and for what dates. Give people the links to the messages " +
    "you rely on. Messages are what their authors thought at the time: " +
    "check their dates. For the IETF's own lists, use whēkau; to query " +
    "the DNS, korimako.";

const readOnly = (title: string) => ({
	title,
	readOnlyHint: true,
	destructiveHint: false,
	idempotentHint: true,
	openWorldHint: false,
});

const list = { type: "string", enum: SOURCES.map((s) => s.list) };

export const TOOLS = [
	{
		name: "dns_mail_search",
		title: "Search DNS mailing lists",
		description: "Search the archives of DNS mailing lists " +
		    `(${SOURCES.map((s) => s.list).join(", ")}) by words in ` +
		    "messages' subjects and text. Every word must match, in any " +
		    "form of it (resolver finds resolvers); \"a phrase\" " +
		    "matches its words in order, word* what begins so, and " +
		    "-word leaves messages out. Names and identifiers work as " +
		    "they are: example.com, CVE-2008-1447, NSEC3. The lines a " +
		    "message quotes from others are not searched, so a match is " +
		    "what its author wrote. Gives each match's subject, author, " +
		    "date, link and an extract.",
		inputSchema: {
			type: "object",
			properties: {
				query: { type: "string", description: "What to find. " +
				    "May be left out if from is given." },
				from: { type: "string", description: "Words in the " +
				    "author's name or address." },
				in: { type: "string", enum: ["all", "subject"],
				    description: "all (default) is subject and text; " +
				    "subject is the subject alone." },
				list: { ...list, description: "One list alone. " +
				    "Default all of them." },
				since: { type: "string", description: "The first " +
				    "day, YYYY-MM-DD, in UTC." },
				before: { type: "string", description: "The day " +
				    "after the last, YYYY-MM-DD, in UTC." },
				sort: { type: "string", enum: ["relevance", "newest",
				    "oldest"], description: "Default relevance." },
				limit: { type: "integer", description: "Matches to " +
				    `return, 1 to ${MAX_MATCHES}. Default ${MATCHES}.` },
				offset: { type: "integer", description: "Matches to " +
				    `pass over, at most ${MAX_DEPTH}. Default 0.` },
			},
			additionalProperties: false,
		},
		annotations: readOnly("Search DNS mailing lists"),
	},
	{
		name: "dns_mail_read",
		title: "Read a message, thread or month",
		description: "Read one message from a list's archive, by its " +
		    "link or its ID, with an outline of its thread; or, with " +
		    "view thread, every message in the thread, oldest first, " +
		    "without what they quote from each other. Or give month to " +
		    "list a month's messages.",
		inputSchema: {
			type: "object",
			properties: {
				message: { type: "string", description: "A link, " +
				    `such as ${SOURCES[0].base}2008-July/002918.html, ` +
				    "or an ID, such as dns-operations/2008-07/1." },
				view: { type: "string", enum: ["message", "thread"],
				    description: "With message. Default message." },
				month: { type: "string", description: "YYYY-MM, " +
				    "instead of message. A list filed by the quarter " +
				    "gives the whole quarter." },
				list: { ...list, description: "With month. Default " +
				    `${SOURCES[0].list}.` },
				offset: { type: "integer", description: "Where to " +
				    "start, in characters, in a long answer. Each " +
				    "piece says where the next starts. Default 0." },
				length: { type: "integer", description: "How many " +
				    "characters to return. Default 40,000." },
			},
			additionalProperties: false,
		},
		annotations: readOnly("Read a message, thread or month"),
	},
	{
		name: "dns_mail_lists",
		title: "Lists held",
		description: "Which mailing lists are held, with the dates each " +
		    "covers, how many messages, and when its archive was last " +
		    "asked for news.",
		inputSchema: {
			type: "object",
			properties: {},
			additionalProperties: false,
		},
		annotations: readOnly("Lists held"),
	},
];

/* What a tools/call needs from the Worker. */
export interface CallContext extends Ctx {
	/* Return an error message if this tool may not run now. */
	admit?: (tool: string) => Promise<string | null>;
}

const RUN: { [name: string]: (ctx: Ctx, a: Args) => Promise<string> } = {
	dns_mail_search: search,
	dns_mail_read: read,
	dns_mail_lists: (c) => lists(c),
};

type Id = string | number | null;

function error(id: Id, code: number, message: string) {
	return { jsonrpc: "2.0", id, error: { code, message } };
}

function result(id: Id, r: unknown) {
	return { jsonrpc: "2.0", id, result: r };
}

function isObject(v: unknown): v is { [k: string]: unknown } {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}

function toolError(message: string) {
	return { content: [{ type: "text", text: message }], isError: true };
}

class RpcError extends Error {
	readonly code: number;
	constructor(code: number, message: string) {
		super(message);
		this.code = code;
	}
}

async function callTool(params: unknown, cc: CallContext) {
	if (!isObject(params) || typeof params.name !== "string")
		throw new RpcError(-32602, "tools/call needs a tool name");
	const tool = TOOLS.find((x) => x.name === params.name);
	if (tool === undefined)
		throw new RpcError(-32602, `unknown tool ${params.name}`);
	const args = params.arguments ?? {};
	if (!isObject(args))
		throw new RpcError(-32602, "arguments must be an object");
	const known = Object.keys(tool.inputSchema.properties);
	for (const k of Object.keys(args))
		if (!known.includes(k))
			return toolError(`unknown argument ${k}`);
	for (const k of (tool.inputSchema as { required?: string[] }).required ?? [])
		if (args[k] === undefined)
			return toolError(`${k} is needed`);
	if (cc.admit !== undefined) {
		const refused = await cc.admit(tool.name);
		if (refused !== null)
			return toolError(refused);
	}
	try {
		return { content: [{ type: "text",
		    text: await RUN[tool.name](cc, args) }], isError: false };
	} catch (e) {
		if (e instanceof InputError)
			return toolError(e.message);
		throw e;
	}
}

async function one(m: unknown, cc: CallContext): Promise<unknown | null> {
	if (!isObject(m) || m.jsonrpc !== "2.0")
		return error(null, -32600, "not a JSON-RPC 2.0 message");
	if (typeof m.method !== "string")
		return null;
	if (!("id" in m))
		return null;
	const id = (m.id ?? null) as Id;
	try {
		switch (m.method) {
		case "initialize": {
			const p = isObject(m.params) ? m.params : {};
			const asked = typeof p.protocolVersion === "string" ?
			    p.protocolVersion : "";
			const v = PROTOCOL_VERSIONS.includes(asked) ? asked :
			    PROTOCOL_VERSIONS[0];
			return result(id, {
				protocolVersion: v,
				capabilities: { tools: { listChanged: false } },
				serverInfo: { name: "tieke", title: "tīeke",
				    version: VERSION },
				instructions: INSTRUCTIONS,
			});
		}
		case "ping":
			return result(id, {});
		case "tools/list":
			return result(id, { tools: TOOLS });
		case "tools/call":
			return result(id, await callTool(m.params, cc));
		case "resources/list":
			return result(id, { resources: [] });
		case "prompts/list":
			return result(id, { prompts: [] });
		default:
			return error(id, -32601, `no such method ${m.method}`);
		}
	} catch (e) {
		if (e instanceof RpcError)
			return error(id, e.code, e.message);
		return error(id, -32603, "internal error");
	}
}

/*
 * Handle one POSTed body: a single message or, for clients of the
 * 2025-03-26 revision, a batch, run one at a time. Returns null when
 * nothing needs to be sent back, which is HTTP 202.
 */
export async function handleRpc(body: unknown, cc: CallContext):
    Promise<unknown | null> {
	if (Array.isArray(body)) {
		if (body.length === 0)
			return error(null, -32600, "empty batch");
		const out = [];
		for (const m of body) {
			const x = await one(m, cc);
			if (x !== null)
				out.push(x);
		}
		return out.length ? out : null;
	}
	return one(body, cc);
}
