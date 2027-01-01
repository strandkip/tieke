# An archive that was given to us

Some lists have no archive to fetch from, only mailbox files that somebody
kept. namedroppers is the first (decision 0012). They are put in by hand.
Mail never goes into this repository, nor do the files.

1. Unpack the files into an empty directory. Then, with Node.js 22.13 or
   later, from this repository:

       node --experimental-strip-types tools/mailboxes.ts \
           namedroppers.tar /path/to/files/*

   It says how many messages it found, in how many months, and names any
   file with no messages in it.

2. In https://dash.cloudflare.com, **Storage & databases**, **R2 object
   storage**, **tieke**: open the folder `given`, or make it with **Add
   folder**, and then **Upload**, **Upload files**, `namedroppers.tar`. Its
   name is the list's, with `.tar`.

3. Within a minute the Worker files its months, and then indexes one a
   minute, newest first. `dns_mail_lists` says how many messages it has. If
   the file is no use, it says that there is one that could not be used.

To put in a better copy, upload it under the same name: its months take the
place of those there. A month that is not in it stays as it was. A message's
page is numbered by its month and its place in it, so a copy with more
messages in a month moves the pages of those after them.

## The original

What is in `given` has been through the tool. Keep the archive exactly as it
was received too, in R2 as `originals/LIST/FILE`, and beside it
`originals/LIST/FILE.json`, which says what it is and where it came from
(Joe, 1 January 2027):

- `file`, `bytes`, `sha256`: the file, and how to tell that it is unchanged;
- `what`, `list`: what it is, in a sentence, and the list's name here;
- `received`: `from` whom, `how`, and on what `date`;
- `credit`: whether the giver may be named, and who said so;
- `contents`: its first and last messages, its formats and its gaps;
- `used_for`: the file made from it, its `sha256`, and with what.

The Worker never serves what is in `originals`.
