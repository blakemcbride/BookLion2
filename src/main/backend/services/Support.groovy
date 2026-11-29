package services

import com.booklion.Access
import com.booklion.Email
import com.booklion.Input
import org.kissweb.UserException
import org.kissweb.database.Connection
import org.kissweb.database.Record
import org.kissweb.json.JSONObject
import org.kissweb.restServer.MainServlet
import org.kissweb.restServer.ProcessServlet

/**
 * The Support request, emailed to <code>SupportEmail</code> (application.ini).  Replies go to
 * the user's registered email address.
 */
class Support {

    /**
     * in: subject, message
     */
    void send(JSONObject injson, JSONObject outjson, Connection db, ProcessServlet servlet) {
        if (Access.isGuest(servlet))
            throw new UserException("Support is only available to registered users.  Please create a login and then submit your support request.")
        long userId = Access.userId(servlet)
        String subject = Input.required(injson, "subject", "Subject", 80)
        String message = Input.required(injson, "message", "Details", 10000)
        Record user = db.fetchOne("select email_address, user_fname, user_lname from login_user where user_id = ?", userId)
        String email = user.getString("email_address").trim()
        String name = (user.getString("user_fname")?.trim() ?: "") + " " + (user.getString("user_lname")?.trim() ?: "")

        String html = "<p>Support request from " + esc(name.trim()) + " &lt;" + esc(email) + "&gt;</p>" +
                "<p>" + esc(message).replace("\r\n", "\n").replace("\n", "<br>") + "</p>"
        String support = MainServlet.getEnvironment("SupportEmail")?.toString()
        Email.send(MainServlet.getEnvironment("EmailFromName")?.toString(), MainServlet.getEnvironment("EmailFromAddress")?.toString(),
                null, support, email, "BookLion support: " + subject, html)
    }

    private static String esc(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    }
}
