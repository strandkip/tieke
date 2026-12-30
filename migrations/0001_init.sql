-- The index of the archives, and the crawler's notes. R2 holds the
-- originals, and all of this but "withheld" can be made again from them.

CREATE TABLE messages (
	id INTEGER PRIMARY KEY,		-- list, month and place: rowId()
	list TEXT NOT NULL,
	month TEXT NOT NULL,		-- YYYY-MM
	seq INTEGER NOT NULL,		-- its place in the month's file
	page TEXT,			-- its page's number, if known
	sent INTEGER NOT NULL,		-- seconds since 1970
	author TEXT NOT NULL,
	address TEXT NOT NULL,		-- "name at example.org"
	subject TEXT NOT NULL,
	msgid TEXT,
	parent TEXT,			-- the Message-ID it answers
	body TEXT NOT NULL
);
CREATE INDEX messages_month ON messages (list, month, seq);
CREATE INDEX messages_sent ON messages (list, sent);
CREATE INDEX messages_msgid ON messages (list, msgid);
CREATE INDEX messages_parent ON messages (list, parent);

-- What is searched. Its body leaves out the lines a message quotes, so
-- it is not a copy of the messages table's.
CREATE VIRTUAL TABLE words USING fts5 (
	subject, author, body,
	tokenize = 'porter unicode61 remove_diacritics 2'
);

CREATE TABLE months (
	list TEXT NOT NULL,
	month TEXT NOT NULL,
	checked INTEGER NOT NULL,	-- milliseconds since 1970
	modified TEXT,			-- Last-Modified, as sent
	etag TEXT,
	index_due INTEGER NOT NULL DEFAULT 0,	-- 1: fetch its date index
	-- The reading it was indexed with. A month with no file has
	-- nothing to index, which is -1.
	parser INTEGER NOT NULL DEFAULT -1,
	messages INTEGER NOT NULL DEFAULT 0,
	problem TEXT,			-- why a file of its was no use
	PRIMARY KEY (list, month)
);

-- Messages taken down on request, by Message-ID: docs/removals.md.
CREATE TABLE withheld (
	list TEXT NOT NULL,
	msgid TEXT NOT NULL,
	PRIMARY KEY (list, msgid)
);

CREATE TABLE state (
	k TEXT PRIMARY KEY,
	v TEXT NOT NULL
);
