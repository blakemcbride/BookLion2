package services

import com.booklion.Access
import com.booklion.Email
import com.booklion.History
import com.booklion.LegacyPassword
import com.booklion.UserFields
import org.kissweb.DateTime
import org.kissweb.UserException
import org.kissweb.database.Connection
import org.kissweb.database.Record
import org.kissweb.json.JSONObject
import org.kissweb.restServer.MainServlet
import org.kissweb.restServer.ProcessServlet

/**
 * Login and account maintenance for the current user.
 * <br><br>
 * <code>newUser</code> and <code>forgotPassword</code> run without a login (see KissInit).
 * The other methods need a regular (non-guest) login.
 */
class Account {

    /**
     * Create a login.  A machine-generated password is emailed to the new address.
     * <br>
     * in: fname, lname, email, birthDate (YYYYMMDD, 0 = none), sex (M, F or U)
     */
    void newUser(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        String fname = required(injson, "fname", "First Name", 20)
        String lname = required(injson, "lname", "Last Name", 20)
        String email = UserFields.email(injson.getString("email"))
        int birthDate = UserFields.birthDate(injson.getInt("birthDate"))
        String sex = UserFields.sex(injson.getString("sex"))

        Record rec = db.fetchOne("select user_status from login_user where lower(email_address) = ?", email.toLowerCase())
        if (rec != null)
            throw new UserException(rec.getString("user_status")?.trim() == "A" ?
                    "Email address " + email + " is already registered." : "Unauthorized access.")
        rec = db.fetchOne("select user_status from login_user where lower(new_email) = ?", email.toLowerCase())
        if (rec != null)
            throw new UserException(rec.getString("user_status")?.trim() == "A" ?
                    "Email address " + email + " is already registered (someone is in the process of changing to this email address)." : "Unauthorized access.")

        String pw = LegacyPassword.makePassword()
        rec = db.newRecord("login_user")
        rec.set("user_fname", fname)
        rec.set("user_lname", lname)
        rec.set("email_address", email)
        rec.set("birth_date", birthDate)
        rec.set("sex", sex)
        rec.setDateTime("when_added", new Date())
        rec.set("administrator", "N")
        rec.set("user_status", "A")
        rec.set("user_password", LegacyPassword.hash(pw))
        History.stampNew(rec, Access.SYSTEM_USER_ID)
        rec.addRecord()

        sendLoginEmail(fname + " " + lname, email, pw)
    }

    /**
     * Give a user a new machine-generated password and email it to them.
     * <br>
     * in: email (the current or the pending new email address)
     */
    void forgotPassword(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        String email = UserFields.email(injson.getString("email"))
        Record rec = db.fetchOne("select * from login_user where lower(email_address) = ?", email.toLowerCase())
        if (rec == null)
            rec = db.fetchOne("select * from login_user where lower(new_email) = ?", email.toLowerCase())
        if (rec == null)
            throw new UserException("Email address " + email + " is not registered.")
        if (rec.getString("user_status")?.trim() != "A")
            throw new UserException("Unauthorized access.")

        String pw = LegacyPassword.makePassword()
        History.modify(rec, rec.getLong("user_id"))
        rec.set("user_password", LegacyPassword.hash(pw))
        rec.update()

        sendLoginEmail(fullName(rec), rec.getString("email_address").trim(), pw)
    }

    /**
     * The current user's account information.
     * <br>
     * out: fname, lname, email, birthDate, sex
     */
    void getUserInfo(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        Record rec = currentUser(db, servlet)
        outjson.put("fname", rec.getString("user_fname")?.trim())
        outjson.put("lname", rec.getString("user_lname")?.trim())
        outjson.put("email", rec.getString("email_address")?.trim())
        outjson.put("birthDate", rec.getInt("birth_date"))
        outjson.put("sex", rec.getString("sex")?.trim())
    }

    /**
     * Save the current user's account information, and optionally a new password.
     * <br>
     * in: fname, lname, birthDate, sex, oldPassword, newPassword (leave both passwords
     * empty to keep the current password)
     */
    void saveUserInfo(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        Record rec = currentUser(db, servlet)
        String fname = required(injson, "fname", "First Name", 20)
        String lname = required(injson, "lname", "Last Name", 20)
        int birthDate = UserFields.birthDate(injson.getInt("birthDate"))
        String sex = UserFields.sex(injson.getString("sex"))
        String oldPw = injson.getString("oldPassword") ?: ""
        String newPw = injson.getString("newPassword") ?: ""
        boolean changePw = oldPw || newPw
        if (changePw) {
            if (!oldPw || !newPw)
                throw new UserException("Password fields are not complete.")
            if (!LegacyPassword.check(oldPw, rec.getString("user_password")))
                throw new UserException("Old password is invalid.")
            if (!LegacyPassword.isGoodPassword(newPw))
                throw new UserException("Passwords must be at least 7 characters long and contain at least one letter and at least one non-letter.")
        }

        History.modify(rec, userId)
        rec.set("user_fname", fname)
        rec.set("user_lname", lname)
        rec.set("birth_date", birthDate)
        rec.set("sex", sex)
        if (changePw)
            rec.set("user_password", LegacyPassword.hash(newPw))
        rec.update()

        //  Keep this session valid after the password change (see Login.checkLogin).
        if (changePw)
            servlet.getUserData().putUserData("password", newPw)
    }

    /**
     * The current user's email address (their login id).
     * <br>
     * out: email
     */
    void getEmail(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        outjson.put("email", currentUser(db, servlet).getString("email_address")?.trim())
    }

