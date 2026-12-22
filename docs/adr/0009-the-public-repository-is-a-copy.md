# The public repository is a copy, without the history

The app is developed in a private repository, whose history holds personal details: they are out of
the files now, but a commit keeps what it had. The public repository is therefore an output of the
private one, not a mirror of it. `scripts/public-copy.ts` puts the files of the private `main` in a
folder and commits them once, by the public account, at GitHub's noreply address and in UTC. Each
later copy is one more commit on top of the last. Copies go one way, and a person pushes them.

The script commits nothing when it finds something private, in a file, a file's name or the message:
the owner's name or any part of it, this Mac's names and temp folder, another name or address from the
history, an email address, a key, a sign-in's expiry date, or one of the words in
`.git/info/private-words`. That list is in the git folder because a list of private words can't be in
the files that go out. Without it the script refuses, since it can't tell what it would miss. A file
that isn't text can't be searched, so only the README's picture may be one, and a person has to say
they looked at each new one.

Then it checks its own work: the copy holds exactly the files of `main` and none of the private
repository's commits. Before a later copy it also checks that the public files are ones `main` has
had, so a change someone made over there stops it and isn't lost.

## Considered options

- **Make this repository public.** Its history goes with it, and history can't be called back once
  someone has cloned it.
- **Rewrite the history, then publish it.** Every commit's files, names and messages would have to be
  cleaned and then trusted, pull requests and all, and one miss is public for good. Files alone can
  be searched whole before every copy.
- **Develop in public from now on.** Recordings, screenshots and half-finished work would go out as
  they are made, before anyone has looked at them.
- **Copy from an Action on every merge.** The Mac's own names and the private words would have to be
  on GitHub to be searched for, and nobody would look at the picture.

## Consequences

- The public repository shows what changed between copies, not why: that stays in the pull requests
  here.
- A pull request there can't be merged there. Its change goes in here first and arrives with the next
  copy, with credit to who wrote it. The README says so.
- The public repository is never a remote of this one, so a push can't take the history there by
  mistake.
- The search finds what it knows to look for. A new project's name is only found once it is on the
  list.
- The tests and recordings are public too: they make up their people, and put anything that looks
  private together as they run.
