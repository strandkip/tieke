# 0001. TypeScript on Cloudflare Workers

- **Status:** Proposed
- **Recorded:** 30 December 2026

## Decision

tīeke is written in TypeScript and runs on Cloudflare Workers, on the
maintainer's Workers Paid account. It is deployed with wrangler from
GitHub Actions, as korimako, whēkau and rootchanges are.

## Reason

As for korimako and whēkau (their decisions 0001): this is a hosted
service, which has to run somewhere agents' MCP clients can reach,
without a machine to look after. Workers also has what the index needs:
R2 for files, and D1, which is SQLite, with its full-text search.

The parts of the conventions that still apply are kept: the ISC licence
in every source file, the disclosure, `make test`, POSIX make, and no
GNU extensions in the Makefile.
