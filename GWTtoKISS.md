# BookLion: GWT → Kiss rewrite plan

## Goal and decisions

Rewrite BookLion on the Kiss framework (`/home/blake/GitHub.blakemcbride/Kiss`), so that it no longer uses GWT, Sencha GXT, Hibernate or any other proprietary or heavyweight library. The goal is feature parity with the current system first; new features come later.

| Decision | Choice |
|---|---|
| Location | In place, in `/home/blake/intellijProjects/BookLion2`. The old GWT tree moves to `gwt-old/` for reference and is deleted after the port is verified. |
| Database | The existing PostgreSQL schema stays exactly as it is, so the rewrite runs against the current production database with no migration. |
| Backend language | Groovy services under `src/main/backend/services/`, which hot-reload. Shared Java helpers go in `src/main/precompiled/com/booklion/`. |
| Data access | Kiss's own database layer (`org.kissweb.database`: `Connection`, `Record`, plain SQL). No Hibernate, no ORM, and no Hibernate, ehcache or c3p0 config files. The old `beans/` and `dbutils/` packages are not ported. |
| Runtime | Java 17+ and Tomcat 11 (Jakarta), embedded by Kiss. This replaces Java 7 and Tomcat 7. |
| Dev ports | `portBase = 8700` (frontend 8700, backend 8701, shutdown 8702, debug 8703). The blocks from 8000 to 8600 are already used by other apps on this machine; Stack360 uses 8501, 8505 and 8506. |

## What exists today (the scope of the port)

**GWT RPC services.** There are about 45 methods, spread over the following services:

| Service | Methods |
|---|---|
| Login | `login`, `newUser`, `forgotPassword`, `isLoggedIn`, `logout` |
| Booklist | paged `getPosts` with 2 search fields; add, update and delete book |
| AuthorSelect | search by last name; add, update and delete |
| Genre | tree load; add, rename and remove |
| ChapterList, ChapterEdit | list; add, update and delete |
| CharacterEdit, LocationEdit, SpeciesEdit | list, with each record's per-chapter notes; add, update and delete |
| Species | name list, for the combo box |
| EditUser (admin) | paged list; add, update and delete |
| UserInfoChange | get and save account info |
| UserLoginChange | get the old email; save the new email and password |
| SupervisorMain | `sendSupportRequest`, which emails support |

**Main menu** (`SupervisorMain`):
- *Book List*, with these actions: Go Into Selected Book, Add New Book, Delete Book, Search, Show All.
- Inside a book: *Book Main*, *Chapters*, *Characters*, *Locations*, *Species*.
- *Administrative*: Users, Book Genre, Account Info, Email / Login. Non-admins see only Account Info and Email / Login.
- *Support*.
- *Logout*.

**Login screen:**
- Email and password login.
- A Guest login.
- A New Login popup, which emails the new user their password.
- A Forgot Password popup, which emails a new password.
- Intro text.

**Data rules that must carry over:**
- **History.** Every change to a main table writes a row to its `*_h` twin. The `B*` classes do this today:
  - Each row is stamped `record_change_date`, `record_change_type` and `record_user_id`, with the type `N`, `M` or `D`.
  - A modify writes the old row to history, then stamps `M`.
  - A delete writes history, stamps `D`, writes history again, then deletes.
- **Notes.** Each character, location or species has one note per chapter (`*_log`). A note longer than 2000 characters goes in `text_description`; a shorter one goes in `description`. The text is normalized before it is saved.
- **Passwords.** These use the legacy salted-hash scheme in `utils.Crypto.hashPW` / `hashCheck`: 80 characters, which includes a built-in constant. A stored value that is not 80 characters is plain text, and it gets hashed at the next login.
- **Email change.** The user first saves `new_email` / `new_password`. The change is promoted the first time they log in with the new email.
- **Login history.** Every login, including a guest login, writes a `login_history` row.
- **Session.** Today this is `login_user.current_uuid` plus `uuid_last_used`, with a 60-minute sliding timeout.

**Not used anywhere today:**
- The tables `book_shelf`, `book_rating` and `book_comment`.
- (Correction: chapter-based spoiler limiting *is* implemented, in the GWT client. Book Main has "show all chapters" / "only show information up to and including a specific chapter" with a chapter picker; the header shows the limit, and the Chapters, Characters, Locations and Species lists hide anything after that chapter. It is ported in phases 3 and 4.)

