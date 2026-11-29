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
 * Authors, which books pick from (up to three per book).
 */
class Authors {

    /** The GWT author picker showed at most this many matches. */
    private static final int MAX_MATCHES = 30

    /**
     * Authors whose last name starts with the given text, ignoring case.
     * <br>
     * in: lname (blank = everyone, up to the limit)
     * <br>
     * out: authors [{authorId, lname, fname, name}], more (true when the limit cut the list short)
     */
    void search(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        String lname = injson.getString("lname")?.trim() ?: ""
        List<Record> recs = db.fetchAll(MAX_MATCHES + 1,
                "select author_id, lname, fname from author where lower(lname) like ? escape '\\' " +
                        "order by lower(lname), lower(coalesce(fname, '')), author_id",
                Input.likeLiteral(lname.toLowerCase()) + "%")
        JSONArray authors = new JSONArray()
        for (int i = 0; i < recs.size() && i < MAX_MATCHES; i++) {
            Record rec = recs.get(i)
            JSONObject a = new JSONObject()
            a.put("authorId", rec.getLong("author_id"))
            a.put("lname", rec.getString("lname"))
            a.put("fname", rec.getString("fname") ?: "")
            a.put("name", Names.author(rec.getString("lname"), rec.getString("fname")))
            authors.put(a)
        }
        outjson.put("authors", authors)
        outjson.put("more", recs.size() > MAX_MATCHES)
    }

    /**
     * in: lname, fname (optional)
     * <br>
     * out: authorId, name
     */
    void add(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        String lname = Input.required(injson, "lname", "Last (or only) name", 40)
        String fname = Input.optional(injson, "fname", "First name", 40)
        Record rec = db.newRecord("author")
        rec.set("lname", lname)
        rec.set("fname", fname)
        History.stampNew(rec, userId)
        outjson.put("authorId", ((Number) rec.addRecordAutoInc()).longValue())
        outjson.put("name", Names.author(lname, fname))
    }

    /**
     * in: authorId, lname, fname (optional)
     * <br>
     * out: name
     */
    void update(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        long authorId = Input.id(injson, "authorId", "Author")
        String lname = Input.required(injson, "lname", "Last (or only) name", 40)
        String fname = Input.optional(injson, "fname", "First name", 40)
        Record rec = fetch(db, authorId)
        if (rec.getString("lname") != lname || (rec.getString("fname") ?: null) != fname) {
            History.modify(rec, userId)
            rec.set("lname", lname)
            rec.set("fname", fname)
            rec.update()
        }
        outjson.put("name", Names.author(lname, fname))
    }

    /**
     * An author that a book uses cannot be deleted.
     * <br>
     * in: authorId
     */
    void delete(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        long authorId = Input.id(injson, "authorId", "Author")
        Record rec = fetch(db, authorId)
        long books = db.fetchCount("select book_id from book where author1_id = ? or author2_id = ? or author3_id = ?",
                authorId, authorId, authorId)
        if (books > 0)
            throw new UserException(Names.author(rec.getString("lname"), rec.getString("fname")) + " is an author of " + books +
                    (books == 1 ? " book" : " books") + " and cannot be deleted.")
        History.delete(rec, userId)
    }

    //  ---------------------------------------------------------------------------------

    private static Record fetch(Connection db, long authorId) {
        Record rec = db.fetchOne("select * from author where author_id = ?", authorId)
        if (rec == null)
            throw new UserException("That author no longer exists.")
        return rec
    }
}
