package com.booklion;

import org.kissweb.UserException;
import org.kissweb.database.Connection;
import org.kissweb.database.Record;
import org.kissweb.json.JSONArray;
import org.kissweb.json.JSONObject;

import java.sql.SQLException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Free text stored the GWT way: a chapter's summary, and the per-chapter notes on a character,
 * location or species (the <code>*_log</code> tables).
 * <br><br>
 * Each of those tables has two columns for the text.  Text of up to 2000 characters goes in
 * <code>description</code> (<code>varchar(2000)</code>) and longer text in
 * <code>text_description</code> (<code>text</code>); the other column is null.  Text is
 * normalized before it is stored.
 */
public final class Notes {

    /** The width of the <code>description</code> column. */
    public static final int SHORT_LIMIT = 2000;

    /**
     * What the notes belong to: a character, location or species.  Each has one note per chapter
     * in its <code>*_log</code> table, unique on (owner, chapter).
     */
    public static final class Kind {
        /** the <code>*_log</code> table */
        public final String table;
        /** the column in that table naming the owner */
        public final String ownerColumn;
        /** the owner's name in messages */
        public final String noun;

        private Kind(String table, String ownerColumn, String noun) {
            this.table = table;
            this.ownerColumn = ownerColumn;
            this.noun = noun;
        }
    }

    public static final Kind CHARACTER = new Kind("book_character_log", "book_character_id", "character");
    public static final Kind LOCATION = new Kind("location_log", "location_id", "location");
    public static final Kind SPECIES = new Kind("species_log", "species_id", "species");

    private Notes() {
    }

    /**
     * Every note on every owner of this kind in the book.
     *
     * @return owner id -> [{chapterId, seqno, note}] in reading order
     */
    public static Map<Long, JSONArray> forBook(Connection db, Kind kind, long bookId) throws Exception {
        Map<Long, JSONArray> out = new HashMap<>();
        List<Record> recs = db.fetchAll("select l.*, c.seqno from " + kind.table + " l join chapter c on c.chapter_id = l.chapter_id " +
                "where c.book_id = ? order by l." + kind.ownerColumn + ", c.seqno", bookId);
        for (Record rec : recs) {
            String txt = get(rec);
            if (txt == null)
                continue;
            JSONObject n = new JSONObject();
            n.put("chapterId", rec.getLong("chapter_id"));
            n.put("seqno", rec.getShort("seqno"));
            n.put("note", txt);
            out.computeIfAbsent(rec.getLong(kind.ownerColumn), k -> new JSONArray()).put(n);
        }
        return out;
    }

    /**
     * Save the note one owner has for one chapter: add it, change it, or (when the text is empty)
     * delete it, with history.
     *
     * @param ownerChapter the chapter the owner first appeared in (needs <code>book_id</code> and <code>seqno</code>)
     * @return the note as stored, after normalization ("" when there is none)
     */
    public static String save(Connection db, long userId, Kind kind, long ownerId, Record ownerChapter, long chapterId, String text) throws Exception {
        Record chapter = BookChapters.get(db, chapterId, ownerChapter.getLong("book_id"));
        String txt = normalize(text);
        if (txt != null && chapter.getShort("seqno") < ownerChapter.getShort("seqno"))
            throw new UserException("You can't add a " + kind.noun + " log prior to when the " + kind.noun + " was introduced.  You can edit the " +
                    kind.noun + " to change when they were introduced.");
        Record rec = db.fetchOne("select * from " + kind.table + " where " + kind.ownerColumn + " = ? and chapter_id = ?", ownerId, chapterId);
        if (rec == null) {
            if (txt == null)
                return "";
            rec = db.newRecord(kind.table);
            rec.set(kind.ownerColumn, ownerId);
            rec.set("chapter_id", chapterId);
            set(rec, txt);
            History.stampNew(rec, userId);
            rec.addRecord();
        } else if (txt == null)
            History.delete(rec, userId);
        else if (changes(rec, txt)) {
            History.modify(rec, userId);
            set(rec, txt);
            rec.update();
        }
        return txt == null ? "" : txt;
    }

    /**
     * Delete every note an owner has, with history.
     *
     * @return the number deleted
     */
    public static int deleteAll(Connection db, long userId, Kind kind, long ownerId) throws Exception {
        List<Record> recs = db.fetchAll("select * from " + kind.table + " where " + kind.ownerColumn + " = ?", ownerId);
        for (Record rec : recs)
            History.delete(rec, userId);
        return recs.size();
    }

    /**
     * The GWT normalization: trim, drop carriage returns and the spaces around line breaks, and
     * turn every run of line breaks into one blank line (a paragraph break).
     *
     * @return the normalized text, or <code>null</code> when it is empty
     */
    public static String normalize(String str) {
        if (str == null)
            return null;
        str = str.trim();
        if (str.isEmpty())
            return null;
        str = str.replace("\r", "");
        str = str.replaceAll("\n +", "\n");
        str = str.replaceAll(" +\n", "\n");
        str = str.replaceAll("\n+", "\r");
        str = str.replace("\r", "\n\n");
        return str;
    }

    /**
     * @return the record's text, or <code>null</code> when it has none
     */
    public static String get(Record rec) throws SQLException {
        String txt = rec.getString("description");
        if (txt == null)
            txt = rec.getString("text_description");
        return txt;
    }

    /**
     * Normalize the text and put it in the column its length calls for.
     */
    public static void set(Record rec, String txt) {
        txt = normalize(txt);
        if (txt == null) {
            rec.set("description", null);
            rec.set("text_description", null);
        } else if (txt.length() > SHORT_LIMIT) {
            rec.set("description", null);
            rec.set("text_description", txt);
        } else {
            rec.set("description", txt);
            rec.set("text_description", null);
        }
    }

    /**
     * @return true when storing <code>txt</code> would change the record's text
     */
    public static boolean changes(Record rec, String txt) throws SQLException {
        String now = get(rec);
        String next = normalize(txt);
        return now == null ? next != null : !now.equals(next);
    }
}