The unused tables are left out of the parity port and listed under follow-ups.

## Target layout (after the port)

```
BookLion2/
├── bld, bld.cmd, view-log, ...      # from Kiss
├── libs/                            # downloaded by ./bld libs
├── schema/                          # kept unchanged (booklion.sql, dump, update, make-update)
├── src/main/core/                   # exact copy of Kiss, never edited
├── src/main/frontend/kiss/          # exact copy of Kiss, never edited
├── src/main/frontend/lib/           # copied from Kiss (AG-Grid, CKEditor)
├── src/main/frontend/               # index.html, routes.js, login.*, screens/*, booklion.css, images/
├── src/main/backend/
│   ├── application.ini              # PostgreSQL booklion, secrets (see below)
│   ├── application.ini.example      # the same with the secrets blank
│   ├── KissInit.groovy              # unauthenticated methods registered here
│   ├── Login.groovy                 # login and checkLogin against login_user
│   └── services/*.groovy
├── src/main/precompiled/
│   ├── Tasks.java                   # Kiss build tasks, portBase = 8700
│   └── com/booklion/*.java          # shared helpers
├── AI/KnowledgeBase.md              # Kiss copy, never edited
├── AI/ApplicationDetails.md         # BookLion-specific notes
├── LICENSE                          # BookLion's existing license
├── README.md, CLAUDE.md             # rewritten for the new system
├── doc/booklion.jpg                 # the original drawing of the logo
└── gwt-old/                         # old tree; deleted at the end
```

Kiss is copied the way YumYum2 was. The copy leaves out:
- `.git`, `.github`, `.idea`
- `manual`, `book`, `notes`
- `node_modules`, `tomcat`, `work`
- the Tomcat tarball
- `upgrade-kiss*`, `Changes.txt`, `CONTRIBUTING.md`, Kiss's `README.md` and `LICENSE.txt`

The Kiss sample screens (Controls, CRUD, Users, FileUpload, Ollama, etc.) are removed, along with the sample services, `DB.sqlite`, `schema.sql` and `schema.sqlite`.

**`application.ini`, `[main]` section:**
- `DatabaseType = PostgreSQL`, `DatabaseName = booklion`, the user and password. These replace the credentials hard-coded in `hibernate.cfg.xml`.
- `UserInactiveSeconds = 3600`, matching the old 60-minute timeout.
- `PostmarkToken`, plus the from/support addresses. The Postmark token is hard-coded in `SendEmailPostmark.java` today.
- `PasswordPepper`. This is the constant inside `Crypto.hashPW`, moved out of source. It must stay byte-identical, or no existing password will verify.
- `application.ini` is never committed.

## How GWT concepts map to Kiss

| GWT / Hibernate today | Kiss replacement |
|---|---|
| `XService` + `XServiceAsync` + `XServiceImpl` + `web.xml` entry | One Groovy class in `services/`, with methods `(JSONObject in, JSONObject out, Connection db, ProcessServlet servlet)`. No registration needed. |
| DTOs (`Record`, `RecordReturn`, `StandardReturn`) | Plain JSON in and out. Errors are thrown as `UserException`, which the front end shows. |
| Hibernate beans, `HibernateCriteriaUtil`, `HibernateSessionUtil` | Kiss `db.fetchAll` / `fetchOne` / `newRecord` / `Record.update` / `delete`. The ids already default to their sequences, so `addRecord()` omits them. Kiss manages the transaction per request. |
| `business/B*` with hand-written `createHistory()` | One generic `com.booklion.History` helper. It copies every column of a `Record` into `<table>_h` and stamps the change date, type and user. This also clears the old TODO "history should use reflection". |
| `business.User(uuid)` and `current_uuid` / `uuid_last_used` | Kiss `UserCache` session (`_uuid`). Note that a server restart now logs users out; before, the session survived a restart. |
| Client-side `Crypto.decode` password obfuscation | Dropped. HTTPS protects the login. |
| Guest UUID constant | `Login.groovy` accepts the guest login and sets a `guest` flag in `UserData`. Every write method calls `Access.requireEditor(servlet)`, and admin methods call `Access.requireAdmin(servlet)`. |
| `utils.EMail` → `SendEmailPostmark` | `com.booklion.Email`, built on `org.kissweb.RestClient`, with its settings in `application.ini`. |
| GXT grids with paging | AG-Grid. The book list and user list stay paged and searched on the server. The other lists are small and load whole. |
| GXT dialogs and windows | `<popup>` with Kiss components (`text-input`, `textbox-input`, `drop-down`, `combo-box`, `numeric-input`, `date-input`). |
| GXT menu bar | A Framework shell screen with a top menu bar. Book-scoped items are enabled only once a book is selected. |
| GXT genre tree | Kiss has no tree component. Selection uses an indented `drop-down`. Maintenance uses an indented `list-box` with Add Child, Rename and Delete buttons. |
| No browser history (the old TODO "get back button working") | Kiss `Router` with deep links, which gives this for free. |

