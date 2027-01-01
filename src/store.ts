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
 * What tieke keeps. R2 holds the originals, as received. D1 holds the
 * index, which can be made again from them, and the crawler's notes.
 */

import { type Message, ownWords } from "./pipermail.ts";
import type { Source } from "./sources.ts";

export interface MonthRow {
	month: string;
	checked: number;
	modified: string | null;
	etag: string | null;
	index_due: number;
	messages: number;
}

/* A message as D1 holds it. */
export interface Row {
	id: number;
	list: string;
	month: string;
	seq: number;
	page: string | null;
	sent: number;
	author: string;
	address: string;
	subject: string;
	msgid: string | null;
	parent: string | null;
	body: string;
}

export type Brief = Omit<Row, "body" | "msgid" | "parent">;
export type Reply = Omit<Row, "body">;

const BRIEF = "m.id, m.list, m.month, m.seq, m.page, m.sent, m.author, " +
    "m.address, m.subject";

/* A server's robots.txt, when it was read, and how far we have got. */
export interface Robots {
	text: string;
	at: number;
	/* Where it has redirected us, still to be asked, and how many times. */
	to?: string;
	hops?: number;
}

export interface Pause {
	until: number;
	failures: number;
	why: string;
}

export interface Find {
	/* An FTS5 expression, from src/query.ts. */
	match: string;
	list?: string;
	/* Any of these, if list is not given. */
	lists?: string[];
	since?: number;
	before?: number;
	sort: "relevance" | "newest" | "oldest";
	limit: number;
	offset: number;
}

export interface Held {
	list: string;
	messages: number;
	first: number | null;
	last: number | null;
	/* When any of its months was last asked for, in milliseconds. */
	checked: number | null;
	/* When a new message last arrived, in milliseconds, if it is known. */
	arrived: number | null;
	/*
	 * Months with messages; months there is nothing left to do for,
	 * those with no mail among them; and months whose files were no use.
	 */
	months: number;
	settled: number;
	problems: number;
}

/* The most messages of a thread that are looked for. */
export const MAX_THREAD = 200;

/* Rows go to D1 as JSON, in pieces below its limit of 2 MB a value. */
const CHUNK = 500_000;

export async function readCapped(body: ReadableStream<Uint8Array> | null,
    max: number): Promise<Uint8Array | null> {
	if (body === null)
		return new Uint8Array(0);
	const parts: Uint8Array[] = [];
	let total = 0;
	const reader = body.getReader();
	for (;;) {
		const { done, value } = await reader.read();
		if (done)
			break;
		total += value.byteLength;
		if (total > max) {
			await reader.cancel();
			return null;
		}
		parts.push(value);
	}
	const out = new Uint8Array(total);
	let at = 0;
	for (const p of parts) {
		out.set(p, at);
		at += p.byteLength;
	}
	return out;
}

/* A gzip file's text, or null if it is broken or longer than max. */
export async function gunzip(b: Uint8Array, max: number):
    Promise<string | null> {
	try {
		const out = await readCapped(new Blob([b.slice()]).stream()
		    .pipeThrough(new DecompressionStream("gzip")), max);
		return out === null ? null : new TextDecoder().decode(out);
	} catch {
		return null;
	}
}

const textKey = (list: string, month: string) =>
    `pipermail/${list}/${month}.txt.gz`;
const indexKey = (list: string, month: string) =>
    `pipermail/${list}/${month}.html`;

const parcelKey = (list: string) => `given/${list}.tar`;

/* A message's row number: the same however often it is indexed. */
export function rowId(source: Source, month: string, seq: number): number {
	return (source.number * 1e6 + Number(month.replace("-", ""))) * 1e5 +
	    seq;
}

export class Store {
	private readonly db: D1Database;
	private readonly r2: R2Bucket;

	constructor(db: D1Database, r2: R2Bucket) {
		this.db = db;
		this.r2 = r2;
	}

	/* The crawler's notes. */

	private async get<T>(k: string): Promise<T | null> {
		const v = await this.db.prepare("SELECT v FROM state WHERE k = ?")
		    .bind(k).first<string>("v");
		return v === null ? null : JSON.parse(v) as T;
	}

	private async set(k: string, v: unknown): Promise<void> {
		await this.db.prepare("INSERT INTO state (k, v) VALUES (?, ?) " +
		    "ON CONFLICT (k) DO UPDATE SET v = excluded.v")
		    .bind(k, JSON.stringify(v)).run();
	}

