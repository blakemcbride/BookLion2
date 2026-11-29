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
 * The locations of a book.  Each belongs to the chapter it first appears in and has one note per
 * chapter (<code>location_log</code>).  (<code>inside_location_id</code> was never used by GWT and is left alone.)
 */
class Locations {

    /**
     * in: bookId
     * <br>
     * out: chapters [{chapterId, seqno, label}] in reading order,
     *      locations [{locationId, name, chapterId, seqno, notes [{chapterId, seqno, note}]}] by name
     */
    void list(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long bookId = Input.id(injson, "bookId", "Book")
        outjson.put("chapters", BookChapters.list(db, bookId))
        Map<Long, JSONArray> notes = Notes.forBook(db, Notes.LOCATION, bookId)
        JSONArray locations = new JSONArray()
        for (Record rec : db.fetchAll("select l.location_id, l.loc_name, l.chapter_id, c.seqno from location l " +
                "join chapter c on c.chapter_id = l.chapter_id where c.book_id = ? order by lower(l.loc_name), l.location_id", bookId)) {
            long id = rec.getLong("location_id")
            JSONObject l = new JSONObject()
            l.put("locationId", id)
            l.put("name", rec.getString("loc_name"))
            l.put("chapterId", rec.getLong("chapter_id"))
            l.put("seqno", rec.getShort("seqno"))
            l.put("notes", notes.get(id) ?: new JSONArray())
            locations.put(l)
        }
        outjson.put("locations", locations)
    }

    /**
     * in: bookId, chapterId (first appeared in), name
     * <br>
     * out: locationId
     */
    void add(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        long bookId = Input.id(injson, "bookId", "Book")
        Record rec = db.newRecord("location")
        rec.set("loc_name", Input.required(injson, "name", "Location Name", 60))
        rec.set("chapter_id", chapter(db, injson, bookId))
        History.stampNew(rec, userId)
        outjson.put("locationId", ((Number) rec.addRecordAutoInc()).longValue())
    }

    /**
     * in: locationId, chapterId, name
     */
    void update(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        Record rec = fetch(db, Input.id(injson, "locationId", "Location"))
        long bookId = BookChapters.get(db, rec.getLong("chapter_id"), null).getLong("book_id")
        String name = Input.required(injson, "name", "Location Name", 60)
        long chapterId = chapter(db, injson, bookId)
        if (name != rec.getString("loc_name") || chapterId != rec.getLong("chapter_id")) {
            History.modify(rec, userId)
            rec.set("loc_name", name)
            rec.set("chapter_id", chapterId)
            rec.update()
        }
    }

    /**
     * Save the location's note for one chapter.  Empty text deletes it.
     * <br>
     * in: locationId, chapterId, note
     * <br>
     * out: note (as stored)
     */
    void saveNote(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        Record rec = fetch(db, Input.id(injson, "locationId", "Location"))
        Record firstChapter = BookChapters.get(db, rec.getLong("chapter_id"), null)
        outjson.put("note", Notes.save(db, userId, Notes.LOCATION, rec.getLong("location_id"), firstChapter,
                Input.id(injson, "chapterId", "Chapter"), injson.getString("note")))
    }

    /**
     * Delete a location and its notes.
     * <br>
     * in: locationId
     */
    void delete(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        Record rec = fetch(db, Input.id(injson, "locationId", "Location"))
        long inside = db.fetchCount("select location_id from location where inside_location_id = ?", rec.getLong("location_id"))
        if (inside > 0)
            throw new UserException(rec.getString("loc_name") + " cannot be deleted because " + inside +
                    (inside == 1 ? " location is" : " locations are") + " inside it.")
        Notes.deleteAll(db, userId, Notes.LOCATION, rec.getLong("location_id"))
        History.delete(rec, userId)
    }

    //  ---------------------------------------------------------------------------------

    private static long chapter(Connection db, JSONObject injson, long bookId) {
        Long chapterId = Input.optionalId(injson, "chapterId")
        if (chapterId == null)
            throw new UserException("Valid chapter must be selected.")
        return BookChapters.get(db, chapterId, bookId).getLong("chapter_id")
    }

    private static Record fetch(Connection db, long locationId) {
        Record rec = db.fetchOne("select * from location where location_id = ?", locationId)
        if (rec == null)
            throw new UserException("That location no longer exists.")
        return rec
    }
}