**Login.groovy** must keep the old rules:
- Look up `login_user` by email, ignoring case. If no row matches, look up by `new_email`; a match there promotes the email change once the password checks out.
- Require `user_status = 'A'`.
- Verify with the ported legacy `hashCheck`. A stored value that is not 80 characters is plain text: hash it and save it.
- Write a `login_history` row.
- Store `user_id` and `administrator` in `UserData`, and return `administrator` to the front end.
- `checkLogin` re-checks that the status is still `A` and that the stored hash still verifies.

**Unauthenticated methods** are registered with `allowWithoutAuthentication` in `KissInit`: `Account.newUser` and `Account.forgotPassword`.

## Services to write (`src/main/backend/services/`)

| File | Methods |
|---|---|
| `Account.groovy` | `newUser`, `forgotPassword` (both public); `getUserInfo`, `saveUserInfo`, `getEmail`, `saveNewEmail` |
| `Books.groovy` | `list` (paged, two search fields), `get`, `add`, `update`, `delete` |
| `Authors.groovy` | `search`, `add`, `update`, `delete` |
| `Genres.groovy` | `tree`, `add`, `rename`, `remove` |
| `Chapters.groovy` | `list`, `add`, `update`, `saveSummary`, `delete` |
| `Characters.groovy` | `list` (with per-chapter notes, the chapters, and the species for the picker), `add`, `update`, `saveNote`, `delete` |
| `Locations.groovy` | same as Characters |
| `Species.groovy` | same as Characters (the species picker comes from `Characters.list`) |
| `Users.groovy` (admin) | `list` (paged), `add`, `update`, `delete` |
| `Support.groovy` | `send` |

**Shared Java helpers** go in `src/main/precompiled/com/booklion/`:
- `LegacyPassword`: `hash` and `check`, ported from `utils.Crypto`, with the pepper read from the ini file.
- `History`
- `Notes`: per-chapter note read/write, with the 2000-character split and normalization.
- `Access`: guest and admin checks.
- `Email` (with an optional Reply-To)
- `UserFields`: checks for the `login_user` fields, shared by `Account` and `Users`

Note that `char(n)` columns come back blank-padded, so they are trimmed on read. Examples: `user_password`, the status and flag columns, and `record_change_type`.

## Screens to write (`src/main/frontend/`)

| Route | Screen |
|---|---|
| `/login` | `login.html` / `login.js`: email and password, Guest button, New Login popup, Forgot Password popup, intro text, BookLion logo |
| `/shell` | `screens/Framework`: the shell, with the menu bar and the current book's title. It is never navigated to directly; every other route loads into it. |
| `/` and `/books` | `screens/BookList` (the home screen, as in the GWT system): paged grid with search and Show All; add, edit, delete and open a book; the book popup has a genre picker and an author picker for up to 3 authors |
| `/book/:bookId` | `screens/BookMain`: book details and description, and the chapter limit |
| `/book/:bookId/chapters` | `screens/Chapters` |
| `/book/:bookId/characters` | `screens/Characters`, with the per-chapter note editor |
| `/book/:bookId/locations` | `screens/Locations` |
| `/book/:bookId/species` | `screens/Species` |
| `/account` | `screens/AccountInfo` |
| `/email-login` | `screens/EmailLogin` |
| (none) | Support is a popup in the shell (`screens/Framework`), opened by the Support menu button, so the screen underneath keeps any unsaved work |
| `/admin/users` | `screens/AdminUsers` (admins only) |
| `/admin/genres` | `screens/AdminGenres` (admins only) |

