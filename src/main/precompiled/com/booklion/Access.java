package com.booklion;

import org.kissweb.UserException;
import org.kissweb.restServer.ProcessServlet;
import org.kissweb.restServer.UserData;

/**
 * Who is calling, and what they may do.  <code>Login.groovy</code> stores these values in the
 * session's <code>UserData</code>:
 * <ul>
 *     <li><code>userId</code> - <code>login_user.user_id</code> (-1 for a guest)</li>
 *     <li><code>guest</code> - true for the read-only guest login</li>
 *     <li><code>admin</code> - true when <code>login_user.administrator = 'Y'</code></li>
 * </ul>
 */
public final class Access {

    /** <code>login_user.user_id</code> of the guest login. */
    public static final long GUEST_USER_ID = -1L;

    /**
     * <code>record_user_id</code> stamped on a login a visitor creates for themselves (there
     * is no logged-in user yet).  The GWT system used user 1, the original administrator.
     */
    public static final long SYSTEM_USER_ID = 1L;

    /** Login name the front end sends for a guest login. */
    public static final String GUEST_LOGIN = "_guest_";

    private Access() {
    }

    /**
     * The calling user's <code>login_user.user_id</code>.
     *
     * @param servlet the current request
     * @return the user id
     */
    public static long userId(ProcessServlet servlet) {
        Object id = servlet.getUserData("userId");
        if (id == null)
            throw new UserException("You are not logged in.");
        return ((Number) id).longValue();
    }

    /**
     * True if the caller is logged in as a guest.
     *
     * @param servlet the current request
     * @return true for a guest
     */
    public static boolean isGuest(ProcessServlet servlet) {
        return Boolean.TRUE.equals(servlet.getUserData("guest"));
    }

    /**
     * True if the caller is an administrator.
     *
     * @param servlet the current request
     * @return true for an administrator
     */
    public static boolean isAdmin(ProcessServlet servlet) {
        return Boolean.TRUE.equals(servlet.getUserData("admin"));
    }

    /**
     * Stop the call unless the caller has a regular (non-guest) login.  Use it at the top of
     * every method that changes data or that guests may not use.
     *
     * @param servlet the current request
     * @return the caller's user id
     */
    public static long requireEditor(ProcessServlet servlet) {
        if (isGuest(servlet))
            throw new UserException("You are logged in as a guest.  Although guest users can view any data, you must create a normal login in order to edit any data.");
        return userId(servlet);
    }

    /**
     * Stop the call unless the caller is an administrator.
     *
     * @param servlet the current request
     * @return the caller's user id
     */
    public static long requireAdmin(ProcessServlet servlet) {
        long id = requireEditor(servlet);
        if (!isAdmin(servlet))
            throw new UserException("Only an administrator can do this.");
        return id;
    }

    /**
     * Record the session data for a user who has just logged in.
     *
     * @param ud     the new session
     * @param userId the user's id
     * @param admin  true for an administrator
     * @param guest  true for the guest login
     */
    public static void setSession(UserData ud, long userId, boolean admin, boolean guest) {
        ud.putUserData("userId", userId);
        ud.putUserData("admin", admin);
        ud.putUserData("guest", guest);
    }
}
