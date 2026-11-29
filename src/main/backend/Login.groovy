import com.booklion.Access
import com.booklion.History
import com.booklion.LegacyPassword
import org.kissweb.database.Connection
import org.kissweb.database.Record
import org.kissweb.json.JSONObject
import org.kissweb.restServer.ProcessServlet
import org.kissweb.restServer.UserCache
import org.kissweb.restServer.UserData

/**
 * BookLion login.  The login id is the user's email address (case does not matter).
 * <br><br>
 * Rules carried over from the GWT system:
 * <ul>
 *     <li>The user must have <code>user_status = 'A'</code>.</li>
 *     <li>Passwords use <code>LegacyPassword</code>.  A stored value that is not a hash is a
 *         plain-text password; it is hashed at its first successful login.</li>
 *     <li>A pending email change (<code>new_email</code> / <code>new_password</code>) takes
 *         effect the first time the user logs in with the new email and its password.</li>
 *     <li>The login id <code>_guest_</code> is the read-only guest login (any password).</li>
 *     <li>Every login, including a guest login, writes a <code>login_history</code> row.</li>
 * </ul>
 * Extra data returned to the front end: <code>admin</code>, <code>guest</code> and <code>name</code>.
 */
class Login {

    public static UserData login(Connection db, String user, String password, JSONObject outjson, ProcessServlet servlet) {
        if (user == null || password == null)
            return null
        user = user.trim()

        if (Access.GUEST_LOGIN == user) {
            UserData ud = UserCache.newUser(user, password, Access.GUEST_USER_ID)
            Access.setSession(ud, Access.GUEST_USER_ID, false, true)
            recordLogin(db, Access.GUEST_USER_ID, servlet)
            outjson.put("admin", false)
            outjson.put("guest", true)
            outjson.put("name", "Guest")
            return ud
        }

        String email = user.toLowerCase()
        boolean pendingChange = false
        String pwColumn = "user_password"
        Record rec = db.fetchOne("select * from login_user where lower(email_address) = ?", email)
        if (rec == null) {
            rec = db.fetchOne("select * from login_user where lower(new_email) = ?", email)
            if (rec == null)
                return null
            pendingChange = true
            pwColumn = "new_password"
        }
        if (rec.getString("user_status")?.trim() != "A")
            return null
        String stored = rec.getString(pwColumn)?.trim()
        if (!stored)
            return null

        if (LegacyPassword.isHashed(stored)) {
            if (!LegacyPassword.check(password, stored))
                return null
        } else {
            if (stored != password)
                return null
            rec.set(pwColumn, LegacyPassword.hash(password))
            rec.update()
        }

        long userId = rec.getLong("user_id")
        if (pendingChange) {
            History.modify(rec, userId)
            rec.set("email_address", rec.getString("new_email").trim())
            rec.set("user_password", rec.getString("new_password").trim())
            rec.set("new_email", null)
            rec.set("new_password", null)
            rec.update()
        }

        boolean admin = rec.getString("administrator")?.trim() == "Y"
        UserData ud = UserCache.newUser(email, password, userId)
        Access.setSession(ud, userId, admin, false)
        recordLogin(db, userId, servlet)
        outjson.put("admin", admin)
        outjson.put("guest", false)
        outjson.put("name", (rec.getString("user_fname")?.trim() ?: "") + " " + (rec.getString("user_lname")?.trim() ?: ""))
        return ud
    }

    /**
     * Re-validate a session.  Kiss calls this about every two minutes, so a user whose login
     * is disabled, or whose password is changed elsewhere, is logged out.
     */
    public static Boolean checkLogin(Connection db, UserData ud, ProcessServlet servlet) {
        if (Boolean.TRUE == ud.getUserData("guest"))
            return true
        Record rec = db.fetchOne("select user_password, user_status, administrator from login_user where user_id = ?", ud.getUserData("userId"))
        if (rec == null || rec.getString("user_status")?.trim() != "A")
            return false
        //  An administrator may have given or taken away this user's administrator rights.
        ud.putUserData("admin", rec.getString("administrator")?.trim() == "Y")
        //  Account.saveUserInfo stores a password changed during this session under "password".
        String pw = (String) ud.getUserData("password") ?: ud.getPassword()
        return LegacyPassword.check(pw, rec.getString("user_password"))
    }

    private static void recordLogin(Connection db, long userId, ProcessServlet servlet) {
        String ip = servlet.getRequest()?.getRemoteAddr() ?: ""
        if (ip.length() > 39)
            ip = ip.substring(0, 39)
        Record h = db.newRecord("login_history")
        h.set("user_id", userId)
        h.setDateTime("login_date", new Date())
        h.set("ip_address", ip)
        h.addRecord()
    }
}