	/* True if no other run holds the lease; then this one does. */
	async lease(now: number, ms: number): Promise<boolean> {
		const r = await this.db.prepare("INSERT INTO state (k, v) " +
		    "VALUES ('lease', ?1) ON CONFLICT (k) DO UPDATE SET " +
		    "v = excluded.v WHERE CAST(state.v AS INTEGER) <= ?2 " +
		    "RETURNING v").bind(String(now + ms), now).all();
		return r.results.length === 1;
	}

	release(): Promise<void> {
		return this.set("lease", 0);
	}

	async robots(origin: string): Promise<Robots | null> {
		return this.get(`robots ${origin}`);
	}

	setRobots(origin: string, r: Robots): Promise<void> {
		return this.set(`robots ${origin}`, r);
	}

	/* Each server has its own: one in trouble does not stop the rest. */
	async pause(origin: string): Promise<Pause> {
		return await this.get<Pause>(`pause ${origin}`) ??
		    { until: 0, failures: 0, why: "" };
	}

	/* The servers we are leaving alone for now, by origin. */
	async paused(now: number): Promise<Set<string>> {
		return new Set((await this.db.prepare("SELECT substr(k, 7) AS " +
		    "origin FROM state WHERE k GLOB 'pause *' AND " +
		    "v ->> 'until' > ?").bind(now).all<{ origin: string }>())
		    .results.map((r) => r.origin));
	}

	setPause(origin: string, p: Pause): Promise<void> {
		return this.set(`pause ${origin}`, p);
	}

	async resume(origin: string): Promise<void> {
		await this.db.prepare("DELETE FROM state WHERE k = ?")
		    .bind(`pause ${origin}`).run();
	}

	async months(list: string): Promise<MonthRow[]> {
		return (await this.db.prepare("SELECT month, checked, modified, " +
		    "etag, index_due, messages FROM months WHERE list = ?")
		    .bind(list).all<MonthRow>()).results;
	}

	/* The month was asked for, and there was nothing new. */
	async checked(list: string, month: string, now: number): Promise<void> {
		await this.db.prepare("INSERT INTO months (list, month, checked) " +
		    "VALUES (?, ?, ?) ON CONFLICT (list, month) DO UPDATE SET " +
		    "checked = excluded.checked").bind(list, month, now).run();
	}

	/* The month's file was no use. What was held of it stays. */
	async unusable(list: string, month: string, why: string,
	    now: number): Promise<void> {
		await this.checked(list, month, now);
		await this.db.prepare("UPDATE months SET problem = ? " +
		    "WHERE list = ? AND month = ?").bind(why, list, month).run();
	}

	/* The month is to be fetched again, as if it never had been. */
	async forget(list: string, month: string): Promise<void> {
		await this.db.prepare("DELETE FROM months WHERE list = ? " +
		    "AND month = ?").bind(list, month).run();
	}

	/* No date index: the month is indexed without its pages' numbers. */
	async noIndex(list: string, month: string, why: string):
	    Promise<void> {
		await this.r2.delete(indexKey(list, month));
		await this.db.prepare("UPDATE months SET index_due = 0, " +
		    "parser = 0, problem = ? WHERE list = ? AND month = ?")
		    .bind(why, list, month).run();
	}

	/*
	 * A new text file. It can be indexed once its date index is here, or
	 * at once if it has none.
	 */
	async putText(list: string, month: string, body: Uint8Array,
	    o: { checked: number; modified: string | null;
	    etag: string | null }, paged = true): Promise<void> {
		await this.r2.put(textKey(list, month), body);
		await this.db.prepare("INSERT INTO months (list, month, checked, " +
		    "modified, etag, index_due, parser) " +
		    "VALUES (?1, ?2, ?3, ?4, ?5, ?6, -?6) " +
		    "ON CONFLICT (list, month) DO UPDATE SET " +
		    "checked = excluded.checked, modified = excluded.modified, " +
		    "etag = excluded.etag, index_due = ?6, " +
		    "parser = iif(?6, parser, 0), " +
		    "problem = iif(?6, problem, NULL)")
		    .bind(list, month, o.checked, o.modified, o.etag,
		    paged ? 1 : 0).run();
	}

	async putIndex(list: string, month: string, body: Uint8Array):
	    Promise<void> {
		await this.r2.put(indexKey(list, month), body);
		await this.db.prepare("UPDATE months SET index_due = 0, " +
		    "parser = 0, problem = NULL WHERE list = ? AND month = ?")
		    .bind(list, month).run();
	}

