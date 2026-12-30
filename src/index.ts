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

/* The Worker's entry point: the pages and MCP, and the crawler. */

import { type Env, handleRequest } from "./app.ts";
import { step, userAgent } from "./crawl.ts";
import { VERSION } from "./mcp.ts";
import { Store } from "./store.ts";

export default {
	fetch(req: Request, env: Env): Promise<Response> {
		return handleRequest(req, env, Date.now());
	},
	async scheduled(_c: ScheduledController, env: Env): Promise<void> {
		await step({
			fetch: (url, init) => fetch(url, init),
			store: new Store(env.DB, env.ARCHIVE),
			now: Date.now(),
			userAgent: userAgent(VERSION),
		});
	},
} satisfies ExportedHandler<Env>;
