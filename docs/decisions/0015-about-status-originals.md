# 0015. What we do, how it is going, and the originals

- **Status:** Accepted. Joe proposed it (1 January 2027)
- **Recorded:** 1 January 2027

## Decision

- **Footer.** Every page of Antiquery links to About, Contribute and Status.
  The words of the first two are as Joe edited them: change them with him.
- **`/status`** has each list that Antiquery shows, in its collection: where
  it came from, whether it is as it should be, when something new last
  arrived, its first and last messages and how many there are. Nobody has to
  ask whether we are still fetching.
- **When something new arrived** is when a month's file was fetched that held
  more messages than we had for that month. It is kept in `months.arrived`. A
  file fetched again with nothing new in it, which is what Mailman 3 gives
  every day, does not count, nor does a message taken out. Files fetched
  before this was kept count as arriving when they were last asked for,
  except December 2026's, which are not known.
- **A list is late** 36 hours after any of its months was last asked for. The
  crawler asks for a day's news before it asks for anything older, so that is
  as good as when it last asked for news. A list is waiting
  for its server while the crawler is leaving that server alone. The page
  does not say what the server answered.
- **Originals.** An archive that is given to us is kept exactly as received,
  with a JSON file beside it that says what it is and where it came from
  ([given.md](../given.md)). It is not served.