	/*
	 * An archive that was given to us, as put in R2 by hand: its ETag
	 * and size if it has not been opened yet, or null.
	 */
	async parcel(list: string):
	    Promise<{ etag: string; size: number } | null> {
		const o = await this.r2.head(parcelKey(list));
		return o === null || o.etag === await this.get(`opened ${list}`) ?
		    null : { etag: o.etag, size: o.size };
	}

	async openParcel(list: string): Promise<Uint8Array | null> {
		const o = await this.r2.get(parcelKey(list));
		return o === null ? null : new Uint8Array(await o.arrayBuffer());
	}

	opened(list: string, etag: string): Promise<void> {
		return this.set(`opened ${list}`, etag);
	}

	/* The newest month whose files are here and whose index is not. */
	async unindexed(list: string, parser: number): Promise<string | null> {
		return this.db.prepare("SELECT month FROM months WHERE list = ? " +
		    "AND index_due = 0 AND parser NOT IN (-1, ?) " +
		    "ORDER BY month DESC LIMIT 1").bind(list, parser)
		    .first<string>("month");
	}

	async originals(list: string, month: string):
	    Promise<{ text: Uint8Array | null; index: Uint8Array | null }> {
		const read = async (k: string) => {
			const o = await this.r2.get(k);
			return o === null ? null :
			    new Uint8Array(await o.arrayBuffer());
		};
		return { text: await read(textKey(list, month)),
		    index: await read(indexKey(list, month)) };
	}

	/*
	 * Puts a month's messages in place of those there, all or nothing.
	 * Those withheld on request are left out, and so stay out however
	 * often the month is indexed.
	 */
	async replaceMonth(source: Source, month: string, ms: Message[],
	    parser: number): Promise<void> {
		const { list } = source;
		const gone = new Set((await this.db.prepare(
		    "SELECT msgid FROM withheld WHERE list = ?").bind(list)
		    .all<{ msgid: string }>()).results.map((r) => r.msgid));
		/* Some old messages have no Message-ID, and go by their page. */
		const kept = ms.filter((m) => !gone.has(m.msgid ??
		    `page ${m.page}`));
		const lo = rowId(source, month, 0);
		const hi = rowId(source, month, 99999);
		const work = [
			this.db.prepare("DELETE FROM words WHERE rowid " +
			    "BETWEEN ? AND ?").bind(lo, hi),
			this.db.prepare("DELETE FROM messages WHERE id " +
			    "BETWEEN ? AND ?").bind(lo, hi),
		];
		const flush = (rows: string[]) => {
			if (rows.length === 0)
				return;
			const json = `[${rows.join(",")}]`;
			work.push(this.db.prepare("INSERT INTO messages (id, list, " +
			    "month, seq, page, sent, author, address, subject, " +
			    "msgid, parent, body) SELECT value ->> 0, ?1, ?2, " +
			    "value ->> 1, value ->> 2, value ->> 3, value ->> 4, " +
			    "value ->> 5, value ->> 6, value ->> 7, value ->> 8, " +
			    "value ->> 9 FROM json_each(?3)")
			    .bind(list, month, json));
		};
		const words = (rows: string[]) => {
			if (rows.length > 0)
				work.push(this.db.prepare("INSERT INTO words (rowid, " +
				    "subject, author, body) SELECT value ->> 0, " +
				    "value ->> 1, value ->> 2, value ->> 3 " +
				    "FROM json_each(?)").bind(`[${rows.join(",")}]`));
		};
		const chunks = (all: string[], put: (rows: string[]) => void) => {
			let rows: string[] = [];
			let size = 0;
			for (const r of all) {
				if (size + r.length > CHUNK) {
					put(rows);
					rows = [];
					size = 0;
				}
				rows.push(r);
				size += r.length;
			}
			put(rows);
		};
		chunks(kept.map((m) => JSON.stringify([rowId(source, month, m.seq),
		    m.seq, m.page, m.sent, m.author, m.address, m.subject,
		    m.msgid, m.parent, m.body])), flush);
		chunks(kept.map((m) => JSON.stringify([rowId(source, month, m.seq),
		    m.subject, `${m.author} ${m.address}`, ownWords(m.body)])),
		    words);
		/* `checked` is when its file was fetched, which is when they came. */
		work.push(this.db.prepare("UPDATE months SET parser = ?1, " +
		    "arrived = iif(?2 > messages, checked, arrived), " +
		    "messages = ?2 WHERE list = ?3 AND month = ?4")
		    .bind(parser, kept.length, list, month));
		await this.db.batch(work);
	}