The screens carry over the old look: the logo, the FireBrick menu color and a white background. The `war/` images move to `src/main/frontend/images/`, and `TermsOfUse.html` moves too.

Kiss rules to follow:
- No inline event handlers (the CSP blocks them).
- Use `$$()` and the component APIs; avoid direct DOM access.
- `<date-input>` takes YYYYMMDD integers, which matches `birth_date`.
- An if-statement body never goes on the same line as its condition.

## Phases

Each phase ends with the app running against the local `booklion` database, and the phase's screens checked in a browser against the old behavior.

0. **Set up.** *Done 2026-11-29.* The build passes, Tomcat runs on 8701 against `booklion`, and the placeholder shell loads on 8700 and 8701. `war/`, `out/`, `dist/`, `lib.new/`, `lib.old/` and `BookLion.iml` were already gone from this directory. `gwt-old/war/` was copied from `~/GitHub.blakemcbride/BookLion`.
   - Move the GWT tree (`src`, `war`, `lib*`, `out`, `dist`, `doc`, `clear`, `createWar`, `BookLion.iml`) into `gwt-old/`.
   - Copy in the Kiss tree, strip the samples, and set `portBase = 8700`.
   - Write `application.ini`, then `./bld -v build` and `./bld develop`. The empty shell should load on 8700.
1. **Login and accounts.** *Done 2026-11-29.* `History` and `Access` were written here too (account changes need them). A hash made by the old `utils.Crypto` logs in through the new code, and the old code accepts a hash made by the new code. Checked over `/rest` and in headless Chromium: login, wrong password, account save and password change (`login_user_h` gets `N`/`M` rows), email change and promotion on login, New Login, Forgot Password, guest login (read-only, account menu hidden), logout and `login_history`. With `EmailEnabled = false` emails are written to `catalina.out` (the `Email` logger is raised to INFO for this). The test users were deleted afterward.
   Write `LegacyPassword`, `Login.groovy`, the guest flag, `Account` with the account screens, and `Email`.
   - Verify that an existing user can log in with their current password.
   - Verify that the guest login is read-only.
   - Verify that the email-change promotion and `login_history` rows work.
2. **Books.** *Done 2026-11-29.* Services `Books`, `Authors` and `Genres.tree`; helpers `Input` (argument checks) and `Names`; `booklion.js` (the current user and book, shared by the screens); the shell menu (Administrative, Book List, Book Main, Logout); the Book List and Book Main screens; and `screens/BookEdit`, a fragment holding the Add / Edit Book popup and the author picker, loaded by both screens. Checked over `/rest` and in headless Chromium: paging (50 a page), title search, sorting by title, author and genre, the genre picker, the author picker (search, new, edit, delete), add, edit and delete book, deep links to a book, and guest refusal. `book_h` and `author_h` get `N`, `M` and `D` rows as in the GWT code (an add writes no history row). The test data was deleted afterward. Differences from the GWT system:
   - The title search is a field on the screen instead of a popup.
   - Sorting by author or genre sorts by name. The GWT code sorted by the id.
   - A book that has chapters, or an author that a book uses, is refused with a clear message. The GWT code hit a foreign-key error.
   - A gap between authors closes up: an Author 3 with no Author 2 is saved as Author 2.
   Write Books, Authors and the genre picker, then the Book List and Book Main screens.
   - Verify that adding, changing and deleting a book writes the correct `N`/`M`/`D` rows to `book_h`.
