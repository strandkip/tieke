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
 * Reading a Mailman 3 archive (HyperKitty). It gives any span of dates as
 * an mbox, so a month is one request, and a message's page is addressed
 * by a hash of its Message-ID, so nothing has to be lined up.
 *
 * HyperKitty makes each message again from its database: always
 * multipart/mixed, with the text first and then what was attached to it.
 *
 * As in pipermail.ts, nothing here throws, and the work is bounded.
 */

import { header, MAX_MESSAGE, type Message, parseMbox } from "./pipermail.ts";

/* From liman@example.org Wed May  5 16:28:01 1999: when it was archived. */
export const SEPARATOR = new RegExp("^From \\S.* (?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) " +
    "(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) ([ 0-9][0-9]) " +
    "([0-9]{2}):([0-9]{2}):([0-9]{2}) ([0-9]{4})$");

/* The most parts of a message that are looked at. */
export const MAX_PARTS = 100;

/*
 * The most of a part that is decoded. A character may take nine to
 * write, so this still gives more than is kept.
 */
const MAX_PART = 10 * MAX_MESSAGE;

/* Lines put together, as far as MAX_PART. */
export function join(lines: string[]): string {
	let size = 0;
	let n = 0;
	while (n < lines.length && size <= MAX_PART)
		size += lines[n++].length + 1;
	return lines.slice(0, n).join("\n").slice(0, MAX_PART);
}

/* Name <name@example.org>, or an address alone. */
function from(value: string): { address: string; author: string } {
	const v = value.trim();
	const at = v.endsWith(">") ? v.lastIndexOf("<") : -1;
	/* As pipermail shows it, so that nobody's address is easy pickings. */
	const address = header(at < 0 ? v : v.slice(at + 1, -1))
	    .replaceAll("@", " at ");
	const author = at < 0 ? "" :
	    header(v.slice(0, at)).replace(/^"(.*)"$/, "$1");
	return { address, author: author === "" ? address : author };
}

function bytes(s: string): Uint8Array {
	return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

/* Base64 goes by fours; what was cut in the middle of one is dropped. */
const whole = (s: string) => s.length % 4 === 0 || s.length < MAX_PART / 2 ?
    s : s.slice(0, s.length & ~3);

export function decode(text: string, encoding: string, charset: string):
    string {
	try {
		const d = new TextDecoder(charset);
		if (encoding === "base64")
			return d.decode(bytes(atob(whole(text.replace(/\s+/g, "")))));
		if (encoding === "quoted-printable")
			return text.replace(/=\n/g, "")
			    .replace(/(?:=[0-9a-f]{2})+/gi, (run) => d.decode(
			    bytes(run.slice(1).split("=").map((h) =>
			    String.fromCharCode(parseInt(h, 16))).join(""))));
	} catch {
		/* Shown as it came. */
	}
	return text;
}

interface Part {
	type: string;
	name: string;
	text: () => string;
}

function part(lines: string[]): Part {
	const blank = lines.indexOf("");
	const end = blank < 0 ? lines.length : blank;
	const h = lines.slice(0, end).join("\n").slice(0, 10000)
	    .replace(/\n[ \t]/g, " ");
	const field = (name: string) => h.split("\n").find((l) =>
	    l.toLowerCase().startsWith(`${name}:`))?.slice(name.length + 1)
	    .trim() ?? "";
	const type = field("content-type");
	const file = /name="([^"]*)"/i.exec(
	    `${field("content-disposition")} ${type}`);
	return {
		type: type.split(";", 1)[0].trim().toLowerCase(),
		name: file === null ? "" : header(file[1]).slice(0, 200),
		text: () => decode(join(lines.slice(end + 1)),
		    field("content-transfer-encoding").toLowerCase(),
		    /charset="?([^"\s;]{1,40})/i.exec(type)?.[1] ?? "utf-8"),
	};
}

/* A message's text, with a line for anything attached to it. */
function body(type: string, lines: string[]): string {
	const b = /boundary="([^"]{1,200})"/i.exec(type.slice(0, 5000));
	if (b === null)
		return lines.join("\n");
	const parts: Part[] = [];
	let at = -1;
	for (let i = 0; i < lines.length && parts.length < MAX_PARTS; i++) {
		if (!lines[i].startsWith(`--${b[1]}`))
			continue;
		const rest = lines[i].slice(b[1].length + 2).trimEnd();
		if (rest !== "" && rest !== "--")
			continue;
		if (at >= 0)
			parts.push(part(lines.slice(at, i)));
		at = i + 1;
		if (rest === "--") {
			at = -1;
			break;
		}
	}
	/* One cut short still has something to say. */
	if (at >= 0 && parts.length < MAX_PARTS)
		parts.push(part(lines.slice(at)));
	const plain = parts.find((p) => p.type === "text/plain" && p.name === "");
	const text = plain?.text().replace(/\r\n?/g, "\n").trimEnd() ?? "";
	/* With text, HTML is the same again, so it is not mentioned. */
	const other = parts.filter((p) => p !== plain &&
	    !(p.type === "text/html" && text !== ""))
	    .map((p) => `${p.name || "unnamed"} (${header(p.type).slice(0, 100)})`);
	return text + (other.length === 0 ? "" :
	    `\n\n[Attached, and not held here: ${other.join(", ")}]`);
}

export function parseExport(text: string): Message[] {
	return parseMbox(text, SEPARATOR, (h, lines, archived) => {
		/* The Date header has when it was sent, and is made afresh. */
		const sent = Date.parse(h.get("date") ?? "") / 1000;
		return { ...from(h.get("from") ?? ""),
		    sent: Number.isNaN(sent) ? archived : Math.floor(sent),
		    body: body(h.get("content-type") ?? "", lines) };
	});
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/* Mailman 3's name for a message: its Message-ID's SHA-1, in base32. */
export async function hashOf(msgid: string): Promise<string> {
	const sum = new Uint8Array(await crypto.subtle.digest("SHA-1",
	    new TextEncoder().encode(msgid)));
	let out = "";
	for (let i = 0; i < 160; i += 5) {
		const two = sum[i >> 3] << 8 | (sum[(i >> 3) + 1] ?? 0);
		out += BASE32[two >> (11 - (i & 7)) & 31];
	}
	return out;
}

export async function addHashes(ms: Message[]): Promise<void> {
	for (const m of ms)
		m.page = m.msgid === null ? null : await hashOf(m.msgid);
}
