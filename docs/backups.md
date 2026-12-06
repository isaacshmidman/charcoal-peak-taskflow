# Backups, and putting one back

Everything the server holds is two things in one folder (the one
`TASKFLOW_DATA_DIR` names in `.env`): the database, `taskflow.sqlite`, and
the files people attached, `attachments/`. A backup is a copy of both as
they were at one moment.

## What happens by itself

The server makes a backup a day and keeps the last 14
(`backend/backup.js`). Each is a folder named for when it was made, in
UTC, inside the data folder:

```
<data folder>/backups/2026-11-15_03-12-40/
  taskflow.sqlite    the whole database
  attachments/…      every file that database refers to
  manifest.json      when it was made, and how many of each thing it holds
```

It looks once an hour and makes one when the newest is over a day old, so
a server that was off catches up. The log says so:

```
docker compose logs taskflow | grep backup
[zephyrly] [backup] made 2026-11-15_03-12-40: 3 people, 412 tasks, 58 notes, 37 files, 21.4 MB
[zephyrly] [backup] FAILED: …
```

`TASKFLOW_BACKUP_KEEP` changes how many are kept; `TASKFLOW_BACKUPS=false`
turns them off.

The admin also sees it in the app, under Settings → Server (on the main
Settings page, between "Your data" and "Account"). The first person who
signs up on a server is admin; accounts that came in by import are not,
and the server says so at startup (`[admin] None of the … accounts is an
admin`). To see who is, and make yourself one:

```
docker compose exec taskflow node backend/scripts/make-admin.js
docker compose exec taskflow node backend/scripts/make-admin.js you@example.com
```

The row shows when the newest backup was made, how many are kept, and
whether its check passed. It turns red when the newest
is over 48 hours old, its check failed, or the copy to the second drive
failed. Nobody else sees that row, and it has no button that makes or
puts back a backup.

Three things make it a real copy while the app is in use:

- The database is copied with SQLite's `VACUUM INTO`: one moment of it,
  whoever is writing. **Copying `taskflow.sqlite` by hand while the server
  runs is not a backup**: the newest changes are in `taskflow.sqlite-wal`
  beside it, and a copy of one without the other can be missing days.
- A stored file is written once, under a name of its own, and never
  changed. So the backup holds a second name for the same file (a hard
  link) where the disk allows it: 14 backups of a photo take the space of
  one, and deleting the photo in the app leaves every backup's intact.
  Where the disk can't do that, the file is copied.
- A backup is written as `<name>.partial` and renamed when whole. One cut
  short by a power cut is never listed, and is cleared a day later.

## A second copy on another drive

Each finished backup can also be copied to another drive, so the backups
outlive the one the data is on (`copyBackupTo` in `backend/backup.js`).

To set it up, once:

1. Plug the drive into the box and make a folder named `zephyrly-backups`
   at its top, by hand.
2. In `.env`, beside `docker-compose.yml`:

   ```
   COMPOSE_FILE=docker-compose.yml:docker-compose.second-drive.yml
   TASKFLOW_BACKUP_COPY_HOST_DIR=/media/<the drive>
   # TASKFLOW_BACKUP_COPY_KEEP=14
   ```

3. `docker compose up -d taskflow`, then copy the newest backup over and
   look at it:

   ```
   docker compose exec taskflow node backend/scripts/backup.js copy
   docker compose exec taskflow node backend/scripts/backup.js list
   docker compose exec taskflow node backend/scripts/backup.js check /app/second-drive/zephyrly-backups/<name>
   ```

