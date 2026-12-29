# BookLion: application details

BookLion-specific notes. Generic Kiss framework knowledge is in `AI/KnowledgeBase.md`, which `bld` unpacks from `libs/Kiss.jar` and is never edited here.

## What it is

BookLion (https://booklion.com) is a shared, editable book-summary site. Users record a book's chapters, characters, locations and species, and every note is tied to a chapter, so a reader can limit what they see to the chapters they have read. Anyone with a login can edit any book. A guest login can look at everything and change nothing.

It was a GWT / Sencha GXT / Hibernate application until 2026, when it was rewritten on Kiss with the same PostgreSQL schema. `GWTtoKISS.md` records that port, phase by phase, including every deliberate difference from the GWT behavior. The GWT source is at https://github.com/blakemcbride/BookLion (locally `~/GitHub.blakemcbride/BookLion`).

## Where things are

| Path | What |
|---|---|
| `src/main/backend/services/*.groovy` | The web services (hot-reloaded) |
| `src/main/backend/Login.groovy` | Login and the periodic session check |
| `src/main/backend/KissInit.groovy` | Reads `application.ini`; registers the two methods allowed without a login |
| `src/main/precompiled/com/booklion/` | Shared Java helpers (need `./bld` and a restart after a change) |
| `src/main/frontend/routes.js` | The route table |
| `src/main/frontend/booklion.js` | `BookLion`: the current user, book and chapter limit, and the unsaved-work guard |
| `src/main/frontend/entityScreen.js` | `EntityScreen`: the shared Characters / Locations / Species screen, and the add / edit popup helper |
| `src/main/frontend/screens/` | One directory per screen; `Framework` is the shell (menu bar, header, Support popup); `BookEdit` is a fragment (book popup and author picker) loaded by BookList and BookMain |
| `src/main/frontend/mobile/` | The phone screens (see Front end): `Shell`, `BookList`, `BookMain`, `Chapters`, `Chapter`, `Items`, `Item`, `NotOnPhone`; the fragments `BookEdit`, `ChapterEdit`, `ItemEdit`; `AccountInfo` and `EmailLogin`; `mobile.css` and `mobile.js` |
| `src/main/frontend/booklion.css`, `images/`, `TermsOfUse.html` | Look, logo, terms (linked from the new-login email) |
| `schema/booklion.sql` | The schema. It must not change. |
| `doc/booklion.jpg` | The original pencil drawing the logo came from |

## Services

Every write method calls `Access.requireEditor(servlet)` (refuses the guest) and every admin method calls `Access.requireAdmin(servlet)`, as its first statement. Read methods are open to any login, including the guest.

| Service | Methods | Access |
|---|---|---|
| `Account` | `newUser`, `forgotPassword` | no login needed (registered in `KissInit`) |
| | `getUserInfo`, `saveUserInfo`, `getEmail`, `saveNewEmail` | the caller's own login; not the guest |
| `Books` | `list` (paged 50, title search, sort), `get`; `add`, `update`, `delete` | read: any; write: editor |
| `Authors` | `search`; `add`, `update`, `delete` | read: any; write: editor |
| `Genres` | `tree`; `add`, `rename`, `remove` | read: any; write: admin |
| `Chapters` | `list`; `add`, `update`, `saveSummary`, `delete` | read: any; write: editor |
| `Characters`, `Locations`, `Species` | `list` (with each item's notes, the chapters, and for Characters the species); `add`, `update`, `saveNote`, `delete` | read: any; write: editor |
| `Support` | `send` (emails support, Reply-To the user) | not the guest |
| `Users` | `list` (paged 50), `add`, `update`, `delete` | admin |

Conventions:
- Argument checks use `Input` (`required`, `optional`, `id`, `code`, `intRange`, `likeLiteral` for LIKE prefixes). Its messages name the field, e.g. "Book is required."
- A `UserException` message is shown to the user and rolls the request back.
- A delete refused by a foreign key (SQLSTATE 23503, found through the cause chain) is turned into a plain message saying what still refers to the record.
- New rows: `Record.addRecordAutoInc()` returns the new serial id; plain `addRecord()` does not fill it in.
- `char(n)` columns come back blank-padded: trim `user_password`, the status and flag columns, `record_change_type`, etc.
- `MainServlet.getEnvironment` returns `Object`; use `?.toString()`.

## Data rules

- **History.** Every main table `X` has a twin `X_h`. Use `History`: `stampNew(rec, userId)` on insert (no history row); `modify(rec, userId)` *before* setting the new values (copies the old row, stamps `M`); `delete(rec, userId)` (history, stamp `D`, history again, delete). Records must be read with `select *`.
- **Notes.** Characters, locations and species have one note per chapter in `book_character_log`, `location_log`, `species_log` (`Notes.CHARACTER` / `LOCATION` / `SPECIES`). `Notes.save` normalizes the text; up to 2000 characters go in `description`, longer text in `text_description`. A note can't be earlier than the chapter its item first appears in. The chapter summary uses the same split.
- **Passwords.** `LegacyPassword` is the GWT scheme: an 80-character salted hash that includes `PasswordPepper` from `application.ini`. The pepper must stay byte-identical, or no stored password verifies. A stored value that isn't 80 characters is plain text and is hashed at the next login (handy for test users). New passwords need at least 7 characters with a letter and a non-letter (`isGoodPassword`).
- **Email change.** `saveNewEmail` stores `new_email` / `new_password`; the change is promoted the first time the user logs in with them.
- **Logins.** Every login, guest included, writes a `login_history` row. Emails are unique ignoring case, counting pending `new_email` values too: `Account` checks with the GWT messages, `Users` with `UserFields.requireUnused`.
- **Sessions.** Kiss `UserCache`, `UserInactiveSeconds = 3600`. A back-end restart logs everyone out. `Login.checkLogin` runs about every two minutes: the status must still be `A`, the password unchanged, and it refreshes the `admin` flag.
- **Guest.** Login name `_guest_`, `user_id` -1, `guest` flag in the session. `Access.SYSTEM_USER_ID` (1) stamps a login created from the login screen (New Login); Forgot Password stamps the user's own id.

## Front end

- **Routes.** `/login`; the shell `/shell`; `/` and `/books` (book list); `/book/:bookId` (Book Main) and its `/chapters`, `/characters`, `/locations`, `/species`; `/account`; `/email-login`; `/admin/users`; `/admin/genres`. `Router.setScreenRoot('screens', ...)` is on, so any screen file is also reachable by its path.
- **Shell menus.** Administrative (admins: Users, Book Genre, Account Info, Email / Login) or Account (others: Account Info, Email / Login), hidden for the guest; Book List; the book items (Book Main, Chapters, Characters, Locations, Species) only inside a book; Support; Logout. `menu-button` can't remove items, so there are two menus and one is hidden.
- **`BookLion`.** `user()`, `isGuest()`, `isAdmin()`, `notForGuest()` (shows the GWT "registered users only" message and returns true), `book()` / `setBook` / `clearBook`, the chapter limit (`chapterLimit`, `setChapterLimit`, `withinLimit`), and `setDirty` / `leaveOk()`, which asks before leaving unsaved work.
- **Chapter limit.** Chosen on Book Main, kept per tab, dropped on moving to another book, shown in the header. It is applied in the browser only, as in GWT (the server still sends everything; see the follow-ups in `GWTtoKISS.md`).
- **Screens a user may not use** check on load and leave: admin screens tell a non-admin and go to `/books`; Account Info and Email / Login do the same for the guest. The server enforces the same rules regardless.
- **Popups.** `EntityScreen.popup({id, focus, ok, cancel, enter, save})` returns `open()`, a Promise of the saved id or null. Size popups for their content; `Utils.popup_set_height` changes the height once open (Add User is shorter than Edit User).
- **Phones.** `BookLion.phone()` picks the screens: every route in `routes.js` names a computer page and a phone page. On a phone `index.js` also loads `mobile/mobile.css` and `mobile/mobile.js`. The login page is shared and fits both.
  - Phone size means the device's screen is under 600,000 CSS pixels (Kiss's rule; a tablet gets the computer screens) or the window is under 600 pixels wide. It is decided once per page load, so the shell, the screens and `mobile.css` always agree. Crossing between the two sizes (resizing a window, or a browser's device toolbar) reloads the page into the other screens, unless there is unsaved work. Turning a phone doesn't cross.
  - Everything works on a phone except Users and Book Genre (`mobile/NotOnPhone`).
  - The phone screens are lists that open one item: a chapter's page has its summary; a character's, location's or species' page has all its notes up to the chapter limit. Summaries and notes are edited in place, and saving an empty note deletes it. A book is deleted from its own page.
  - `Items` / `Item` serve characters, locations and species; the kind comes from the route (`Mobile.kind()`), with the per-kind settings in `mobile.js`. Their routes are `/book/:bookId/chapters/:chapterId` and `/book/:bookId/<kind>/:itemId`; on a computer these open the list screen.
  - Account Info, Email / Login and the book popups behave exactly as on a computer, so their phone HTML uses the same ids and runs the computer's JS (`getScript`). Change those ids in both files together. A screen using the phone book popup awaits `window.BookEditReady` before `BookEdit.open`.
  - Every phone style is under `.m-app` (the phone shell), so none of it reaches the computer screens. Fields are 16px: an iPhone zooms in on smaller ones. Fields get a generous width and `max-width: 100%` fits them to the screen.
  - Lists and notes are built with `DOMUtils` (no Kiss component draws tappable rows), always through `DOMUtils.text`, never as HTML.
  - To check a phone screen in headless Chromium, set a viewport under 600 wide (CDP `Emulation.setDeviceMetricsOverride`), with `screenWidth` / `screenHeight` to match a real phone.

## Configuration (`src/main/backend/application.ini`)

Not committed (`.gitignore`); `application.ini.example` is the same file with the secrets blank. BookLion's keys, after Kiss's own:

| Key | Use |
|---|---|
| `DatabaseType`, `DatabaseHost`, `DatabasePort`, `DatabaseName`, `DatabaseUser`, `DatabasePassword` | PostgreSQL `booklion`. A matching line in `~/.pgpass` of the user running Tomcat supplies whatever is blank, and its password wins over `DatabasePassword` (see "PostgreSQL Password File" in `AI/KnowledgeBase.md`), so a server's database password can stay out of the WAR |
| `MaxWorkerThreads` (30), `UserInactiveSeconds` (3600) | Kiss; the pool can reach `MaxWorkerThreads + 5`, see `DatabaseMaxPoolSize` if the database server is shared |
| `PasswordPepper` | Secret; must match production exactly |
| `EmailEnabled` | `false` in development: emails are written to `tomcat/logs/catalina.out` instead of sent |
| `PostmarkUrl`, `PostmarkToken` | Postmark API; the token is secret |
| `EmailFromName`, `EmailFromAddress`, `SupportEmail` | Sender, and where Support requests go |
| `SiteUrl` | Used in email text (the Terms of Use link) |

## Running and checking

- Ports: front end 8700, back end 8701, shutdown 8702, debug 8703. `./bld develop`, or `./bld start-backend` / `./bld stop-backend` with the front end on 8700; the back end also serves the whole app on 8701, with the enforcing CSP.
- `./bld war` writes `work/BookLion.war` (production settings) and does not touch the local Tomcat. It includes `application.ini`.
- There are no automated tests. Each phase of the port was checked over `/rest` with curl and in headless Chromium against the local database: as an administrator, a plain user and the guest, with test users inserted with a plain-text password (hashed at first login) and all test data deleted afterward.

## Kiss notes to upstream

Found during the port. They belong in Kiss (code or `AI/KnowledgeBase.md`), which this project doesn't edit:
- An unknown or non-service method name returns "Error running <absolute path> <method>()" to the caller (`GroovyService.tryGroovy`); the path should go only to the log.
- `Record.addRecord()` doesn't populate a serial primary key; `addRecordAutoInc()` does. The KnowledgeBase insertion pattern doesn't mention this.
- `list-box` `setValue(val, idx)` changes a row's value, not the selection; select with `selectIndex`.
- `text-input` `isError` only reports an empty field when the control has the `required` attribute.
- `menu-button` has no way to remove an item.
- `MainServlet.getEnvironment` returns `Object`, not `String`.
- `Utils.showMessage`, `yesNo` and `waitMessage` mean to narrow their 400px box on a small screen, but measure it while it is hidden (width 0), so they never do; on a phone under 420px wide it runs off the edge. `mobile/mobile.css` caps it with `max-width`.
- `PgPassFile` and `DbConnectionSettings` log their warnings (password file ignored for loose permissions; ambiguous file) at WARN, but the shipped `log4j2.xml` has the root logger at `error` and only `MainServlet` raises its own level, so in a running application those warnings never reach `catalina.out`. Seen here: a 0644 password file was ignored silently.
- A failed login returns `_ErrorCode` 2, which `Server.call` treats as an expired session: after the "Invalid login." message it logs out and reloads the page, so the login form loses the email the user typed. A failed login should be an ordinary error.
