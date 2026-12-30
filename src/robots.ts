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
 * robots.txt, as RFC 9309 has it: the group for our own name if there
 * is one, or else the group for *; the longest matching rule wins, and
 * allow wins a tie.
 */

/* What the crawler calls itself in robots.txt and in its User-Agent. */
export const TOKEN = "tieke";

/* RFC 9309 section 2.5: at least 500 KiB must be read. */
export const MAX_ROBOTS = 512 * 1024;

interface Rule {
	allow: boolean;
	path: string;
}

/* Percent-encodes what a path may not hold, so that both sides agree. */
function normal(path: string): string {
	return path.replace(/[^\x21-\x7e]/gu, (c) => {
		try {
			return encodeURIComponent(c);
		} catch {
			return "%EF%BF%BD";
		}
	}).replace(/%[0-9a-f]{2}/gi, (x) => {
		const c = String.fromCharCode(parseInt(x.slice(1), 16));
		return /[A-Za-z0-9._~-]/.test(c) ? c : x.toUpperCase();
	});
}

function rules(text: string): Rule[] {
	const ours: Rule[] = [];
	const any: Rule[] = [];
	let named = false;
	let agents: string[] = [];
	let inRules = false;
	for (const raw of text.slice(0, MAX_ROBOTS).replace(/^\ufeff/, "")
	    .split(/\r\n|\r|\n/)) {
		const line = raw.split("#", 1)[0];
		const colon = line.indexOf(":");
		if (colon < 0)
			continue;
		const k = line.slice(0, colon).trim().toLowerCase();
		const v = line.slice(colon + 1).trim();
		if (k === "user-agent") {
			if (inRules)
				agents = [];
			inRules = false;
			const a = v === "*" ? v :
			    (/^[A-Za-z_-]+/.exec(v)?.[0] ?? "").toLowerCase();
			agents.push(a);
			named ||= a === TOKEN;
		} else if (k === "allow" || k === "disallow") {
			inRules = true;
			/* An empty rule matches nothing. */
			if (v === "")
				continue;
			const r = { allow: k === "allow", path: normal(v) };
			if (agents.includes(TOKEN))
				ours.push(r);
			if (agents.includes("*"))
				any.push(r);
		}
	}
	return named ? ours : any;
}

/* Whether a rule's path, with its * and final $, matches. */
function matches(rule: string, path: string): boolean {
	const anchored = rule.endsWith("$");
	const parts = (anchored ? rule.slice(0, -1) : rule).split("*");
	if (!path.startsWith(parts[0]))
		return false;
	let at = parts[0].length;
	for (let i = 1; i < parts.length; i++) {
		if (anchored && i === parts.length - 1)
			return path.length - parts[i].length >= at &&
			    path.endsWith(parts[i]);
		const found = path.indexOf(parts[i], at);
		if (found < 0)
			return false;
		at = found + parts[i].length;
	}
	return !anchored || at === path.length;
}

export function allowed(robots: string, path: string): boolean {
	const p = normal(path);
	let best: Rule | null = null;
	for (const r of rules(robots))
		if (matches(r.path, p) && (best === null ||
		    r.path.length > best.path.length ||
		    (r.path.length === best.path.length && r.allow)))
			best = r;
	return best === null || best.allow;
}
