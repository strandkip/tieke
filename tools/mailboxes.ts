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
 * Makes an archive that was given to us as mailbox files into the one file
 * that the Worker reads (docs/given.md, decision 0012):
 *
 *	node --experimental-strip-types tools/mailboxes.ts OUT.tar FILE ...
 *
 * It reads three kinds of mailbox, which one file may mix: TOPS-20's,
 * LISTSERV's and Unix's. It writes a tar file with a gzipped mbox for each month, in
 * UTF-8, in the order the messages came, and says what it found. A FILE may
 * be gzipped. Nothing in a message is changed but its encoding, and a > before
 * a line that begins with "From "; and one that is an answer, by its subject,
 * but has lost the header saying to what, gets an X-Tieke-Thread header.
 */

import { createHash } from "node:crypto";
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { when, who } from "../src/mailbox.ts";

export interface Found {
	/* When it came, in seconds since 1970. */
	came: number;
	/* Its headers and body, a character for each octet. */
	raw: string;
}

/* " 4-Mar-83 12:32:45-PST,1242;000000000001": when, how long, and flags. */
const TOPS20 =
    /^ ?([0-9]{1,2}-[A-Z][a-z]{2}-[0-9]{2} [0-9:]{8}(?:-[A-Z]{3})?),[0-9]+;[0-9]{12}/;
const UNIX =
    /^From \S+ +[A-Z][a-z]{2} ([A-Z][a-z]{2}) +([0-9]{1,2}) ([0-9:]{8}) ([0-9]{4})\s*$/;
const LISTSERV = /^={73}$/;

/* The messages in one mailbox file, given a character for each octet. */
export function messages(text: string): Found[] {
	const lines = text.replace(/\r\n/g, "\n").split("\n");
	const starts: { at: number; body: number; came: number | null }[] = [];
	lines.forEach((l, i) => {
		const next = lines[i + 1] ?? "";
		const t = TOPS20.exec(l);
		if (t !== null)
			starts.push({ at: i, body: i + 1, came: when(t[1]) });
		else if (LISTSERV.test(l) && next.startsWith("Date: "))
			starts.push({ at: i, body: i + 1, came: when(next) });
		else if (l.startsWith("From ") && (i === 0 || lines[i - 1] === "") &&
		    /^(?:>?From |[A-Za-z-]+:)/.test(next)) {
			const u = UNIX.exec(l);
			if (u !== null)
				starts.push({ at: i, body: i + 1,
				    came: when(`${u[2]} ${u[1]} ${u[4]} ${u[3]}`) });
		}
	});
	let last = 0;
	return starts.map((s, n) => {
		/* One whose date cannot be read came when the one before did. */
		last = s.came ?? last;
		return { came: last, raw: lines.slice(s.body,
		    starts[n + 1]?.at ?? lines.length).join("\n").trimEnd() };
	});
}

/* A message's text. Old ones say nothing of how they are encoded. */
export function utf8(raw: string): string {
	const b = Buffer.from(raw, "latin1");
	const said = /charset="?([A-Za-z0-9_-]{1,40})/i.exec(raw)?.[1] ?? "";
	if (!/^iso-2022-/i.test(said) || !raw.includes("\x1b"))
		try {
			return new TextDecoder("utf-8", { fatal: true, ignoreBOM: false })
			    .decode(b);
		} catch {
			/* It is something older. */
		}
	try {
		if (!/^(?:utf-?8|us-ascii)$/i.test(said))
			return new TextDecoder(said).decode(b);
	} catch {
		/* There is no such encoding. */
	}
	return new TextDecoder("windows-1252").decode(b);
}

type Field = (name: string) => string;

function fields(raw: string): Field {
	const h = raw.split("\n\n", 1)[0].replace(/\n[ \t]+/g, " ");
	return (name) => new RegExp(`^${name}:(.*)$`, "im").exec(h)?.[1]
	    .trim() ?? "";
}

const idIn = (s: string): string | null => /<[^<>\s]+>/.exec(s)?.[0] ?? null;

/* What tells two copies of a message from two messages. */
function keys(raw: string, field: Field): string[] {
	const id = idIn(field("message-id"));
	const date = when(field("date"));
	/* The body goes in too: some people send two things in a second. */
	const body = createHash("sha256").update(raw.slice(raw.indexOf("\n\n"))
	    .replace(/^-------$/m, "").replace(/\s+/g, "")).digest("hex");
	return [...id === null ? [] : [id],
	    `${who(field("from")).address.toLowerCase()} ${date} ${body}`];
}

/* How long a subject may rest before an answer to it begins it afresh. */
const REST = 90 * 86400;

