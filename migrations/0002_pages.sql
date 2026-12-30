-- A link to a Mailman 3 archive's message does not say its month.

CREATE INDEX messages_page ON messages (list, page);
