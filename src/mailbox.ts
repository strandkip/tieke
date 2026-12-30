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
 * Reading an archive that was given to us as mailbox files (decision
 * 0012). tools/mailboxes.ts makes them into one kind of mbox, in UTF-8,
 * with a file for each month; this reads that. Messages are otherwise as
 * they were received, from 1983 on, so their dates and addresses take many
 * forms, and from about 1993 there is MIME of every kind.
 *
 * As in pipermail.ts, nothing here throws, and the work is bounded.
 */

import { decode, join, MAX_PARTS, SEPARATOR } from "./hyperkitty.ts";
import { header, type Message, parseMbox } from "./pipermail.ts";
import { entities } from "./text.ts";

const MONTHS = "janfebmaraprmayjunjulaugsepoctnovdec";

/* Hours from UTC. The letters are as RFC 822 and old hosts used them. */
const ZONES: { [k: string]: number } = { UT: 0, UTC: 0, GMT: 0, Z: 0,
    WET: 0, BST: 1, MET: 1, CET: 1, MEZ: 1, MST: -7, EST: -5, EDT: -4,
    CST: -6, CDT: -5, MDT: -6, PST: -8, PDT: -7, HST: -10, JST: 9, KST: 9,
    CEST: 2, EET: 2, EEST: 3, MEST: 2, MESZ: 2 };

/*
 * When a Date header says, in seconds since 1970, or null: 4 Mar 1983
 * 1232-PST, 14-Mar-83 18:53:33-PST, Fri, 1 Mar 1996 14:37:25 +0900. A time
 * without a zone that we know is taken as UTC.
 */
export function when(v: string): number | null {
	const m = new RegExp("\\b([0-9]{1,2})[ -]([a-z]{3})[a-z]{0,6}[ -]" +
	    "([0-9]{4}|[0-9]{2})[ ,]{1,3}([0-9]{1,2}):?([0-9]{2})" +
	    "(?::([0-9]{2}))?(?:\\.[0-9]{1,6})?[ -]{0,3}" +
	    "([+-]?[0-9]{4}|[a-z]{1,4})?\\b", "i").exec(v.slice(0, 200)
	    .replace(/\s+/g, " "));
	if (m === null)
		return null;
	const month = MONTHS.indexOf(m[2].toLowerCase()) / 3;
	const [day, hour, minute, second] = [m[1], m[4], m[5], m[6] ?? "0"]
	    .map(Number);
	if (!Number.isInteger(month) || month < 0 || day < 1 || day > 31 ||
	    hour > 23 || minute > 59 || second > 60)
		return null;
	const year = Number(m[3]) + (m[3].length > 2 ? 0 :
	    Number(m[3]) < 70 ? 2000 : 1900);
	const zone = m[7] ?? "";
	let off = (ZONES[zone.toUpperCase()] ?? 0) * 60;
	if (/[0-9]/.test(zone)) {
		/* The pattern eats the - of -0800 as it does that of -PST. */
		const n = Number(zone.replace(/^[+-]/, ""));
		off = (Math.floor(n / 100) * 60 + n % 100) *
		    (/\+[0-9]{4}\b/.test(m[0]) ? 1 : -1);
	}
	return Date.UTC(year, month, day, hour, minute, second) / 1000 -
	    off * 60;
}

/*
 * How long before a message came its Date header may say, and how long
 * after: some took weeks, by way of a newsgroup, and some clocks were wrong.
 */
const LATE = 60 * 86400;
const EARLY = 2 * 86400;

/*
 * Name <name@example.org>, name@example.org (Name), an address alone, or
 * as in 1983: NAME at HOST.
 */
export function who(value: string): { address: string; author: string } {
	const v = value.trim().slice(0, 1000);
	const angle = v.endsWith(">") ? v.lastIndexOf("<") : -1;
	const round = angle < 0 && v.endsWith(")") ? v.indexOf("(") : -1;
	const [a, n] = angle >= 0 ? [v.slice(angle + 1, -1), v.slice(0, angle)] :
	    round > 0 ? [v.slice(0, round), v.slice(round + 1, -1)] : [v, ""];
	const address = header(a).replaceAll("@", " at ");
	const author = header(n).replace(/^"(.*)"$/, "$1").trim();
	return { address, author: author === "" ? address : author };
}

/* HTML without what is between <name and </name>, which nobody sees. */
function without(html: string, name: string): string {
	const low = html.toLowerCase();
	let out = "";
	let at = 0;
	for (;;) {
		const from = low.indexOf(`<${name}`, at);
		const to = from < 0 ? -1 : low.indexOf(`</${name}`, from);
		if (to < 0)
			return out + html.slice(at);
		/* The end tag itself goes with the rest of the tags. */
		out += html.slice(at, from);
		at = to;
	}
}