From then on, each new backup is copied after it is made, and the last 14
copies are kept there. Each copy is made of real files, never links (a
link can't reach another drive). It is written as `<name>.partial`, looked
over the way `check` does, and only given its real name when it passes.
The log says:

```
[zephyrly] [backup] copied 2026-11-15_03-12-40 to the second drive
[zephyrly] [backup] second copy FAILED for 2026-11-15_03-12-40: …
```

A failed copy never stops the backup on the first drive. It is tried
again at each hourly look, and the failure is logged once for each backup
and reason, not every hour.

- **The drive isn't plugged in:** Docker makes an empty folder where it
  should be, the server finds no `zephyrly-backups` in it, logs
  `… isn't there: is the drive connected?` and writes nothing. Plug it
  in, then `docker compose restart taskflow` so the app sees it (a drive
  mounted after the app started is hidden from it).
- **The drive is full:** the half-written copy is removed and the log
  says `ENOSPC`. Lower `TASKFLOW_BACKUP_COPY_KEEP` or use a bigger drive.
  Unlike the first drive, every copy here takes its full size: 14 copies
  of 2 GB is 28 GB.

To put a backup back from the second drive, follow "Putting a backup
back" below with `/media/<the drive>/zephyrly-backups/<name>` (on the box)
in place of `$DATA/backups/<name>`.

## What a backup does not cover

- **The drive itself, unless a second drive is set up.** The backups sit
  on the same drive as the data: they undo a mistake, a bad update or a
  damaged database, but not the drive dying. With a second drive (below),
  each one is also copied there.
- **The `.env` file.** Calendar sign-ins are stored locked with
  `INTEGRATIONS_ENCRYPTION_KEY` from `.env`, and the key is deliberately
  not kept beside them. Without the same `.env`, a restored server has
  everyone's tasks, notes and files, but each calendar has to be connected
  again and everyone has to sign in again. Keep a copy of `.env` in a
  password manager.

## By hand

Run from the project folder on the server. All four only read the live
data, and are safe while the app is in use.

```
docker compose exec taskflow node backend/scripts/backup.js            # make one now
docker compose exec taskflow node backend/scripts/backup.js list       # what is kept
docker compose exec taskflow node backend/scripts/backup.js check      # look the newest over
docker compose exec taskflow node backend/scripts/backup.js rehearse   # prove the newest can be put back
```

`check` and `rehearse` take a backup's name to look at an older one. Make
one by hand before anything risky (an update that changes the database, a
move to another drive).

## The rehearsal

A backup nobody has tried to put back is a hope. `rehearse`
(`backend/backup-rehearsal.js`) copies the backup to a folder of its own,
starts the real server on the copy, on the machine only, and asks it what
the app would:

```
Rehearsed putting back /app/backend/data/backups/2026-11-15_03-12-40
  ✓ The backup is whole: 3 people, 412 tasks, 58 notes, 37 files, 21.4 MB.
  ✓ This version of the app opened the database.
  ✓ The server gave every person their tasks and notes, and a stored file where they have one.
  ✓ The server on the copy reports healthy.
  Nothing wrong.
```

- *Whole*: the database passes SQLite's own check, holds exactly what the
  manifest says, and every file it refers to is there at the right size.
- *Opened*: the app's current version brought the backup's database up to
  its current shape, which is what a restore after an update has to do.
- *Gave every person their things*: signed in as each person (on the copy
  only), the server's lists match the database, and a stored file comes
  back byte for byte.

Nothing leaves the machine while it runs (calendar sync and reminders
never start), the live data is not opened, the backup is not changed, and
the copy is removed at the end. It exits with 1, and says why, when
anything is off. Worth running after each update and before relying on a
backup.

The server also rehearses by itself once a week: when the last rehearsal
is over 7 days old, the next hourly look between 02:00 and 05:00 server
time (UTC, unless the container is given a `TZ`) rehearses the newest
backup. It runs a second server on a copy for a few seconds, which is why
it waits for the night. The log says:

```
[zephyrly] [backup] rehearsal passed: 2026-11-15_03-12-40 put back on a server of its own, which gave everyone their things
[zephyrly] [backup] REHEARSAL FAILED: 2026-11-15_03-12-40: …the reasons
```

The result is kept in `<backups>/last-rehearsal.json` and shown under
Settings → Server, red when it failed. A failed one is not retried until
the next week: run `rehearse` by hand to see it again.
`TASKFLOW_BACKUP_REHEARSALS=false` turns the weekly one off.

It cannot prove that the `.env` you kept is the right one, or that the
drive will still be readable on the day.

## Putting a backup back

This replaces what the server holds with what it held when the backup was
made. Everything done since is lost from the app (events made in a
connected calendar since then come back in at the next sync). Nothing
below deletes anything: today's data is set aside, not removed.

1. Choose the backup, and rehearse it:

   ```
   docker compose exec taskflow node backend/scripts/backup.js list
   docker compose exec taskflow node backend/scripts/backup.js rehearse 2026-11-15_03-12-40
   ```

2. Stop the app. The site is down from here until step 5.

   ```
   docker compose stop taskflow
   ```

3. Set today's data aside. `DATA` is the folder `TASKFLOW_DATA_DIR` names
   in `.env`.

   ```
   DATA=/the/folder/from/.env
   mkdir "$DATA/set-aside"
   mv "$DATA"/taskflow.sqlite* "$DATA/attachments" "$DATA/set-aside/"
   ```

   The `*` matters: `taskflow.sqlite-wal` and `taskflow.sqlite-shm` must
   go too. An old `-wal` file left beside a restored database is applied
   to it when the server starts, and damages it.

4. Copy the backup into place (copy, so the backup stays as it is):

   ```
   cp -a "$DATA/backups/2026-11-15_03-12-40/taskflow.sqlite" "$DATA/"
   cp -a "$DATA/backups/2026-11-15_03-12-40/attachments" "$DATA/"
   ```

5. Start the app, and look:

   ```
   docker compose up -d taskflow
   docker compose logs --tail 20 taskflow
   ```

When it is right, `set-aside` can be removed whenever you like. If it is
not right, stop the app, move what is in `set-aside` back, and start it:
you are where you were before step 2.

On another machine it is the same from step 4: an empty data folder, the
backup's two things copied into it, the same `.env`, then
`docker compose up -d`.