	/* What the tools read. */

	/* The messages that a search finds, as SQL and its arguments. */
	private matching(f: Omit<Find, "sort" | "limit" | "offset">):
	    { from: string; args: (string | number)[] } {
		const where = ["words MATCH ?1"];
		const args: (string | number)[] = [f.match];
		const add = (sql: string, v: string | number | undefined) => {
			if (v !== undefined) {
				args.push(v);
				where.push(`${sql} ?${args.length}`);
			}
		};
		add("m.list =", f.list);
		if (f.list === undefined && f.lists !== undefined) {
			args.push(JSON.stringify(f.lists));
			where.push("m.list IN (SELECT value FROM " +
			    `json_each(?${args.length}))`);
		}
		add("m.sent >=", f.since);
		add("m.sent <", f.before);
		/* CROSS JOIN has SQLite do the search first, and once. */
		return { args, from: "FROM words CROSS JOIN messages m " +
		    `ON m.id = words.rowid WHERE ${where.join(" AND ")}` };
	}

	/* How many a search finds in each list and year, and who wrote most. */
	async spread(match: string, all: string[], f: Omit<Find, "sort" |
	    "limit" | "offset">): Promise<{ years: { list: string;
	    year: number; n: number }[]; people: { author: string;
	    n: number }[] }> {
		const every = this.matching({ match, lists: all });
		const some = this.matching(f);
		const [years, people] = await this.db.batch<{ [k: string]:
		    unknown }>([
			this.db.prepare("SELECT m.list AS list, CAST(strftime('%Y', " +
			    "m.sent, 'unixepoch') AS INTEGER) AS year, count(*) AS n " +
			    `${every.from} GROUP BY 1, 2`).bind(...every.args),
			this.db.prepare("SELECT m.author AS author, count(*) AS n " +
			    `${some.from} GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 5`)
			    .bind(...some.args),
		]);
		return { years: years.results as never,
		    people: people.results as never };
	}

	/* How many messages answer each of these, by its id. */
	async answers(ids: number[]): Promise<Map<number, number>> {
		const r = await this.db.prepare("SELECT p.id AS id, count(*) AS n " +
		    "FROM messages p CROSS JOIN messages c ON c.list = p.list " +
		    "AND c.parent = p.msgid WHERE p.id IN (SELECT value FROM " +
		    "json_each(?)) GROUP BY p.id").bind(JSON.stringify(ids))
		    .all<{ id: number; n: number }>();
		return new Map(r.results.map((x) => [x.id, x.n]));
	}

	async find(f: Find): Promise<{ total: number;
	    found: (Brief & { extract: string })[] }> {
		const { from, args } = this.matching(f);
		/* A word in the subject counts for four in the body. */
		const order = f.sort === "relevance" ?
		    "bm25(words, 4.0, 1.0, 1.0), m.id DESC" :
		    f.sort === "newest" ? "m.sent DESC, m.id DESC" :
		    "m.sent, m.id";
		const n = args.length;
		const [count, rows] = await this.db.batch<{ [k: string]: unknown }>([
			this.db.prepare(`SELECT count(*) AS n ${from}`).bind(...args),
			this.db.prepare(`SELECT ${BRIEF} ${from} ORDER BY ${order} ` +
			    `LIMIT ?${n + 1} OFFSET ?${n + 2}`)
			    .bind(...args, f.limit, f.offset),
		]);
		const found = rows.results as unknown as Brief[];
		const extracts = new Map<number, string>();
		if (found.length > 0) {
			/* Only for the rows shown: an extract is slow to make. */
			const r = await this.db.prepare("SELECT rowid AS id, " +
			    "snippet(words, 2, '**', '**', ' … ', 40) AS extract " +
			    "FROM words WHERE words MATCH ? AND rowid IN " +
			    "(SELECT value FROM json_each(?))")
			    .bind(f.match, JSON.stringify(found.map((x) => x.id)))
			    .all<{ id: number; extract: string }>();
			for (const x of r.results)
				extracts.set(x.id, x.extract);
		}
		return { total: Number(count.results[0].n),
		    found: found.map((x) => ({ ...x,
		    extract: extracts.get(x.id) ?? "" })) };
	}

