package services

import com.booklion.Access
import com.booklion.Input
import org.kissweb.UserException
import org.kissweb.database.Connection
import org.kissweb.database.Record
import org.kissweb.json.JSONArray
import org.kissweb.json.JSONObject
import org.kissweb.restServer.ProcessServlet

/**
 * The genre tree.  <code>genre.sub_genre_id</code> is the parent genre (null at the top level).
 * Maintenance (add, rename, remove) is for administrators.
 */
class Genres {

    /**
     * The whole tree, flattened depth first with the children of each genre in name order.
     * <br>
     * out: genres [{genreId, parentId (0 at the top), name, depth (0 at the top)}]
     */
    void tree(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        List<Record> recs = db.fetchAll("select genre_id, sub_genre_id, genre_name from genre order by lower(genre_name), genre_id")
        Map<Integer, List<Record>> children = [:]
        for (Record rec : recs) {
            Integer parent = rec.getInt("sub_genre_id") ?: 0
            children.computeIfAbsent(parent, { k -> [] }).add(rec)
        }
        JSONArray genres = new JSONArray()
        addLevel(children, 0, 0, genres, new HashSet<Integer>())
        outjson.put("genres", genres)
    }


    /**
     * Add a genre (administrators only).
     * <br>
     * in: name, parentId (0 or absent for the top level)
     * <br>
     * out: genreId
     */
    void add(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        Access.requireAdmin(servlet)
        String name = Input.required(injson, "name", "Genre", 80)
        requireUnused(db, name, 0)
        Long parentId = Input.optionalId(injson, "parentId")
        if (parentId != null && db.fetchOne("select genre_id from genre where genre_id = ?", parentId.intValue()) == null)
            throw new UserException("The genre to add under no longer exists.")
        Record rec = db.newRecord("genre")
        rec.set("genre_name", name)
        rec.set("sub_genre_id", parentId == null ? null : parentId.intValue())
        outjson.put("genreId", ((Number) rec.addRecordAutoInc()).intValue())
    }

    /**
     * Rename a genre (administrators only).
     * <br>
     * in: genreId, name
     */
    void rename(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        Access.requireAdmin(servlet)
        Record rec = fetch(db, injson)
        String name = Input.required(injson, "name", "Genre", 80)
        requireUnused(db, name, rec.getInt("genre_id"))
        rec.set("genre_name", name)
        rec.update()
    }

    /**
     * Remove a genre (administrators only).  A genre with sub-genres, or that books use, is refused.
     * <br>
     * in: genreId
     */
    void remove(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        Access.requireAdmin(servlet)
        Record rec = fetch(db, injson)
        int id = rec.getInt("genre_id")
        if (db.exists("select genre_id from genre where sub_genre_id = ?", id))
            throw new UserException("Entry cannot be deleted because there are sub-entries.")
        long books = db.fetchCount("select book_id from book where genre_id = ?", id)
        if (books > 0)
            throw new UserException(rec.getString("genre_name") + " is the genre of " + books + (books == 1 ? " book" : " books") + " and cannot be deleted.")
        rec.delete()
    }

    private static Record fetch(Connection db, JSONObject injson) {
        long id = Input.id(injson, "genreId", "Genre")
        Record rec = db.fetchOne("select * from genre where genre_id = ?", (int) id)
        if (rec == null)
            throw new UserException("That genre no longer exists.")
        return rec
    }

    private static void requireUnused(Connection db, String name, int exceptId) {
        if (db.exists("select genre_id from genre where lower(genre_name) = ? and genre_id <> ?", name.toLowerCase(), exceptId))
            throw new UserException("Genre " + name + " already exists.")
    }

    private static void addLevel(Map<Integer, List<Record>> children, int parent, int depth, JSONArray out, Set<Integer> seen) {
        for (Record rec : children.get(parent) ?: []) {
            int id = rec.getInt("genre_id")
            if (!seen.add(id))
                continue   //  guards against a loop in the parent links
            JSONObject g = new JSONObject()
            g.put("genreId", id)
            g.put("parentId", parent)
            g.put("name", rec.getString("genre_name"))
            g.put("depth", depth)
            out.put(g)
            addLevel(children, id, depth + 1, out, seen)
        }
    }
}
