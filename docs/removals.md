# Taking a message out

A message that its archive removes goes from here when its month is next
checked: within a day for the current month, and within a year for an old
one. This is for when somebody asks for one sooner.

Withholding keeps a message out of searches, threads and months, however
often its month is indexed again. The file it came in stays in R2, which
nobody can reach through tīeke.

1. In https://dash.cloudflare.com, **Storage & databases**, **D1 SQL
   database**, **tieke**, **Console**.
2. Find the message's Message-ID from its link. For
   `.../2008-July/002918.html`:

       SELECT msgid, author, subject FROM messages
       WHERE list = 'dns-operations' AND month = '2008-07'
       AND page = '002918';

   For one of RIPE's, `.../message/HASH/`, the page is the hash, and the
   month can be left out.

3. Withhold it, and have its month indexed again, which happens within a
   minute or two:

       INSERT INTO withheld (list, msgid)
       VALUES ('dns-operations', 'THE-MESSAGE-ID');

       UPDATE months SET parser = 0
       WHERE list = 'dns-operations' AND month = '2008-07';

4. The first query should now find nothing.

`withheld` is the one table that cannot be made again from R2, so if
the database is ever replaced, copy it first. A message without a
Message-ID, as some of namedroppers' have, goes by its page instead: put
`page 1983030001` where the Message-ID would be. Replies that quote a message are
messages of their own.

To have a whole month fetched again, for a removal that the archive has
already made:

    DELETE FROM months WHERE list = 'dns-operations' AND month = '2008-07';
