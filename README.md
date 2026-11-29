[![](src/main/frontend/images/booklion.png)](https://booklion.com)


# BookLion

## Book Summaries You Can Edit

BookLion is a web-based, publicly accessible ([https://booklion.com](https://booklion.com)) system designed to allow the user to store
the following information about a book they are reading:

- Book title, author, year, genre, and description
- Chapter summaries
- Character descriptions
- Locations
- Species

The system allows book summaries to be shared among all users of the system so that if
one person enters information about a book, other users of the system can view and edit 
notes on all books.

The system also tracks the chapter with which each note is associated.  This way, other
users can limit what they see and avoid unwanted spoilers.

BookLion works on computers, tablets and phones.  Phones get their own set of screens.

### Technology

BookLion is written on KISS, my open-source, full-stack web development framework.
You can check it out at [https://kissweb.org](https://kissweb.org) or [https://github.com/blakemcbride/Kiss](https://github.com/blakemcbride/Kiss)

- Front end: JavaScript and HTML using Kiss components, with no compile step
- Back end: Groovy web services and a few Java helpers, run by Kiss on Tomcat 11
- Database: PostgreSQL (schema in `schema/booklion.sql`), through Kiss's own database layer, with no ORM

BookLion was the first web-based application I wrote from scratch.  Not fully understanding the
landscape, wanting to avoid HTML, and falling for Google's hype, I originally built it with the
Google Web Toolkit (GWT), Sencha GXT and the Hibernate ORM.  They turned out to be poor choices,
and that experience is part of why I wrote KISS.  In 2026 BookLion was rewritten on KISS, using
the same database.

This system requires:

- Java 17 or later
- PostgreSQL

The build downloads everything else, including Tomcat.

- Configuration is in `src/main/backend/application.ini`.  It holds secrets and is not committed;
  `application.ini.example` is the same file with the database password, `PasswordPepper` and
  `PostmarkToken` left blank.  `PasswordPepper` must be the value the stored passwords were made with.
- `./bld develop` builds and runs the system locally at [http://localhost:8700](http://localhost:8700).
- `./bld war` builds `work/BookLion.war` for deployment on Tomcat 11.

The home for the code is at [https://github.com/blakemcbride/BookLion2](https://github.com/blakemcbride/BookLion2).
The original GWT version is at [https://github.com/blakemcbride/BookLion](https://github.com/blakemcbride/BookLion).