/* What a browser would show of a page of HTML, more or less. */
function words(html: string): string {
	return entities(["head", "style", "script"].reduce(without, html)
	    .replace(/\s+/g, " ")
	    .replace(/<(?:br|\/p|\/div|\/tr|\/li|\/h[1-6])\b[^>]{0,500}>/gi, "\n")
	    .replace(/<[a-z/!][^<>]{0,5000}>/gi, ""))
	    .replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

interface Reading {
	parts: number;
	attached: string[];
}

/* The text of a message, or of one part of it. */
function textOf(type: string, encoding: string, disposition: string,
    lines: string[], depth: number, r: Reading): string {
	const kind = (type.split(";", 1)[0].trim() || "text/plain")
	    .toLowerCase();
	const b = /boundary=(?:"([^"]{1,200})"|([^\s;"]{1,200}))/i.exec(type);
	if (kind.startsWith("multipart/") && b !== null && depth < 6) {
		const found = split(lines, b[1] ?? b[2], r);
		/* It says that it has parts, and has none. */
		if (found.length === 0)
			return join(lines);
		const all = found.map((p) => {
			const blank = p.indexOf("");
			const end = blank < 0 ? p.length : blank;
			const h = p.slice(0, end).join("\n").slice(0, 10000)
			    .replace(/\n[ \t]+/g, " ").split("\n");
			const field = (name: string) => h.find((l) =>
			    l.toLowerCase().startsWith(`${name}:`))
			    ?.slice(name.length + 1).trim() ?? "";
			return { type: field("content-type"),
			    encoding: field("content-transfer-encoding"),
			    disposition: field("content-disposition"),
			    lines: p.slice(end + 1) };
		});
		const read = (p: typeof all[0]) => textOf(p.type, p.encoding,
		    p.disposition, p.lines, depth + 1, r);
		if (kind !== "multipart/alternative")
			return all.map(read).map((t) => t.trimEnd())
			    .filter((t) => t !== "").join("\n\n");
		/* The same thing said several ways, the plainest first. */
		for (const p of all) {
			const t = read(p);
			if (t.trim() !== "")
				return t;
		}
		return "";
	}
	/* Of no use to a reader, or pointers to files long gone. */
	if (/^(?:message\/external-body|application\/(?:x-)?p(?:gp|kcs7)-signature)$/
	    .test(kind))
		return "";
	const file = /name=(?:"([^"]*)"|([^\s;"]+))/i
	    .exec(`${disposition} ${type}`.slice(0, 5000));
	if (depth > 0 && (/^attachment\b/i.test(disposition) ||
	    !/^(?:text|message)\//.test(kind))) {
		const name = file === null ? "" :
		    header(file[1] ?? file[2]).slice(0, 200);
		r.attached.push(`${name || "unnamed"} (${header(kind)
		    .slice(0, 100)})`);
		return "";
	}
	const how = encoding.trim().toLowerCase();
	const charset = /charset="?([^"\s;]{1,40})/i
	    .exec(type.slice(0, 5000))?.[1] ?? "utf-8";
	/* The list put its own footer, as it was, after what was encoded. */
	let end = lines.length;
	if (how === "base64") {
		const plain = lines.findIndex((l) =>
		    !/^[A-Za-z0-9+/]*={0,2}\s*$/.test(l));
		end = plain < 0 ? end : plain;
	}
	const t = [decode(join(lines.slice(0, end)), how, charset)
	    .replace(/\r\n?/g, "\n"), ...lines.slice(end)].join("\n");
	return kind === "text/html" ? words(t) : t;
}

/* The parts between a multipart's boundaries. */
function split(lines: string[], boundary: string, r: Reading): string[][] {
	const out: string[][] = [];
	let at = -1;
	for (let i = 0; i < lines.length && r.parts < MAX_PARTS; i++) {
		if (!lines[i].startsWith(`--${boundary}`))
			continue;
		const rest = lines[i].slice(boundary.length + 2).trimEnd();
		if (rest !== "" && rest !== "--")
			continue;
		if (at >= 0) {
			out.push(lines.slice(at, i));
			r.parts++;
		}
		at = rest === "" ? i + 1 : -1;
		if (at < 0)
			break;
	}
	/* One cut short still has something to say. */
	if (at >= 0 && r.parts++ < MAX_PARTS)
		out.push(lines.slice(at));
	return out;
}

export function parseMailbox(text: string): Message[] {
	return parseMbox(text, SEPARATOR, (h, quoted, came) => {
		/* A line that could be taken for a separator has a > before it. */
		const lines = quoted.map((l) =>
		    /^>+From /.test(l) ? l.slice(1) : l);
		const sent = when(h.get("date") ?? "");
		const r: Reading = { parts: 0, attached: [] };
		const body = textOf(h.get("content-type") ?? "",
		    h.get("content-transfer-encoding") ?? "", "", lines, 0, r)
		    .trimEnd();
		return { ...who(h.get("from") ?? ""),
		    sent: sent === null || came - sent > LATE ||
		    sent - came > EARLY ? came : sent, body: body + (r.attached.length === 0 ? "" :
		    `\n\n[Attached, and not held here: ${r.attached.join(", ")}]`) };
	}, "");
}

/*
 * A number for each message's page here, which has never had another: its
 * month, and its place in it.
 */
export function addNumbers(ms: Message[], month: string): void {
	for (const m of ms)
		m.page = month.replace("-", "") + String(m.seq).padStart(4, "0");
}

export interface File {
	name: string;
	body: Uint8Array;
}

/* The files in a tar file, or null if it is not whole. */
export function untar(tar: Uint8Array): File[] | null {
	const text = (at: number, n: number) => new TextDecoder()
	    .decode(tar.subarray(at, at + n)).replace(/\0[^]*$/, "").trim();
	const out: File[] = [];
	for (let at = 0; at + 512 <= tar.length;) {
		/* Two empty blocks end it. */
		if (tar[at] === 0)
			return tar.length >= at + 1024 &&
			    tar.subarray(at, at + 1024).every((b) => b === 0) ?
			    out : null;
		const size = text(at + 124, 12);
		if (!/^[0-7]{1,11}$/.test(size))
			return null;
		const n = parseInt(size, 8);
		out.push({ name: text(at, 100),
		    body: tar.subarray(at + 512, at + 512 + n) });
		at += 512 + Math.ceil(n / 512) * 512;
	}
	/* It was cut short, perhaps in the middle of a file. */
	return null;
}
