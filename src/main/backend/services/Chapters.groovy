package services

import com.booklion.Access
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
 * The chapters of a book, in reading order (<code>seqno</code>), each with a free-text summary.
 */
class Chapters {

    /**
     * in: bookId
     * <br>
     * out: chapters [{chapterId, seqno, designation, name, label, summary}] in reading order.
     *      <code>label</code> is "designation - name" (or just the designation), as the GWT chapter picker showed it.
     */
    void list(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long bookId = Input.id(injson, "bookId", "Book")
        JSONArray chapters = new JSONArray()
        for (Record rec : db.fetchAll("select * from chapter where book_id = ? order by seqno", bookId)) {
            JSONObject c = new JSONObject()
            String designation = rec.getString("chapter_designation")
            String name = rec.getString("chapter_name") ?: ""
            c.put("chapterId", rec.getLong("chapter_id"))
            c.put("seqno", rec.getShort("seqno"))
            c.put("designation", designation)
            c.put("name", name)
            c.put("label", name ? designation + " - " + name : designation)
            c.put("summary", Notes.get(rec) ?: "")
            chapters.put(c)
        }
        outjson.put("chapters", chapters)
    }

    /**
     * A new chapter goes after the book's last chapter.  When it is the book's first chapter, the
     * "Human" species is added to the book in that chapter, as the GWT system did.
     * <br>
     * in: bookId, designation, name (optional)
     * <br>
     * out: chapterId
     */
    void add(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        long bookId = Input.id(injson, "bookId", "Book")
        String designation = Input.required(injson, "designation", "Chapter Designation", 20)
        String name = Input.optional(injson, "name", "Chapter Title", 80)
        if (!db.exists("select book_id from book where book_id = ?", bookId))
            throw new UserException("That book no longer exists.")

        Record last = db.fetchOne("select max(seqno) as seqno from chapter where book_id = ?", bookId)
        Number lastSeqno = (Number) last.get("seqno")
        int seqno = lastSeqno == null ? 1 : lastSeqno.intValue() + 1
        if (seqno > Short.MAX_VALUE)
            throw new UserException("A book may have at most " + Short.MAX_VALUE + " chapters.")

        Record rec = db.newRecord("chapter")
        rec.set("book_id", bookId)
        rec.set("seqno", (short) seqno)
        rec.set("chapter_designation", designation)
        rec.set("chapter_name", name)
        History.stampNew(rec, userId)
        long chapterId = ((Number) rec.addRecordAutoInc()).longValue()
        outjson.put("chapterId", chapterId)

        boolean hasSpecies = db.exists("select s.species_id from species s join chapter c on c.chapter_id = s.chapter_id where c.book_id = ?", bookId)
        if (seqno == 1 && !hasSpecies) {
            Record human = db.newRecord("species")
            human.set("chapter_id", chapterId)
            human.set("species_name", "Human")
            History.stampNew(human, userId)
            human.addRecord()
        }
    }

    /**
     * Change a chapter's designation or title.
     * <br>
     * in: chapterId, designation, name (optional)
     */
    void update(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        long chapterId = Input.id(injson, "chapterId", "Chapter")
        String designation = Input.required(injson, "designation", "Chapter Designation", 20)
        String name = Input.optional(injson, "name", "Chapter Title", 80)
        Record rec = fetch(db, chapterId)
        if (rec.getString("chapter_designation") != designation || (rec.getString("chapter_name") ?: null) != name) {
            History.modify(rec, userId)
            rec.set("chapter_designation", designation)
            rec.set("chapter_name", name)
            rec.update()
        }
    }

    /**
     * in: chapterId, summary
     * <br>
     * out: summary (as stored, after normalization)
     */
    void saveSummary(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        long chapterId = Input.id(injson, "chapterId", "Chapter")
        String summary = injson.getString("summary")
        Record rec = fetch(db, chapterId)
        if (Notes.changes(rec, summary)) {
            History.modify(rec, userId)
            Notes.set(rec, summary)
            rec.update()
        }
        outjson.put("summary", Notes.get(rec) ?: "")
    }

    /**
     * A chapter that a character, location or species (or one of their notes) refers to cannot be deleted.
     * <br>
     * in: chapterId
     */
    void delete(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        long chapterId = Input.id(injson, "chapterId", "Chapter")
        Record rec = fetch(db, chapterId)
        List<String> uses = []
        addUse(db, uses, "book_character", chapterId, "character", "characters")
        addUse(db, uses, "location", chapterId, "location", "locations")
        addUse(db, uses, "species", chapterId, "species", "species")
        long notes = 0
        for (String t : ["book_character_log", "location_log", "species_log"])
            notes += db.fetchCount("select chapter_id from " + t + " where chapter_id = ?", chapterId)
        if (notes > 0)
            uses.add(notes + (notes == 1 ? " note" : " notes"))
        if (uses)
            throw new UserException("Chapter " + rec.getString("chapter_designation") + " cannot be deleted because " +
                    join(uses) + (uses.size() == 1 && uses[0].startsWith("1 ") ? " refers" : " refer") + " to it.")
        History.delete(rec, userId)
    }

    //  ---------------------------------------------------------------------------------

    private static void addUse(Connection db, List<String> uses, String table, long chapterId, String one, String many) {
        long n = db.fetchCount("select chapter_id from " + table + " where chapter_id = ?", chapterId)
        if (n > 0)
            uses.add(n + " " + (n == 1 ? one : many))
    }

    private static String join(List<String> items) {
        if (items.size() == 1)
            return items[0]
        return items.subList(0, items.size() - 1).join(", ") + " and " + items[items.size() - 1]
    }

    private static Record fetch(Connection db, long chapterId) {
        Record rec = db.fetchOne("select * from chapter where chapter_id = ?", chapterId)
        if (rec == null)
            throw new UserException("That chapter no longer exists.")
        return rec
    }
}
