package services

import com.booklion.Access
import com.booklion.History
import com.booklion.Input
import com.booklion.LegacyPassword
import com.booklion.UserFields
import org.kissweb.UserException
import org.kissweb.database.Connection
import org.kissweb.database.Record
import org.kissweb.json.JSONArray
import org.kissweb.json.JSONObject
import org.kissweb.restServer.ProcessServlet

import java.sql.SQLException

/**
 * The administrators' list of logins (the GWT "Users" screen).  Every method requires an
 * administrator.  The guest login is never listed or changed.
 */
class Users {

    private static final int PAGE_SIZE = 50

    //  sort key -> order by (%1$s is asc or desc)
    private static final Map<String, String> SORTS = [
            email : "lower(email_address) %1\$s, user_id",
            name  : "lower(user_lname) %1\$s, lower(user_fname) %1\$s, user_id",
            userId: "user_id %1\$s"
    ]

    private static final String STATUSES = "ADB"

    /**
     * One page of logins.
     * <br>
     * in: page (from 0), sort (email, name or userId), asc, and optional prefixes email, lname, fname
     * <br>
     * out: users [{userId, email, fname, lname, birthDate, sex, admin (true/false), newEmail, status}],
     * page, pageSize, total
     */
    void list(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        Access.requireAdmin(servlet)
        String where = "where user_id <> ? "
        List<Object> args = [Access.GUEST_USER_ID]
        Map<String, String> prefixes = [email: "email_address", lname: "user_lname", fname: "user_fname"]
        for (String key : prefixes.keySet()) {
            String s = injson.getString(key)?.trim()
            if (s) {
                where += "and lower(" + prefixes.get(key) + ") like ? escape '\\' "
                args.add(Input.likeLiteral(s.toLowerCase()) + "%")
            }
        }

        String sort = SORTS.containsKey(injson.getString("sort")) ? injson.getString("sort") : "email"
        String dir = injson.getBoolean("asc", true) ? "asc" : "desc"

        long total = db.fetchCount("select user_id from login_user " + where, args.toArray())
        int lastPage = total == 0 ? 0 : (int) ((total - 1) / PAGE_SIZE)
        int page = Math.max(0, Math.min(injson.getInt("page", 0), lastPage))

        JSONArray users = new JSONArray()
        String sql = "select user_id, email_address, user_fname, user_lname, birth_date, sex, administrator, new_email, user_status " +
                "from login_user " + where + "order by " + String.format(SORTS.get(sort), dir)
        for (Record rec : db.fetchAll(page, PAGE_SIZE, sql, args.toArray())) {
            JSONObject u = new JSONObject()
            u.put("userId", rec.getLong("user_id"))
            u.put("email", rec.getString("email_address")?.trim())
            u.put("fname", rec.getString("user_fname")?.trim())
            u.put("lname", rec.getString("user_lname")?.trim())
            u.put("birthDate", rec.getInt("birth_date"))
            u.put("sex", rec.getString("sex")?.trim())
            u.put("admin", rec.getString("administrator")?.trim() == "Y")
            u.put("newEmail", rec.getString("new_email")?.trim() ?: "")
            u.put("status", rec.getString("user_status")?.trim())
            users.put(u)
        }
        outjson.put("users", users)
        outjson.put("page", page)
        outjson.put("pageSize", PAGE_SIZE)
        outjson.put("total", total)
    }

    /**
     * Add a login.  It starts active.
     * <br>
     * in: email, password, fname, lname, birthDate, sex, admin
     * <br>
     * out: userId
     */
    void add(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long adminId = Access.requireAdmin(servlet)
        String email = UserFields.email(injson.getString("email"))
        UserFields.requireUnused(db, email, 0)
        String pw = injson.getString("password") ?: ""
        if (!pw)
            throw new UserException("Password is required.")
        checkPassword(pw)

        Record rec = db.newRecord("login_user")
        setFields(rec, injson, email)
        rec.set("user_password", LegacyPassword.hash(pw))
        rec.setDateTime("when_added", new Date())
        rec.set("user_status", "A")
        History.stampNew(rec, adminId)
        outjson.put("userId", ((Number) rec.addRecordAutoInc()).longValue())
    }

