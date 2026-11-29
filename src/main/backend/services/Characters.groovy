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
 * The characters of a book.  Each belongs to the chapter it first appears in, has a species,
 * and has one note per chapter (<code>book_character_log</code>).
 */
class Characters {

    /** name fields: column -> [input key, label, max length] */
    private static final Map<String, List> TEXT_FIELDS = [
            fname       : ["fname", "First name", 50],
            lname       : ["lname", "Last name", 60],
            suffix      : ["suffix", "Suffix", 5],
            nickname    : ["nickname", "Nickname", 20],
            affiliation : ["affiliation", "Affiliation", 30],
            occupation  : ["occupation", "Occupation", 30],
            relationship: ["relationship", "Relationship", 30]
    ]

    /**
     * in: bookId
     * <br>
     * out: chapters [{chapterId, seqno, label}] in reading order,
     *      species [{speciesId, name, chapterId, seqno}] by name (for the species picker),
     *      characters [{characterId, chapterId, seqno, speciesId, species, fname, lname, suffix, nickname,
     *                   gender, relevance, affiliation, occupation, relationship, notes [{chapterId, seqno, note}]}]
     *      ordered by last name, then first name (as GWT)
     */
    void list(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long bookId = Input.id(injson, "bookId", "Book")
        outjson.put("chapters", BookChapters.list(db, bookId))

        JSONArray species = new JSONArray()
        for (Record rec : db.fetchAll("select s.species_id, s.species_name, s.chapter_id, c.seqno from species s " +
                "join chapter c on c.chapter_id = s.chapter_id where c.book_id = ? order by lower(s.species_name)", bookId)) {
            JSONObject s = new JSONObject()
            s.put("speciesId", rec.getLong("species_id"))
            s.put("name", rec.getString("species_name"))
            s.put("chapterId", rec.getLong("chapter_id"))
            s.put("seqno", rec.getShort("seqno"))
            species.put(s)
        }
        outjson.put("species", species)

        Map<Long, JSONArray> notes = Notes.forBook(db, Notes.CHARACTER, bookId)
        JSONArray characters = new JSONArray()
        for (Record rec : db.fetchAll("select bc.*, c.seqno, s.species_name from book_character bc " +
                "join chapter c on c.chapter_id = bc.chapter_id join species s on s.species_id = bc.species_id " +
                "where c.book_id = ? order by lower(bc.lname), lower(bc.fname), bc.book_character_id", bookId)) {
            long id = rec.getLong("book_character_id")
            JSONObject c = new JSONObject()
            c.put("characterId", id)
            c.put("chapterId", rec.getLong("chapter_id"))
            c.put("seqno", rec.getShort("seqno"))
            c.put("speciesId", rec.getLong("species_id"))
            c.put("species", rec.getString("species_name"))
            for (String col : TEXT_FIELDS.keySet())
                c.put((String) TEXT_FIELDS[col][0], rec.getString(col) ?: "")
            c.put("gender", rec.getString("gender")?.trim() ?: "U")
            c.put("relevance", rec.getString("relevance")?.trim() ?: "U")
            c.put("notes", notes.get(id) ?: new JSONArray())
            characters.put(c)
        }
        outjson.put("characters", characters)
    }

    /**
     * in: bookId, chapterId (first appeared in), speciesId, fname, lname, suffix, nickname,
     *     gender (M, F, N or U), relevance (P, S, I or U), affiliation, occupation, relationship
     * <br>
     * out: characterId
     */
    void add(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        long bookId = Input.id(injson, "bookId", "Book")
        Record rec = db.newRecord("book_character")
        setFields(db, rec, injson, bookId)
        History.stampNew(rec, userId)
        outjson.put("characterId", ((Number) rec.addRecordAutoInc()).longValue())
    }

    /**
     * in: characterId and the fields of <code>add</code>
     */
    void update(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        Record rec = fetch(db, Input.id(injson, "characterId", "Character"))
        long bookId = BookChapters.get(db, rec.getLong("chapter_id"), null).getLong("book_id")
        Map<String, Object> before = snapshot(rec)
        Record changed = db.newRecord("book_character")
        setFields(db, changed, injson, bookId)
        Map<String, Object> after = snapshot(changed)
        if (before != after) {
            History.modify(rec, userId)
            for (String col : after.keySet())
                rec.set(col, after[col])
            rec.update()
        }
    }

    /**
     * Save the character's note for one chapter.  Empty text deletes it.
     * <br>
     * in: characterId, chapterId, note
     * <br>
     * out: note (as stored)
     */
    void saveNote(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        Record rec = fetch(db, Input.id(injson, "characterId", "Character"))
        Record firstChapter = BookChapters.get(db, rec.getLong("chapter_id"), null)
        outjson.put("note", Notes.save(db, userId, Notes.CHARACTER, rec.getLong("book_character_id"), firstChapter,
                Input.id(injson, "chapterId", "Chapter"), injson.getString("note")))
    }

    /**
     * Delete a character and its notes.
     * <br>
     * in: characterId
     */
    void delete(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        Record rec = fetch(db, Input.id(injson, "characterId", "Character"))
        Notes.deleteAll(db, userId, Notes.CHARACTER, rec.getLong("book_character_id"))
        History.delete(rec, userId)
    }

    //  ---------------------------------------------------------------------------------

    private static void setFields(Connection db, Record rec, JSONObject injson, long bookId) {
        for (String col : TEXT_FIELDS.keySet()) {
            List f = TEXT_FIELDS[col]
            rec.set(col, Input.optional(injson, (String) f[0], (String) f[1], (int) f[2]))
        }
        if (rec.getString("lname") == null && rec.getString("fname") == null && rec.getString("nickname") == null)
            throw new UserException("First, last, or nickname must be specified.")
        rec.set("gender", Input.code(injson, "gender", "Sex", "MFNU", "U"))
        rec.set("relevance", Input.code(injson, "relevance", "Relevance", "PSIU", "U"))

        Long chapterId = Input.optionalId(injson, "chapterId")
        if (chapterId == null)
            throw new UserException("Valid chapter must be selected.")
        rec.set("chapter_id", BookChapters.get(db, chapterId, bookId).getLong("chapter_id"))

        Long speciesId = Input.optionalId(injson, "speciesId")
        if (speciesId == null || !db.exists("select s.species_id from species s join chapter c on c.chapter_id = s.chapter_id " +
                "where s.species_id = ? and c.book_id = ?", speciesId, bookId))
            throw new UserException("Valid species must be selected.")
        rec.set("species_id", speciesId)
    }

    private static Map<String, Object> snapshot(Record rec) {
        Map<String, Object> m = [:]
        for (String col : TEXT_FIELDS.keySet())
            m[col] = rec.getString(col) ?: null
        m.gender = rec.getString("gender")?.trim()
        m.relevance = rec.getString("relevance")?.trim()
        m.chapter_id = ((Number) rec.get("chapter_id")).longValue()
        m.species_id = ((Number) rec.get("species_id")).longValue()
        return m
    }

    private static Record fetch(Connection db, long characterId) {
        Record rec = db.fetchOne("select * from book_character where book_character_id = ?", characterId)
        if (rec == null)
            throw new UserException("That character no longer exists.")
        return rec
    }
}