    /**
     * Start an email (login id) change.  A machine-generated password is emailed to the new
     * address; the change takes effect when the user logs in with it (see Login).  Until then
     * the old email and password keep working.
     * <br>
     * in: oldPassword, newEmail
     */
    void saveNewEmail(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        Record rec = currentUser(db, servlet)
        if (!LegacyPassword.check(injson.getString("oldPassword") ?: "", rec.getString("user_password")))
            throw new UserException("The Old Password you entered is incorrect.")
        String email = UserFields.email(injson.getString("newEmail"))
        if (email.equalsIgnoreCase(rec.getString("email_address")?.trim()))
            throw new UserException("Old email address and new email address must be different.")
        if (db.exists("select user_id from login_user where lower(email_address) = ?", email.toLowerCase()))
            throw new UserException("Email address " + email + " is already registered.")
        if (db.exists("select user_id from login_user where lower(new_email) = ? and user_id <> ?", email.toLowerCase(), userId))
            throw new UserException("Email address " + email + " is already registered (someone is in the process of changing to this email address).")

        String pw = LegacyPassword.makePassword()
        History.modify(rec, userId)
        rec.set("new_email", email)
        rec.set("new_password", LegacyPassword.hash(pw))
        rec.update()

        sendLoginEmail(fullName(rec), email, pw)
    }

    //  ---------------------------------------------------------------------------------

    private static Record currentUser(Connection db, ProcessServlet servlet) {
        long userId = Access.requireEditor(servlet)
        Record rec = db.fetchOne("select * from login_user where user_id = ?", userId)
        if (rec == null)
            throw new UserException("Your login no longer exists.")
        return rec
    }

    private static String fullName(Record rec) {
        return (rec.getString("user_fname")?.trim() ?: "") + " " + (rec.getString("user_lname")?.trim() ?: "")
    }

    private static String required(JSONObject injson, String key, String label, int maxLength) {
        String s = injson.getString(key)?.trim()
        if (!s)
            throw new UserException(label + " is required.")
        if (s.length() > maxLength)
            throw new UserException(label + " may be at most " + maxLength + " characters.")
        return s
    }

    /**
     * The email the GWT system sent with a new login, a reset password, or an email change.
     */
    private static void sendLoginEmail(String name, String email, String password) {
        String site = MainServlet.getEnvironment("SiteUrl")?.toString() ?: "http://booklion.com"
        String host = site.replaceFirst('^https?://', '')
        String body = "<style type='text/css'> .login { font-size: 1em; color: blue; } </style>" +
                "<h2>Welcome to BookLion</h2>" +
                "<p>Thank you for your interest in BookLion.  Your sign-on information is contained in this email.</p>" +
                "<p>By signing on to BookLion, you are agreeing to our terms of use." +
                "  Please click <a href='" + site + "/TermsOfUse.html'>here</a> to see those terms.</p><br/>" +
                "<p>URL:  &nbsp; <a href='" + site + "'>" + host + "</a> </p>" +
                "<p>Login ID: &nbsp;  <span class='login'>" + esc(email) + "</span></p>" +
                "<p>Password: &nbsp;  <span class='login'>" + esc(password) + "</span></p><br/>" +
                "<p>BookLion is an Internet Web Application for keeping and sharing detailed information about books.  The details provided by BookLion are far more structured and detailed than those provided by other book summaries, or overviews.  BookLion mainly solves the following challenges:</p>" +
                "<ol><li>Did you ever read the first six chapters of a book,  put it down for a week or more because of some distraction or other obligation?  When you are finally able to get back to the book, you find you do not remember all of the characters or the plot details anymore.  You may skim backwards, figure you will pick it up as you go, or worse yet, you drop the book altogether.  None of these options give you back what you lost when you temporarily dropped the book.  Starting over is rarely an option. </li><br/>" +
                "<li>When reading a book, it will often have too many characters or locations of which to keep track.  In chapter twelve the author may bring up \"Sam\" who was last mentioned in chapter three.  Or, perhaps there are 22 characters related in three family groups.  It would also be hard to keep track of six locations and eight characters who travel in two groups to various locations.</li></ol>" +
                "<p>These sorts of situations are common and very difficult to track.  We find ourselves glossing over the more minor characters and locations attempting to get the gist of the story. </p>" +
                "<p>BookLion solves these problems and more! </p>" +
                "<p>Imagine being able to keep all of the characters, locations, and species (fantasy and science fiction) straight.  You would get more out of books and enjoy them more.  Imagine having the plot detailed for each chapter.  BookLion provides this level of detail.</p>" +
                "<p>Another big benefit of BookLion is the ability to restrict what BookLion tells you.   You can avoid spoilers.  This works as follows: </p>" +
                "<p>Imagine you put your book down for two weeks after reading nine chapters.  You know where you stopped because there is a bookmark in the book, but you do not remember all of the details.  You go to BookLion, and see that other people have entered information about that book.  You are able to tell BookLion that you only read up to chapter nine.  BookLion will only give you information up to chapter nine.  All of the characters, locations, and chapter plots that occur after that point will be hidden from you.  You get the full details without spoilers!</p>" +
                "<p>BookLion keeps detailed information about a book including plot threads by chapter, characters, locations, and species (good for fantasy and science fiction books).  When you add new data about a book, BookLion asks you in what chapter that information was introduced. </p>" +
                "<p>BookLion provides far greater detail than widely-available book summaries.  This would be an extremely valuable tool for students.</p>"
        Email.send(name, email, "BookLion Login Information " + DateTime.currentDateTimeFormatted(), body)
    }

    private static String esc(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    }
}