    /**
     * Change a login.  A blank password or new password leaves it as it is.  Clearing the new
     * email cancels a pending email change.
     * <br>
     * in: userId, email, password, fname, lname, birthDate, sex, admin, newEmail, newPassword, status (A, D or B)
     */
    void update(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long adminId = Access.requireAdmin(servlet)
        Record rec = fetch(db, injson)
        long userId = rec.getLong("user_id")
        String email = UserFields.email(injson.getString("email"))
        UserFields.requireUnused(db, email, userId)
        String status = Input.code(injson, "status", "Status", STATUSES, null)
        if (status == null)
            throw new UserException("Status is not valid.")
        boolean admin = injson.getBoolean("admin", false)
        if (userId == adminId && (!admin || status != "A"))
            throw new UserException("You can't take away your own administrator rights or make your own login inactive.")

        String pw = injson.getString("password") ?: ""
        if (pw)
            checkPassword(pw)
        String newEmail = injson.getString("newEmail")?.trim() ?: ""
        String newPw = injson.getString("newPassword") ?: ""
        if (newEmail) {
            newEmail = UserFields.email(newEmail)
            if (newEmail.equalsIgnoreCase(email))
                throw new UserException("New email is the same as the email.")
            UserFields.requireUnused(db, newEmail, userId)
            if (newPw)
                checkPassword(newPw)
            else if (!rec.getString("new_password")?.trim())
                throw new UserException("A new email needs a new password.")
        } else if (newPw)
            throw new UserException("A new password goes with a new email.  To change the password, use the Password field.")

        History.modify(rec, adminId)
        setFields(rec, injson, email)
        if (pw)
            rec.set("user_password", LegacyPassword.hash(pw))
        rec.set("new_email", newEmail ?: null)
        if (!newEmail)
            rec.set("new_password", null)
        else if (newPw)
            rec.set("new_password", LegacyPassword.hash(newPw))
        rec.set("user_status", status)
        rec.update()

        //  Keep this session valid when administrators change their own password (see Login.checkLogin).
        if (userId == adminId && pw)
            servlet.getUserData().putUserData("password", pw)
    }

    /**
     * Delete a login, with its login history.  A login that other records refer to (data the
     * user entered, or changes to their own account) is refused; set its status to Deleted instead.
     * <br>
     * in: userId
     */
    void delete(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long adminId = Access.requireAdmin(servlet)
        Record rec = fetch(db, injson)
        long userId = rec.getLong("user_id")
        if (userId == adminId)
            throw new UserException("You can't delete your own login.")
        String email = rec.getString("email_address")?.trim()
        try {
            db.execute("delete from login_history where user_id = ?", userId)
            History.delete(rec, adminId)
        } catch (Exception e) {
            if (isForeignKeyError(e))
                throw new UserException(email + " can't be deleted because other records refer to it (data the user entered, or changes to their own account).  Set its status to Deleted instead.")
            throw e
        }
    }

    private static Record fetch(Connection db, JSONObject injson) {
        long userId = Input.id(injson, "userId", "User")
        Record rec = userId == Access.GUEST_USER_ID ? null : db.fetchOne("select * from login_user where user_id = ?", userId)
        if (rec == null)
            throw new UserException("That login no longer exists.")
        return rec
    }

    private static void setFields(Record rec, JSONObject injson, String email) {
        rec.set("email_address", email)
        rec.set("user_fname", Input.required(injson, "fname", "First Name", 20))
        rec.set("user_lname", Input.required(injson, "lname", "Last Name", 20))
        rec.set("birth_date", UserFields.birthDate(injson.getInt("birthDate")))
        rec.set("sex", UserFields.sex(injson.getString("sex")))
        rec.set("administrator", injson.getBoolean("admin", false) ? "Y" : "N")
    }

    private static void checkPassword(String pw) {
        if (!LegacyPassword.isGoodPassword(pw))
            throw new UserException("Passwords must be at least 7 characters long and contain at least one letter and at least one non-letter.")
    }

    /** True if a foreign key stopped a delete (PostgreSQL SQLSTATE 23503). */
    private static boolean isForeignKeyError(Throwable e) {
        for (Throwable t = e; t != null; t = t.getCause())
            if (t instanceof SQLException && "23503" == ((SQLException) t).getSQLState())
                return true
        return false
    }
}
