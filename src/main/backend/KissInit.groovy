import org.kissweb.database.Connection
import org.kissweb.restServer.MainServlet

class KissInit {

    /**
     * Configure the system.
     */
    static void init() {

        MainServlet.readIniFile "application.ini", "main"

        //  Called from the login screen, before anyone is logged in
        MainServlet.allowWithoutAuthentication("services.Account", "newUser")
        MainServlet.allowWithoutAuthentication("services.Account", "forgotPassword")
    }

    /**
     * Code to run once the database is open but before the app is running.
     */
    static void init2(Connection db) {
        // If you use db, make sure you commit.
    }
}
