# Deploying tīeke

This takes tīeke from nothing to a working MCP connector. It is done
once. After that, every push to `main` that passes the tests is deployed
by GitHub Actions, which applies any new D1 migrations first.

The crawler starts with the first deploy, and its User-Agent points at
https://tieke.mcp.strandkip.nl/crawler, so the name comes before the
deploy. Cloudflare's dashboard changes often, so expect the odd menu to
have moved.

## 1. The bucket

In https://dash.cloudflare.com, **Storage & databases**, **R2 object
storage**, **Create bucket**, named exactly `tieke`, location automatic,
default storage class Standard. Leave public access off.

## 2. The database

**Storage & databases**, **D1 SQL database**, **Create database**, named
exactly `tieke`. Its page shows a **Database ID**, a UUID. It is not a
secret: it is `database_id` in `wrangler.jsonc`, and has to be on `main`
before the deploy.

## 3. A placeholder Worker, and the name

**Compute**, **Workers & Pages**, **Create application**, **Start with
Hello World!**, named exactly `tieke`. The first deploy replaces its code.

Then, in that Worker, **Settings**, **Domains & Routes**, **Add**, **Custom
domain**: `tieke.mcp.strandkip.nl`. A custom domain added in the dashboard
survives wrangler's deploys.

## 4. Merge

Merge the pull request. The **CI** run's **test** job passes, and its
**deploy** job fails, because it has no token yet. The next step gives it
one and runs it again.

## 5. The deploy token

In a clone of strandkip/conventions, on a machine with curl, jq and a
signed-in gh(1):

    tools/deploy-token tieke+d1+r2

It prints a link that makes a token for it to work with, asks for that
token, and does the rest: the `production` environment that only `main`
can use, the Worker's own token, and the deploy.

## 6. Check that it works

    curl https://tieke.mcp.strandkip.nl/crawler

prints what the crawler does. After five minutes or so,

    curl -s -H 'content-type: application/json' \
        -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"dns_mail_lists","arguments":{}}}' \
        https://tieke.mcp.strandkip.nl/mcp

says how many messages are held. If it says that the crawler is waiting,
it also says why. The whole archive takes about eight and a half hours.

## 7. Add it to Claude

At https://claude.ai/customize/connectors, **Add custom connector**,
named `tieke`, URL `https://tieke.mcp.strandkip.nl/mcp`, no OAuth.

## The pages for reading

Decision 0009. They are on a host name of their own, `READING_HOST` in
`wrangler.jsonc`. In the `tieke` Worker, **Settings**, **Domains &
Routes**, **Add**, **Custom domain**: that name.

`READING_OPEN`, beside it, says who may read them. A change takes effect
when it is merged:

- `no`: nobody. Every page answers "not open yet".
- `unlisted`: anyone who knows the address. Robots are told to keep out.
- `yes`: everybody, search engines included. As it has
  been since 30 December 2026. robots.txt closes only `/search`.

`ASKS_PER_DAY`, there too, is how many questions the model answers in a day,
for everybody together (decision 0011). `0` turns questions off. Workers AI
needs nothing set up in the dashboard.

## Stopping the crawler

In the `tieke` Worker, **Settings**, **Trigger events**, delete the cron
trigger. Searches go on working. The next deploy puts it back, so take
`triggers` out of `wrangler.jsonc` too if it is to stay stopped.