	async byIds(ids: number[]): Promise<Row[]> {
		return (await this.db.prepare("SELECT * FROM messages WHERE id IN " +
		    "(SELECT value FROM json_each(?))").bind(JSON.stringify(ids))
		    .all<Row>()).results;
	}

	/*
	 * Counts a question, of `most` on a day such as 2026-12-30; false if
	 * there have been that many. It is a count, and says nothing of who
	 * asked, or what.
	 */
	async takeAsk(day: string, most: number): Promise<boolean> {
		if (!(most >= 1))
			return false;
		return await this.db.prepare("INSERT INTO state (k, v) VALUES " +
		    "('asked', ?1 || ' 1') ON CONFLICT (k) DO UPDATE SET v = " +
		    "?1 || ' ' || CASE WHEN substr(state.v, 1, 10) = ?1 THEN " +
		    "CAST(substr(state.v, 12) AS INTEGER) + 1 ELSE 1 END " +
		    "WHERE substr(state.v, 1, 10) <> ?1 OR " +
		    "CAST(substr(state.v, 12) AS INTEGER) < ?2 RETURNING v")
		    .bind(day, most).first() !== null;
	}

	async bySeq(list: string, month: string, seq: number):
	    Promise<Row | null> {
		return this.db.prepare("SELECT * FROM messages WHERE list = ? " +
		    "AND month = ? AND seq = ?").bind(list, month, seq)
		    .first<Row>();
	}

	async byPage(list: string, page: string): Promise<Row | null> {
		return this.db.prepare("SELECT * FROM messages WHERE list = ? " +
		    "AND page = ?").bind(list, page)
		    .first<Row>();
	}

	async month(list: string, month: string): Promise<Brief[]> {
		return (await this.db.prepare(`SELECT ${BRIEF} FROM messages m ` +
		    "WHERE m.list = ? AND m.month = ? ORDER BY +m.sent, m.id")
		    .bind(list, month).all<Brief>()).results;
	}

	/* A month's messages with what each answers, but not their bodies. */
	async replies(list: string, month: string): Promise<Reply[]> {
		return (await this.db.prepare(`SELECT ${BRIEF}, m.msgid, ` +
		    "m.parent FROM messages m WHERE m.list = ? AND m.month = ? " +
		    "ORDER BY +m.sent, m.id").bind(list, month)
		    .all<Reply>()).results;
	}

	/*
	 * The thread a message is in: everything joined to it by replies,
	 * up or down. UNION drops rows already found, so a loop of replies,
	 * which anyone can forge, ends. Bodies are cut at max characters, so
	 * that a thread of long ones cannot fill the Worker's memory.
	 */
	async thread(list: string, id: number, max: number): Promise<Row[]> {
		return (await this.db.prepare("WITH RECURSIVE t (id, msgid, " +
		    "parent) AS (SELECT id, msgid, parent FROM messages " +
		    "WHERE id = ?1 " +
		    /*
		     * Two steps, not one with an OR, and CROSS JOIN, have
		     * SQLite use an index for each, not read the whole list.
		     */
		    "UNION SELECT m.id, m.msgid, m.parent FROM t " +
		    "CROSS JOIN messages m ON m.list = ?2 AND m.msgid = t.parent " +
		    "UNION SELECT m.id, m.msgid, m.parent FROM t " +
		    "CROSS JOIN messages m ON m.list = ?2 AND m.parent = t.msgid " +
		    `LIMIT ${MAX_THREAD}) ` +
		    `SELECT ${BRIEF}, m.msgid, m.parent, ` +
		    "substr(m.body, 1, ?3) AS body FROM messages m WHERE m.id IN " +
		    "(SELECT id FROM t) ORDER BY m.sent, m.id")
		    .bind(id, list, max).all<Row>()).results;
	}

	async held(): Promise<Held[]> {
		return (await this.db.prepare("SELECT m.list AS list, " +
		    "sum(m.messages) AS messages, sum(m.messages > 0) AS " +
		    "months, sum(m.index_due = 0 AND m.parser <> 0) AS settled, " +
		    "sum(m.problem IS NOT NULL) AS problems, " +
		    "max(m.checked) AS checked, max(m.arrived) AS arrived, " +
		    "(SELECT min(sent) FROM messages x WHERE x.list = m.list) " +
		    "AS first, (SELECT max(sent) FROM messages x " +
		    "WHERE x.list = m.list) AS last FROM months m " +
		    "GROUP BY m.list").all<Held>()).results;
	}
}