/*
 * Works out which message began the thread that one is in. This copy of
 * namedroppers has no In-Reply-To or References from 1999 on, so for those
 * it goes by the subject: an answer is put under the first message with the
 * same one, not under the one it answers, which cannot be known.
 */
class Threads {
	private readonly begun = new Map<string,
	    { id: string | null; last: number }>();

	/* The Message-ID to put an answer under, or null. */
	place(field: Field, came: number): string | null {
		const tags = /^(?:\s*\[[^\]]{1,60}\])+/;
		let bare = field("subject").replace(tags, "").trim();
		const answer = /^re\s*(?:\[[0-9]+\])?:/i.test(bare);
		for (let was = ""; was !== bare;) {
			was = bare;
			bare = bare.replace(/^(?:re|fwd?)\s*(?:\[[0-9]+\])?:/i, "")
			    .replace(tags, "").trim();
		}
		bare = bare.replace(/\s+/g, " ").toLowerCase();
		if (bare === "")
			return null;
		const t = this.begun.get(bare);
		if (!answer || t === undefined || came - t.last > REST) {
			this.begun.set(bare, { id: idIn(field("message-id")),
			    last: came });
			return null;
		}
		t.last = came;
		const said = idIn(field("in-reply-to")) ?? idIn(field("references"));
		return said === null ? t.id : null;
	}
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug",
    "Sep", "Oct", "Nov", "Dec"];

/* Each month's messages as one mbox, and how many were there twice. */
export function byMonth(all: Found[]): { months: Map<string, string>;
    messages: number; twice: number } {
	const seen = new Set<string>();
	const months = new Map<string, string[]>();
	const threads = new Threads();
	let twice = 0;
	/* Sorting keeps those of the same second in the order they had. */
	for (const m of [...all].sort((a, b) => a.came - b.came)) {
		const field = fields(m.raw);
		const ks = keys(m.raw, field);
		if (ks.some((k) => seen.has(k))) {
			twice++;
			continue;
		}
		ks.forEach((k) => seen.add(k));
		const d = new Date(m.came * 1000);
		const month = d.toISOString().slice(0, 7);
		const under = threads.place(field, m.came);
		const line = `From archive ${DAYS[d.getUTCDay()]} ` +
		    `${MONTHS[d.getUTCMonth()]} ` +
		    `${String(d.getUTCDate()).padStart(2)} ` +
		    `${d.toISOString().slice(11, 19)} ${d.getUTCFullYear()}\n` +
		    (under === null ? "" : `X-Tieke-Thread: ${under}\n`);
		months.set(month, [...months.get(month) ?? [], line +
		    utf8(m.raw).replace(/^(?=>*From )/gm, ">") + "\n\n"]);
	}
	return { months: new Map([...months].sort().map(([k, v]) =>
	    [k, v.join("")])), messages: all.length - twice, twice };
}

export function tar(files: { name: string; body: Uint8Array }[]): Buffer {
	const out: Buffer[] = [];
	for (const f of files) {
		const h = Buffer.alloc(512);
		h.write(f.name, 0);
		h.write("0000644\0" + "0000000\0".repeat(2) +
		    `${f.body.length.toString(8).padStart(11, "0")}\0` +
		    `${"0".repeat(11)}\0` + " ".repeat(8) + "0", 100);
		h.write("ustar\0" + "00", 257);
		h.write(`${h.reduce((a: number, b: number) => a + b, 0).toString(8)
		    .padStart(6, "0")}\0 `, 148);
		out.push(h, Buffer.from(f.body),
		    Buffer.alloc((512 - f.body.length % 512) % 512));
	}
	return Buffer.concat([...out, Buffer.alloc(1024)]);
}

if (process.argv[1] !== undefined &&
    realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const [to, ...from] = process.argv.slice(2);
	if (from.length === 0) {
		console.error("usage: mailboxes.ts OUT.tar FILE ...");
		process.exit(1);
	}
	const all = from.flatMap((f: string) => {
		const b = readFileSync(f);
		const ms = messages((b[0] === 0x1f && b[1] === 0x8b ?
		    gunzipSync(b) : b).toString("latin1"));
		if (ms.length === 0)
			console.error(`${f}: no messages in it`);
		return ms;
	});
	const r = byMonth(all);
	writeFileSync(to, tar([...r.months].map(([month, text]) =>
	    ({ name: `${month}.mbox.gz`, body: gzipSync(text) }))), { flag: "wx" });
	const names = [...r.months.keys()];
	console.log(`${r.messages} messages in ${names.length} months, ` +
	    `${names[0]} to ${names.at(-1)}; ${r.twice} more were there twice`);
}
