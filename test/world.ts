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
 * Stand-ins for the tests: D1 on Node.js's own SQLite, with the real
 * schema; R2 in a Map; and an archive's server, whose lists, messages
 * and people are all made up.
 */

import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { gzipSync } from "node:zlib";
import type { Crawl } from "../src/crawl.ts";
import type { Source } from "../src/sources.ts";
import { Store } from "../src/store.ts";

class Statement {
	readonly db: DatabaseSync;
	readonly sql: string;
	readonly args: SQLInputValue[];
	constructor(db: DatabaseSync, sql: string, args: SQLInputValue[] = []) {
		this.db = db;
		this.sql = sql;
		this.args = args;
	}
	bind(...args: unknown[]) {
		/* D1's own limits. */
		if (args.length > 100)
			throw new Error("D1: too many parameters");
		for (const a of args)
			if (typeof a === "string" && Buffer.byteLength(a) > 2e6)
				throw new Error("D1: value too long");
		return new Statement(this.db, this.sql, args as SQLInputValue[]);
	}
	rows() {
		return this.db.prepare(this.sql).all(...this.args);
	}
	async all() {
		return { results: this.rows() };
	}
	async run() {
		return this.all();
	}
	async first(column?: string) {
		const r = this.rows()[0] as Record<string, unknown> | undefined;
		return r === undefined ? null : column === undefined ? r : r[column];
	}
}

export class World {
	readonly sqlite = new DatabaseSync(":memory:");
	readonly r2 = new Map<string, Uint8Array>();
	readonly db: D1Database;
	readonly bucket: R2Bucket;
	readonly store: Store;

	constructor() {
		const dir = new URL("../migrations/", import.meta.url);
		for (const f of readdirSync(dir).sort())
			this.sqlite.exec(readFileSync(new URL(f, dir), "utf8"));
		this.db = {
			prepare: (sql: string) => new Statement(this.sqlite, sql),
			batch: async (all: Statement[]) => {
				this.sqlite.exec("BEGIN");
				try {
					const out = all.map((s) => ({ results: s.rows() }));
					this.sqlite.exec("COMMIT");
					return out;
				} catch (e) {
					this.sqlite.exec("ROLLBACK");
					throw e;
				}
			},
		} as unknown as D1Database;
		this.bucket = {
			put: async (k: string, v: Uint8Array) => {
				this.r2.set(k, v.slice());
			},
			get: async (k: string) => {
				const v = this.r2.get(k);
				return v === undefined ? null : { arrayBuffer: async () =>
				    v.slice().buffer };
			},
			head: async (k: string) => {
				const v = this.r2.get(k);
				return v === undefined ? null : { size: v.length, etag: createHash("md5")
				    .update(v).digest("hex") };
			},
			delete: async (k: string) => {
				this.r2.delete(k);
			},
		} as unknown as R2Bucket;
		this.store = new Store(this.db, this.bucket);
	}
}

export interface Mail {
	name: string;
	date: Date;
	subject: string;
	msgid: string;
	body: string;
	replyTo?: string;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep",
    "Oct", "Nov", "Dec"];

export function separator(d: Date): string {
	return `From someone at example.org  ${DAYS[d.getUTCDay()]} ` +
	    `${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ` +
	    `${d.toISOString().slice(11, 19)} ${d.getUTCFullYear()}`;
}

/* A month's text file, as pipermail writes it. */
export function textOf(ms: Mail[]): string {
	return ms.map((m) => `${separator(m.date)}\n` +
	    `From: ${m.name.toLowerCase().replace(/[^a-z]/g, "")} at example.org ` +
	    `(${m.name})\nDate: ${m.date.toUTCString()}\nSubject: ${m.subject}\n` +
	    (m.replyTo === undefined ? "" : `In-Reply-To: <${m.replyTo}>\n`) +
	    `Message-ID: <${m.msgid}>\n\n${m.body}\n\n`).join("");
}

/* One part of a message, as Mailman 3 makes them. */
export const part = (type: string, encoding: string, body: string,
    more = ""): string => `Content-Type: ${type}\n${more}` +
    `Content-Transfer-Encoding: ${encoding}\n\n${body}\n`;

/* A month's mbox, as Mailman 3's HyperKitty exports it. */
export function exportOf(ms: (Mail & { parts?: string[]; from?: string })[]):
    string {
	const b = "===============0343857246315408806==";
	return ms.map((m) => `${separator(new Date(m.date.getTime() + 5000))
	    .replace("  ", " ").replace(" at ", "@")}\n` +
	    `From: ${m.from ?? `${m.name} <someone@example.org>`}\n` +
	    `To: list@example.org\nSubject: ${m.subject}\n` +
	    `Date: ${m.date.toUTCString().replace("GMT", "+0000")}\n` +
	    `Message-ID: <${m.msgid}>\n` +
	    (m.replyTo === undefined ? "" : `In-Reply-To: <${m.replyTo}>\n`) +
	    `MIME-Version: 1.0\nContent-Type: multipart/mixed; ` +
	    `boundary="${b}"\n\n` + (m.parts ?? [part("text/plain; " +
	    "charset=\"utf-8\"", "7bit", m.body)]).map((p) => `--${b}\n${p}\n`)
	    .join("") + `--${b}--\n\n`).join("");
}

