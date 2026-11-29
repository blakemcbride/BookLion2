package services

import com.booklion.Access
import com.booklion.History
import com.booklion.Input
import com.booklion.Names
import org.kissweb.UserException
import org.kissweb.database.Connection
import org.kissweb.database.Record
import org.kissweb.json.JSONArray
import org.kissweb.json.JSONObject
import org.kissweb.restServer.ProcessServlet

/**
 * Books.  Each book has a genre and one to three authors.
 */
class Books {

    /** Rows per page of the book list (the GWT grid's page size). */
    private static final int PAGE_SIZE = 50

    /** Sort keys the book list may send, each with its fixed ORDER BY. */
    private static final Map<String, String> SORTS = [
            title : "lower(b.book_title) %1\$s, b.book_id",
            author: "lower(a1.lname) %1\$s, lower(coalesce(a1.fname, '')) %1\$s, lower(b.book_title), b.book_id",
            genre : "lower(g.genre_name) %1\$s, lower(b.book_title), b.book_id"
    ]

    private static final String SELECT =
            "select b.book_id, b.book_title, b.year_published, b.description, b.genre_id, g.genre_name, " +
                    "b.author1_id, a1.lname as a1_lname, a1.fname as a1_fname, " +
                    "b.author2_id, a2.lname as a2_lname, a2.fname as a2_fname, " +
                    "b.author3_id, a3.lname as a3_lname, a3.fname as a3_fname " +
                    "from book b " +
                    "join genre g on g.genre_id = b.genre_id " +
                    "join author a1 on a1.author_id = b.author1_id " +
                    "left join author a2 on a2.author_id = b.author2_id " +
                    "left join author a3 on a3.author_id = b.author3_id "

    /**
     * One page of the book list.
     * <br>
     * in: page (from 0), title (show only titles starting with this, ignoring case),
     *     sort (title, author or genre), asc (true or false)
     * <br>
     * out: books [{bookId, title, authors, genre}], page (the page returned), pageSize, total
     */
    void list(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        String title = injson.getString("title")?.trim() ?: ""
        String where = "where lower(b.book_title) like ? escape '\\' "
        String arg = Input.likeLiteral(title.toLowerCase()) + "%"

        String sort = SORTS.containsKey(injson.getString("sort")) ? injson.getString("sort") : "title"
        String dir = injson.getBoolean("asc", true) ? "asc" : "desc"
        String orderBy = "order by " + String.format(SORTS.get(sort), dir)

        long total = db.fetchCount("select b.book_id from book b " + where, arg)
        int lastPage = total == 0 ? 0 : (int) ((total - 1) / PAGE_SIZE)
        int page = Math.max(0, Math.min(injson.getInt("page", 0), lastPage))

        JSONArray books = new JSONArray()
        for (Record rec : db.fetchAll(page, PAGE_SIZE, SELECT + where + orderBy, arg)) {
            JSONObject b = new JSONObject()
            b.put("bookId", rec.getLong("book_id"))
            b.put("title", rec.getString("book_title"))
            b.put("authors", authors(rec))
            b.put("genre", rec.getString("genre_name"))
            books.put(b)
        }
        outjson.put("books", books)
        outjson.put("page", page)
        outjson.put("pageSize", PAGE_SIZE)
        outjson.put("total", total)
    }

    /**
     * in: bookId
     * <br>
     * out: bookId, title, yearPublished, description, genreId, genre, author1Id, author1, author2Id, author2,
     *      author3Id, author3 (missing authors are 0 and ""), authors (all of them, comma separated)
     */
    void get(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long bookId = Input.id(injson, "bookId", "Book")
        Record rec = db.fetchOne(SELECT + "where b.book_id = ?", bookId)
        if (rec == null)
            throw new UserException("That book no longer exists.")
        outjson.put("bookId", bookId)
        outjson.put("title", rec.getString("book_title"))
        outjson.put("yearPublished", rec.getInt("year_published") ?: 0)
        outjson.put("description", rec.getString("description") ?: "")
        outjson.put("genreId", rec.getInt("genre_id"))
        outjson.put("genre", rec.getString("genre_name"))
        for (int i = 1; i <= 3; i++) {
            outjson.put("author" + i + "Id", rec.getLong("author" + i + "_id") ?: 0L)
            outjson.put("author" + i, Names.author(rec.getString("a" + i + "_lname"), rec.getString("a" + i + "_fname")) ?: "")
        }
        outjson.put("authors", authors(rec))
    }