3. **Chapters.** *Done 2026-11-29.* Service `Chapters` (`list`, `add`, `update`, `saveSummary`, `delete`); helper `Notes` (the GWT normalization and the 2000-character `description` / `text_description` split, used by the chapter summary now and by the `*_log` notes in phase 4); the Chapters screen (chapter list on the left, summary on the right with Edit / Save / Undo, as in GWT); a Chapters item in the shell's book menu; and the chapter limit. The limit is kept in `booklion.js` (saved per tab, so it survives a reload, and dropped on moving to another book). Book Main has the "show all chapters" / "only show information up to and including a specific chapter:" choice and the chapter picker, and the header shows "(designation - title)". Unsaved summary edits are guarded: changing the selected chapter asks "Summary changed.  Do you want to leave without saving?", and the menu and the Add / Edit / Delete buttons ask "Unsaved data exists; Leave without saving?". Checked over `/rest` and in headless Chromium: add (appended after the last chapter; the book's first chapter also gets the "Human" species), edit, delete, summary save (normalized, long text moved to `text_description`, no history row when nothing changed), `chapter_h` `N`/`M`/`D` rows, the limit (list filtered, header, kept across a reload), the unsaved-edit questions, and guest refusal. The test data was deleted afterward. Differences from the GWT system:
   - A chapter that a character, location, species or note refers to is refused with a clear message. The GWT code hit a foreign-key error.
   - Renaming or deleting the chapter the limit points to updates or drops the limit (and the header). The GWT code kept the stale limit.
   - Adding a chapter while a limit is in effect says that the new chapter is after the limit and so is not shown. The GWT list just didn't show it.
   - The Chapters screen notes how many chapters the limit hides.
