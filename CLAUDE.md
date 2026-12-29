# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AI/KnowledgeBase.md
@AI/ApplicationDetails.md

BookLion is a shared book-summary site on the Kiss framework, over PostgreSQL. It was ported from
GWT/GXT/Hibernate in 2026; `GWTtoKISS.md` is the record of that port (phases, and every deliberate
difference from the GWT behavior). `AI/ApplicationDetails.md` describes the application itself.

## Rules

- Kiss is `libs/Kiss.jar`; its source is in `/home/blake/GitHub.blakemcbride/Kiss`.
  `src/main/frontend/kiss/`, Kiss's files in `src/main/frontend/lib/` and `AI/KnowledgeBase.md` are
  unpacked from it by `bld` and are not in git (after a fresh clone run `./bld libs`). Never edit
  them. To upgrade Kiss, run `./upgrade-kiss <this directory>` in the Kiss clone. Kiss problems
  found here are listed at the end of `AI/ApplicationDetails.md`.
- The PostgreSQL schema (`schema/booklion.sql`) must not change; it is shared with production.
- Backend services are Groovy in `src/main/backend/services/`; shared Java helpers go in
  `src/main/precompiled/com/booklion/`. Every write method starts with `Access.requireEditor`,
  every admin method with `Access.requireAdmin`, and changes to main tables go through `History`.
- `src/main/backend/application.ini` holds secrets (`DatabasePassword`, `PasswordPepper`,
  `PostmarkToken`). Never print them, and keep `application.ini.example` in step with it, with
  those values blank. Keep `EmailEnabled = false` in development.
- Screens come in two versions: `src/main/frontend/screens/` for computers and tablets, and
  `src/main/frontend/mobile/` for phones (picked in `routes.js`; see "Phones" in
  `AI/ApplicationDetails.md`). A change to a screen usually needs both; check phones at 390×844.
- Git repository, branch `master`, remote https://github.com/blakemcbride/BookLion2 (public). `.gitignore` keeps out `application.ini`, `tomcat/`,
  `work/` and `schema/old.db.sql.gz` (an old dump with user emails and password hashes).

## Commands

- Dev port block 8700: front end 8700, back end (Tomcat) 8701, shutdown 8702, debug 8703.
  (8000-8600 belong to other apps on this machine; Stack360 uses 8501/8505/8506.)
- `./bld start-backend` / `./bld stop-backend`; `./bld develop` runs both ends in the foreground.
  Groovy services hot-reload; a change under `src/main/precompiled/` needs a stop and start.
- `./bld -v build` shows compile errors. It also deploys a production `ROOT.war` into `tomcat/`,
  which `start-backend` removes again.
- `./bld war` builds `work/BookLion.war` (production settings, includes `application.ini`).
- Server log: `tomcat/logs/catalina.out`. Local database: `booklion` on localhost.
- There are no automated tests. Check changes over `/rest` (curl) and in a headless browser, as an
  administrator, a plain user and the guest, and delete any test data afterward.