    /**
     * in: title, yearPublished, description, genreId, author1Id, author2Id, author3Id (0 = none)
     * <br>
     * out: bookId
     */
    void add(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        Record rec = db.newRecord("book")
        setFields(rec, injson, db)
        History.stampNew(rec, userId)
        outjson.put("bookId", ((Number) rec.addRecordAutoInc()).longValue())
    }

    /**
     * in: bookId plus the fields of <code>add</code>
     */
    void update(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        long bookId = Input.id(injson, "bookId", "Book")
        Record rec = fetch(db, bookId)
        Map<String, Object> before = snapshot(rec)
        Record changed = db.newRecord("book")
        setFields(changed, injson, db)
        if (snapshot(changed) != before) {
            History.modify(rec, userId)
            setFields(rec, injson, db)
            rec.update()
        }
    }

    /**
     * A book with chapters cannot be deleted.
     * <br>
     * in: bookIds [ids]
     */
    void delete(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        JSONArray ids = injson.getJSONArray("bookIds")
        if (ids == null || ids.length() == 0)
            throw new UserException("No book was selected.")
        for (int i = 0; i < ids.length(); i++) {
            Record rec = fetch(db, ids.getLong(i))
            long chapters = db.fetchCount("select chapter_id from chapter where book_id = ?", rec.getLong("book_id"))
            if (chapters > 0)
                throw new UserException("\"" + rec.getString("book_title") + "\" has " + chapters +
                        (chapters == 1 ? " chapter" : " chapters") + " and cannot be deleted.  Delete its chapters first.")
            History.delete(rec, userId)
        }
    }

    //  ---------------------------------------------------------------------------------

    private static final List<String> FIELDS = ["book_title", "year_published", "description", "genre_id",
                                                "author1_id", "author2_id", "author3_id"]

    private static void setFields(Record rec, JSONObject injson, Connection db) {
        String title = Input.required(injson, "title", "Book Title", 80)
        int year = Input.intRange(injson, "yearPublished", "Year Published", 0, 2100, 0)
        String description = injson.getString("description")?.trim() ?: null
        if (description != null && description.length() > 2000)
            throw new UserException("Book Description may be at most 2000 characters.")

        Long genreId = Input.optionalId(injson, "genreId")
        if (genreId == null)
            throw new UserException("Please select a genre.")
        if (!db.exists("select genre_id from genre where genre_id = ?", genreId.intValue()))
            throw new UserException("That genre no longer exists.")

        //  Author 1 is required; authors 2 and 3 are optional and close up any gap.
        List<Long> authorIds = [Input.optionalId(injson, "author1Id")]
        if (authorIds[0] == null)
            throw new UserException("Please select Author 1.")
        for (String key : ["author2Id", "author3Id"]) {
            Long id = Input.optionalId(injson, key)
            if (id != null)
                authorIds.add(id)
        }
        for (Long id : authorIds)
            if (!db.exists("select author_id from author where author_id = ?", id))
                throw new UserException("One of the selected authors no longer exists.")

        rec.set("book_title", title)
        rec.set("year_published", year)
        rec.set("description", description)
        rec.set("genre_id", genreId.intValue())
        rec.set("author1_id", authorIds[0])
        rec.set("author2_id", authorIds.size() > 1 ? authorIds[1] : null)
        rec.set("author3_id", authorIds.size() > 2 ? authorIds[2] : null)
    }

    private static Map<String, Object> snapshot(Record rec) {
        Map<String, Object> m = [:]
        for (String f : FIELDS) {
            Object v = rec.get(f)
            m.put(f, v instanceof Number ? ((Number) v).longValue() : v)
        }
        return m
    }

    private static Record fetch(Connection db, long bookId) {
        Record rec = db.fetchOne("select * from book where book_id = ?", bookId)
        if (rec == null)
            throw new UserException("That book no longer exists.")
        return rec
    }

    /**
     * All of a book's authors as the GWT book list showed them: "Last, First" joined with "; ".
     */
    private static String authors(Record rec) {
        List<String> names = []
        for (int i = 1; i <= 3; i++) {
            String n = Names.author(rec.getString("a" + i + "_lname"), rec.getString("a" + i + "_fname"))
            if (n)
                names.add(n)
        }
        return names.join("; ")
    }
}
