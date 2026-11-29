package services

import com.booklion.Access
import com.booklion.BookChapters
import com.booklion.History
import com.booklion.Input
import com.booklion.Notes
import org.kissweb.UserException
import org.kissweb.database.Connection
import org.kissweb.database.Record
import org.kissweb.json.JSONArray
import org.kissweb.json.JSONObject
import org.kissweb.restServer.ProcessServlet

/**
 * The species of a book.  Each belongs to the chapter it first appears in and has one note per
 * chapter (<code>species_log</code>).  Every character has a species; a book's first chapter brings "Human".
 */
class Species {

    /**
     * in: bookId
     * <br>
     * out: chapters [{chapterId, seqno, label}] in reading order,
     *      species [{speciesId, name, chapterId, seqno, characters (how many), notes [{chapterId, seqno, note}]}] by name
     */
    void list(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long bookId = Input.id(injson, "bookId", "Book")
        outjson.put("chapters", BookChapters.list(db, bookId))
        Map<Long, JSONArray> notes = Notes.forBook(db, Notes.SPECIES, bookId)
        JSONArray species = new JSONArray()
        for (Record rec : db.fetchAll("select s.species_id, s.species_name, s.chapter_id, c.seqno, " +
                "(select count(*) from book_character bc where bc.species_id = s.species_id) as characters " +
                "from species s join chapter c on c.chapter_id = s.chapter_id where c.book_id = ? " +
                "order by lower(s.species_name), s.species_id", bookId)) {
            long id = rec.getLong("species_id")
            JSONObject s = new JSONObject()
            s.put("speciesId", id)
            s.put("name", rec.getString("species_name"))
            s.put("chapterId", rec.getLong("chapter_id"))
            s.put("seqno", rec.getShort("seqno"))
            s.put("characters", ((Number) rec.get("characters")).longValue())
            s.put("notes", notes.get(id) ?: new JSONArray())
            species.put(s)
        }
        outjson.put("species", species)
    }

    /**
     * in: bookId, chapterId (first appeared in), name
     * <br>
     * out: speciesId
     */
    void add(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        long bookId = Input.id(injson, "bookId", "Book")
        Record rec = db.newRecord("species")
        rec.set("species_name", Input.required(injson, "name", "Species Name", 30))
        rec.set("chapter_id", chapter(db, injson, bookId))
        History.stampNew(rec, userId)
        outjson.put("speciesId", ((Number) rec.addRecordAutoInc()).longValue())
    }

    /**
     * in: speciesId, chapterId, name
     */
    void update(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        Record rec = fetch(db, Input.id(injson, "speciesId", "Species"))
        long bookId = BookChapters.get(db, rec.getLong("chapter_id"), null).getLong("book_id")
        String name = Input.required(injson, "name", "Species Name", 30)
        long chapterId = chapter(db, injson, bookId)
        if (name != rec.getString("species_name") || chapterId != rec.getLong("chapter_id")) {
            History.modify(rec, userId)
            rec.set("species_name", name)
            rec.set("chapter_id", chapterId)
            rec.update()
        }
    }

    /**
     * Save the species' note for one chapter.  Empty text deletes it.
     * <br>
     * in: speciesId, chapterId, note
     * <br>
     * out: note (as stored)
     */
    void saveNote(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        Record rec = fetch(db, Input.id(injson, "speciesId", "Species"))
        Record firstChapter = BookChapters.get(db, rec.getLong("chapter_id"), null)
        outjson.put("note", Notes.save(db, userId, Notes.SPECIES, rec.getLong("species_id"), firstChapter,
                Input.id(injson, "chapterId", "Chapter"), injson.getString("note")))
    }

    /**
     * Delete a species and its notes.  A species that characters have is refused.
     * <br>
     * in: speciesId
     */
    void delete(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        Record rec = fetch(db, Input.id(injson, "speciesId", "Species"))
        long n = db.fetchCount("select book_character_id from book_character where species_id = ?", rec.getLong("species_id"))
        if (n > 0)
            throw new UserException(rec.getString("species_name") + " is the species of " + n + (n == 1 ? " character" : " characters") +
                    " and cannot be deleted.")
        Notes.deleteAll(db, userId, Notes.SPECIES, rec.getLong("species_id"))
        History.delete(rec, userId)
    }

    //  ---------------------------------------------------------------------------------

    private static long chapter(Connection db, JSONObject injson, long bookId) {
        Long chapterId = Input.optionalId(injson, "chapterId")
        if (chapterId == null)
            throw new UserException("Valid chapter must be selected.")
        return BookChapters.get(db, chapterId, bookId).getLong("chapter_id")
    }

    private static Record fetch(Connection db, long speciesId) {
        Record rec = db.fetchOne("select * from species where species_id = ?", speciesId)
        if (rec == null)
            throw new UserException("That species no longer exists.")
        return rec
    }
}
