package com.booklion;

import org.kissweb.DateUtils;
import org.kissweb.UserException;
import org.kissweb.database.Connection;
import org.kissweb.database.Record;

/**
 * Checks for the <code>login_user</code> fields, shared by the account screens and the
 * administrators' Users screen.
 */
public final class UserFields {

    /** Longest email address <code>login_user</code> holds. */
    public static final int EMAIL_LENGTH = 80;

    private UserFields() {
    }

    /**
     * An email address: required, at most 80 characters, and containing an <code>@</code>.
     *
     * @param email the address as entered
     * @return the trimmed address
     */
    public static String email(String email) {
        email = email == null ? null : email.trim();
        if (email == null || email.isEmpty() || !email.contains("@") || email.length() > EMAIL_LENGTH)
            throw new UserException("Invalid email address.");
        return email;
    }

    /**
     * A birth date (YYYYMMDD): 0 (none), or from 1910 up to yesterday.
     *
     * @param dt the date as entered (may be null)
     * @return the date, or 0
     */
    public static int birthDate(Integer dt) {
        int d = dt == null ? 0 : dt;
        if (d != 0 && (d < 19100101 || d >= DateUtils.today()))
            throw new UserException("Invalid birth date.");
        return d;
    }

    /**
     * Sex: M, F or U.
     *
     * @param sex the value sent
     * @return the value
     */
    public static String sex(String sex) {
        if (!"M".equals(sex) && !"F".equals(sex) && !"U".equals(sex))
            throw new UserException("Please select one of the options under sex.");
        return sex;
    }

    /**
     * Stop unless no other login uses the email address, either as its email or as a pending
     * new email.  Case does not matter.
     *
     * @param db            the database
     * @param email         the address
     * @param exceptUserId  the login being changed (0 for a new login)
     */
    public static void requireUnused(Connection db, String email, long exceptUserId) throws Exception {
        Record rec = db.fetchOne("select user_id from login_user where (lower(email_address) = ? or lower(new_email) = ?) and user_id <> ?",
                email.toLowerCase(), email.toLowerCase(), exceptUserId);
        if (rec != null)
            throw new UserException("Email address " + email + " is already used by another login.");
    }
}