/* A month's date index, with pages numbered from first. */
export function indexOf(ms: Mail[], first: number): string {
	return `<HTML><BODY><ul>\n${ms.map((m, i) => {
		const n = String(first + i).padStart(6, "0");
		return `<LI><A HREF="${n}.html">${m.subject.replace(/&/g, "&amp;")
		    .replace(/</g, "&lt;")}\n</A><A NAME="${first + i}">&nbsp;</A>\n` +
		    `<I>${m.name}\n</I>\n`;
	}).join("\n")}</ul></BODY></HTML>\n`;
}

export const LIST: Source = { number: 1, list: "dns-operations",
    about: "a list", collection: "operations",
    base: "https://lists.example.org/pipermail/ops/",
    first: "2026-10" };

/* The archive's server. */
export class Server {
	readonly files = new Map<string, { body: Uint8Array | string;
	    modified?: string; etag?: string }>();
	readonly asked: { url: string; headers: Headers;
	    init: RequestInit }[] = [];
	/* Answers everything, robots.txt included, if set. */
	answer: (() => Response) | null = null;

	readonly fetch = async (url: string, init: RequestInit):
	    Promise<Response> => {
		const headers = new Headers(init.headers as Record<string, string>);
		this.asked.push({ url, headers, init });
		if (this.answer !== null)
			return this.answer();
		const f = this.files.get(url);
		if (f === undefined)
			return new Response("no", { status: 404 });
		if ((f.modified !== undefined &&
		    headers.get("if-modified-since") === f.modified) ||
		    (f.etag !== undefined &&
		    headers.get("if-none-match") === f.etag))
			return new Response(null, { status: 304 });
		const h = new Headers();
		if (f.modified !== undefined)
			h.set("last-modified", f.modified);
		if (f.etag !== undefined)
			h.set("etag", f.etag);
		return new Response(f.body as BodyInit, { headers: h });
	};

	month(name: string, ms: Mail[], first: number, modified: string): void {
		this.files.set(`${LIST.base}${name}.txt.gz`,
		    { body: new Uint8Array(gzipSync(textOf(ms))), modified });
		this.files.set(`${LIST.base}${name}/date.html`,
		    { body: indexOf(ms, first) });
	}

	paths(): string[] {
		return this.asked.map((a) => a.url.replace(LIST.base, ""));
	}
}

export const at = (s: string) => Date.parse(`${s.replace(" ", "T")}Z`);

export function crawl(w: World, s: Server, now: number): Crawl {
	return { fetch: s.fetch, store: w.store, now, sources: [LIST],
	    userAgent: "tieke-test/0" };
}

export const mail = (name: string, date: string, subject: string,
    msgid: string, body: string, replyTo?: string): Mail =>
    ({ name, date: new Date(at(date)), subject, msgid, body, replyTo });

/* A short thread and another message, in three months. */
export const OCT = [
	mail("Ana Anders", "2026-10-05 09:00:00", "Resolvers and NSEC3",
	    "a1@example.org", "Our resolvers time out when iterations are high.\n" +
	    "See www.example.com for the graphs."),
	mail("Bo Bright", "2026-10-05 10:00:00", "Resolvers and NSEC3",
	    "b1@example.org", "> Our resolvers time out when iterations are high.\n" +
	    "Lower them to zero, as RFC 9276 says.", "a1@example.org"),
];
export const NOV = [
	mail("Ana Anders", "2026-11-02 08:00:00", "Resolvers and NSEC3",
	    "a2@example.org", "Thanks, zero iterations cured it.",
	    "b1@example.org"),
	mail("Cy Clone", "2026-11-20 08:00:00", "Anycast & <drains>",
	    "c1@example.org", "How do you drain an anycast site?"),
];
export const DEC = [
	mail("Bo Bright", "2026-12-01 08:00:00", "Anycast & <drains>",
	    "b2@example.org", "Withdraw the route, then wait.", "c1@example.org"),
];

export function archive(): Server {
	const s = new Server();
	s.month("2026-October", OCT, 100, "Thu, 01 Nov 2026 03:27:01 GMT");
	s.month("2026-November", NOV, 102, "Tue, 01 Dec 2026 03:27:01 GMT");
	s.month("2026-December", DEC, 104, "Wed, 02 Dec 2026 03:27:01 GMT");
	return s;
}
