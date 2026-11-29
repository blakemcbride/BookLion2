package com.booklion;

import org.kissweb.UserException;
import org.kissweb.json.JSONObject;

/**
 * Reading and checking web-service arguments.  Every failure is a <code>UserException</code>,
 * which the front end shows to the user as is.
 */
public final class Input {

    private Input() {
    }

    /**
     * A required string, trimmed.
     *
     * @param in        the service's input
     * @param key       the argument name
     * @param label     the field name the user sees
     * @param maxLength the column width
     * @return the trimmed, non-empty value
     */
    public static String required(JSONObject in, String key, String label, int maxLength) {
        String s = optional(in, key, label, maxLength);
        if (s == null)
            throw new UserException(label + " is required.");
        return s;
    }

    /**
     * An optional string, trimmed.
     *
     * @return the trimmed value, or <code>null</code> when it is missing or blank
     */
    public static String optional(JSONObject in, String key, String label, int maxLength) {
        String s = in.getString(key);
        if (s == null)
            return null;
        s = s.trim();
        if (s.isEmpty())
            return null;
        if (s.length() > maxLength)
            throw new UserException(label + " may be at most " + maxLength + " characters.");
        return s;
    }

    /**
     * A required record id.
     *
     * @return the id, which is greater than zero
     */
    public static long id(JSONObject in, String key, String label) {
        Long id = optionalId(in, key);
        if (id == null)
            throw new UserException(label + " is required.");
        return id;
    }

    /**
     * An optional record id.
     *
     * @return the id, or <code>null</code> when it is missing or not greater than zero
     */
    /**
     * A one-letter code, such as a gender.
     *
     * @param allowed the allowed letters, e.g. "MFNU"
     * @param dflt    returned when the argument is missing or blank
     * @throws UserException "X is not valid." when it is not one of the allowed letters
     */
    public static String code(JSONObject in, String key, String label, String allowed, String dflt) {
        String s = in.getString(key);
        if (s == null || s.trim().isEmpty())
            return dflt;
        s = s.trim().toUpperCase();
        if (s.length() != 1 || allowed.indexOf(s.charAt(0)) < 0)
            throw new UserException(label + " is not valid.");
        return s;
    }

    public static Long optionalId(JSONObject in, String key) {
        Long id = in.getLong(key);
        if (id == null || id <= 0)
            return null;
        return id;
    }

    /**
     * An optional whole number within a range.
     *
     * @param dflt the value used when the argument is missing
     */
    public static int intRange(JSONObject in, String key, String label, int min, int max, int dflt) {
        Integer n = in.getInt(key);
        if (n == null)
            return dflt;
        if (n < min || n > max)
            throw new UserException(label + " must be from " + min + " to " + max + ".");
        return n;
    }

    /**
     * Escape the LIKE wildcards in user text so it matches literally.  Use with
     * <code>like ? escape '\'</code>.
     */
    public static String likeLiteral(String s) {
        return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
