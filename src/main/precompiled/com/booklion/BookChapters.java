package com.booklion;

import org.kissweb.UserException;
import org.kissweb.database.Connection;
import org.kissweb.database.Record;
import org.kissweb.json.JSONArray;
import org.kissweb.json.JSONObject;

/**
 * Chapter lookups shared by the services that tie things to chapters.
 */
public final class BookChapters {

    private BookChapters() {
    }

    /**
     * @return "designation - name", or just the designation, as the GWT chapter picker showed a chapter
     */
    public static String label(String designation, String name) {
        designation = designation == null ? "" : designation.trim();
        name = name == null ? "" : name.trim();
        return name.isEmpty() ? designation : designation + " - " + name;
    }

    /**
     * @return the book's chapters in reading order: [{chapterId, seqno, designation, label}]
     */
    public static JSONArray list(Connection db, long bookId) throws Exception {
        JSONArray out = new JSONArray();
        for (Record rec : db.fetchAll("select chapter_id, seqno, chapter_designation, chapter_name from chapter where book_id = ? order by seqno", bookId)) {
            JSONObject c = new JSONObject();
            c.put("chapterId", rec.getLong("chapter_id"));
            c.put("seqno", rec.getShort("seqno"));
            c.put("designation", rec.getString("chapter_designation"));
            c.put("label", label(rec.getString("chapter_designation"), rec.getString("chapter_name")));
            out.put(c);
        }
        return out;
    }

    /**
     * Fetch a chapter, which must belong to the given book.
     *
     * @param bookId the book it must belong to, or <code>null</code> for any book
     * @throws UserException "Valid chapter must be selected." (the GWT wording) when it doesn't exist or is in another book
     */
    public static Record get(Connection db, long chapterId, Long bookId) throws Exception {
        Record rec = db.fetchOne("select chapter_id, book_id, seqno, chapter_designation, chapter_name from chapter where chapter_id = ?", chapterId);
        if (rec == null || bookId != null && rec.getLong("book_id") != bookId.longValue())
            throw new UserException("Valid chapter must be selected.");
        return rec;
    }
}
