# The app is called MalÖrpenCode; the ids that hold its data keep the old name

The app was called OpenLört up to version 0.1.0. From 0.2.0 it is MalÖrpenCode wherever a person
or Claude reads the name, `MalOrpenCode` where only plain letters work (the app's file, its
program, the repository) and `malorpencode` for packages, environment variables and the names the
app gives its own things inside a page. `src/shared/brand.ts` holds all three, the code reads them
there, and `tests/unit/brand.test.ts` holds the packaging files to them.

These names stay as they were, because each one is the address of something the user already has:

- the data folder, `~/Library/Application Support/OpenLort`, and `openlort.db` in it: projects, the
  session index, bar tabs, badges and settings. Electron's single-instance lock lives there too, so
  an old and a new copy of the app can't be open on the same data at once;
- the session tag `openlort`, which is how the index is rebuilt from Claude Code's own records;
- the browser's MCP server, `openlort_browser`: it is part of its tools' names, which are in stored
  transcripts and in permission rules the user has saved;
- the bundle id, `dev.rockey.openlort`, under which macOS keeps the window's state, notification
  settings and permissions;
- the start page's scheme, `lortle://`, which was never the app's name.

Decision records before this one keep the name the app had when they were written.

## Considered options

- **Move the data to a folder with the new name.** It buys a tidier path and costs a migration that
  can fail halfway on the only copy of the user's data, and an old copy of the app would start
  empty beside it.
- **Rename the ids and accept both.** The tag and the server's name would need the old spelling read
  for as long as any old transcript or rule exists, which is forever.

## Consequences

- macOS shows the Ö only from a localized `InfoPlist.strings`, and only while the bundle's plain
  display name matches its file name; `electron-builder.yml` sets both.
- A new id that holds data gets the new name; the list above doesn't grow.
- Changing anything on the list needs a migration of what it points at and a new decision record.