4. **Characters, Locations and Species**, together with `Notes`. *Done 2026-11-29.* Services `Characters`, `Locations` and `Species` (`list`, `add`, `update`, `saveNote`, `delete`); helpers `BookChapters` (a book's chapters, and the check that a chapter is in the book) and the note half of `Notes` (`forBook`, `save`, `deleteAll`, with the three `*_log` tables as `Notes.CHARACTER` / `LOCATION` / `SPECIES`); `entityScreen.js`, the part the three screens share (list left; notes right with the chapter picker, "All Chapters", Previous / Next and Edit / Save / Undo; the GWT messages and instructions), with its styles in `booklion.css`; and the three screens, which hold only their own add / edit popups. Characters also shows the GWT detail lines above the notes. Each list, chapter picker and species picker hides anything after the chapter limit, and "All Chapters" shows only the notes up to it. Checked over `/rest` and in headless Chromium: add, edit and delete of each kind (with the GWT validation messages), notes saved, changed and deleted (normalized; over 2000 characters goes to `text_description` and comes back whole, including the two existing long notes), no note before the chapter it first appeared in, `*_h` and `*_log_h` `N`/`M`/`D` rows, the limit, the unsaved-note questions, and guest refusal of all 12 write methods. The test data was deleted afterward. Differences from the GWT system:
   - A note is saved by itself. GWT sent all of an item's notes and deleted any it didn't get back, so with a chapter limit in effect, saving one note deleted the notes after the limit.
   - Deleting a character, location or species also deletes its notes (the confirmation says so). GWT hit a foreign-key error.
   - A species that characters have is refused with a clear message. GWT hit a foreign-key error.
   - The server checks that a chapter or species is in the item's book, and that a note is not before the chapter the item first appeared in. GWT checked these only in the browser.
   - Changing the note's chapter with Previous / Next or the picker while a note is being edited asks first. GWT dropped the edit.
   - The list notes how many items the limit hides.
5. **Admin and support.** *Done 2026-11-29.* Services `Users` (`list`, `add`, `update`, `delete`), the maintenance half of `Genres` (`add`, `rename`, `remove`) and `Support.send`; helper `UserFields` (the email, birth date and sex checks, moved out of `Account` so `Users` shares them) and a Reply-To on `Email`; the screens `AdminUsers` (paged grid, 50 a page, with search, sorting and the Add / Edit popup) and `AdminGenres` (the indented list with Add Top Level, Add Sub, Rename and Remove); and, in the shell, the administrators' Users and Book Genre menu items and the Support button and popup. Checked over `/rest` and in headless Chromium: admin-only and guest refusal of every method, paging, search and sorting, add / edit / delete of a login (with the GWT checks, `login_user_h` `N`/`M`/`D` rows, and a pending email change), genre add / add under / rename / remove, the support email (written to the log, since `EmailEnabled = false`), a non-admin and a guest. The test data was deleted afterward. Differences from the GWT system:
   - Deleting a login also deletes its login history. A login that other records refer to (data the user entered, or changes to their own account) is refused with a message saying to set its status to Deleted. GWT hit a foreign-key error, so in practice no login that had ever been used could be deleted.
   - Delete takes one login at a time; GWT allowed several.
   - An administrator cannot delete their own login, take away their own administrator rights, or make their own login inactive.
   - An email already used by another login (as its email or a pending new email) is refused with a clear message. GWT hit the unique index.
   - Passwords an administrator sets follow the same rule as the account screens (at least 7 characters, with a letter and a non-letter). GWT accepted any password here.
   - A new email needs a new password, and clearing the new email also clears the new password (it cancels the pending change).
   - Taking away a user's administrator rights takes effect at the next session check (about two minutes), not at their next login. Banning or deleting a user already ended their session that way.
   - Search is by any of Email, Last name and First name (prefixes, combined). GWT searched by email or by name, depending on the sort column.
   - The Users list has a Status column.
   - Genres: a duplicate name (case ignored) is refused with a clear message, and a genre that books use is refused. GWT hit the unique index or a foreign-key error. Add Sub needs a selected genre; Add Top Level adds at the top. There is no Expand All / Collapse All, since the list shows the whole tree.
   - The support email is HTML-escaped (GWT put the user's text into the HTML as is), comes from the BookLion address rather than from `support@` itself, and has the user's email as its Reply-To.
   - Support is a popup over the current screen, as in GWT, rather than the `/support` route this plan first listed.
6. **Hardening.** *Done 2026-11-29.*
   - **CSP.** Every screen and popup was browsed through Tomcat (8701) in headless Chromium, as an administrator, a plain user and a guest, with the enforcing CSP and a listener for CSP violations. There were no violations, script errors or failed loads; a deliberate inline script was blocked and reported, which shows the check works. Terms of Use asked for a missing `/favicon.ico`; it now links `images/smalllion.png` like `index.html`.
   - **Access.** All 44 service methods were called over `/rest` with no session, a made-up session, a guest, a plain user and an administrator. Without a session every method except `Account.newUser` and `Account.forgotPassword` gives the "logged out" response (`_ErrorCode` 2). A guest is refused every write and admin method and `Support.send`, and can call the read methods. A plain user is refused every admin method. Methods that aren't services (`KissInit.init`, `Login.login`, private helpers, `..` paths) can't be called. Table counts before and after showed that nothing was written. In the browser, Account Info and Email / Login reached by a typed link now tell a guest that registered users only can do this and go to the book list, as the admin screens do for non-admins.
   - **WAR.** `./bld war` builds `work/BookLion.war` with the production settings (`web-secure.xml`, `app-mode` production with a fresh `app-version`, the same-origin stamp). It deployed on a separate Tomcat 11.0.18 base with nothing else in `webapps`, connected to `booklion`, passed the same browser walk-through (all 47 JS, CSS and HTML files loaded with the release's `?ver=`), accepted same-origin `/rest` calls and refused a foreign `Origin` with 403, and shut down cleanly.
   - **For Kiss (not fixed here, since `src/main/core/` is not edited).** A call naming a method that doesn't exist, or isn't a service method, returns "Error running <absolute path of the .groovy file> <method>()" to the browser (`GroovyService.tryGroovy`). Only a logged-in caller can get this, and nothing runs, but it shows where the application is installed. The path should go to the log only.
7. **Cleanup.** *Done 2026-11-29.*
   - `gwt-old/` is deleted. Before that it was compared with `~/GitHub.blakemcbride/BookLion` (the original repository, which is unchanged). Everything matched except: `doc/booklion.jpg`, the original pencil drawing of the logo, found nowhere else and moved to `doc/booklion.jpg`; the real Postmark token in `SendEmailPostmark.java`, already in `application.ini` (the repository has a placeholder); two files differing only in line endings; and `gwt-old/CLAUDE.md`, notes on the GWT system. `doc/Notes.txt` held only the old build instructions (Java 7, GWT 2.5.1, Tomcat 7), so the follow-up that pointed to it is dropped.
   - `README.md`: the logo link points to `src/main/frontend/images/`, and the Technology section describes Kiss, the requirements, configuration and the build.
   - `CLAUDE.md` is rewritten for the finished system and loads `AI/ApplicationDetails.md`.
   - `AI/ApplicationDetails.md` replaces the Kiss template with BookLion's own notes: layout, services and their access rules, helpers, data rules, front end, configuration, how changes were checked, and the Kiss problems to fix upstream.
   - `application.ini` is now in `.gitignore`, as this plan intended (it holds the database password, `PasswordPepper` and `PostmarkToken`). `application.ini.example` is a copy with those three values blank.

8. **Phone screens.** *Done 2026-11-29.* Checked in headless Chromium at 390×844 (phone) on 8700 and through Tomcat on 8701 with the enforcing CSP, as an administrator and a guest: the book list (search, sort, paging), the menu, adding a book with the author picker, Book Main, the chapter limit (lists, header, and a deep link to a hidden chapter or item), chapters (add, rename, summary edit with the unsaved-work question, Previous / Next, delete), characters, locations and species (add, edit, notes added, edited and deleted by emptying, name filter, delete), Account Info, Email / Login, Support, the admin-screen notice, guest refusals, and deleting the whole test book from the phone screens. Nothing was wider than the screen and there were no script errors or CSP violations. At 1280×800 the computer screens still load. The test data and its history rows were deleted afterward. Also: the login fields are 16px (an iPhone zooms in on smaller ones), and the computer's author picker column now fills its grid (`flex: 1`), which it needed for the narrower phone picker.
   Separate phone screens, picked in `routes.js` when the device's screen is phone-sized (`BookLion.phone()`: width × height under 600,000 CSS pixels, the Kiss sample's rule; tablets and computers get the existing screens) or the window is under 600 pixels wide. It is decided once per page load; crossing between the two sizes (resizing a window, or a browser's device toolbar) reloads the page into the other screens, unless there is unsaved work. Everything works on a phone except the administrators' Users and Book Genre screens, which say to use a computer. The services, `booklion.js` and the login page (already fitted to phones) are shared.
   - `mobile/mobile.css` and `mobile/mobile.js` (the tappable lists and the per-kind settings for characters, locations and species), loaded only on a phone.
   - `mobile/Shell`: the header (logo, book title and chapter limit), a Menu button that opens the menu (Book List, the book's screens, Account Info, Email / Login, Support, Logout), and the Support popup.
   - `mobile/BookList`: title search, sort, the list (title, authors, genre), Previous / Next, Add Book. Tapping a book goes into it.
   - `mobile/BookMain`: the book's details, buttons to its Chapters, Characters, Locations and Species, the chapter limit, Edit Book and Delete Book.
   - `mobile/Chapters` (list, Add Chapter) and `mobile/Chapter` (one chapter: its summary, edited in place, Previous / Next chapter, Edit Chapter, Delete Chapter).
   - `mobile/Items` and `mobile/Item`: the same for characters, locations and species (one pair of screens for all three, as `entityScreen.js` is on the computer). The list has a name filter. An item's page shows its details and all its notes up to the chapter limit; a note is added or edited in place.
   - Account Info, Email / Login and the Add / Edit Book popups (with the author picker) behave exactly as on the computer, so their phone versions are phone HTML with the same ids, running the computer version's JS.
   - New routes for one chapter or item (`/book/:bookId/chapters/:chapterId`, `/book/:bookId/characters/:itemId`, and so on); on a computer they open the list screen.
   - Differences from the computer screens: notes and summaries are read and edited one item at a time, all chapters on one page; a book is deleted from its own page; adding a book, character, location or species goes straight to it.

## Deployment (not done as part of this work)

- Production moves from Java 7 / Tomcat 7 to Java 17+ / Tomcat 11, and from `BookLion.war` (with `index.html` copied by hand) to the WAR from `./bld war`.
- The database is unchanged.
- At startup Kiss warns that its connection pool (up to 35, from `MaxWorkerThreads = 30`) is 35% of the PostgreSQL server's 100 connections. If the production PostgreSQL is shared with other applications, set `DatabaseMaxPoolSize` lower in production's `application.ini`.
- Any change on the production server is done by Blake, or only with his explicit approval each time.

## Follow-ups (after parity)

- Apply the chapter limit on the server as well. The GWT system filtered only in the browser, so the data after the limit is still sent.
- Use the unused `book_shelf`, `book_rating` and `book_comment` tables, or drop them.
- Move passwords to Kiss `PasswordHash`. This needs `user_password` and `new_password` widened to `varchar(255)`, so it is a schema change.
