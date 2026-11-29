package com.booklion;

import org.kissweb.restServer.MainServlet;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;

/**
 * BookLion's password hash, ported unchanged from the GWT system's <code>utils.Crypto</code>
 * so every existing password keeps working.
 * <br><br>
 * A stored hash is 80 characters: a 16-hex-digit random salt followed by the 64-hex-digit
 * SHA-256 of <code>salt + password + pepper</code>.  The pepper is the
 * <code>PasswordPepper</code> value in <code>application.ini</code>.
 * <br><br>
 * <code>login_user.user_password</code> is <code>char(80)</code>, too short for Kiss's
 * <code>PasswordHash</code>, which is why this scheme stays.
 */
public final class LegacyPassword {

    /** Length of a stored hash. */
    public static final int HASH_LENGTH = 80;

    private static final int SALT_BYTES = 8;  // 16 hex digits
    private static final SecureRandom random = new SecureRandom();

    private LegacyPassword() {
    }

    /**
     * Hash a plain-text password for storage.
     *
     * @param password the plain-text password
     * @return the 80-character hash
     */
    public static String hash(String password) {
        StringBuilder salt = new StringBuilder();
        for (int i = 0; i < SALT_BYTES; i++)
            salt.append(String.format("%02x", random.nextInt(256)));
        return salt + sha256Hex(salt + password + pepper());
    }

    /**
     * Check a plain-text password against a stored hash.
     *
     * @param password the candidate password
     * @param stored   the stored value (trailing blanks from the <code>char(80)</code> column are ignored)
     * @return true if the password matches
     */
    public static boolean check(String password, String stored) {
        if (password == null || stored == null)
            return false;
        stored = stored.trim();
        if (stored.length() != HASH_LENGTH)
            return false;
        String salt = stored.substring(0, 16);
        byte[] expected = stored.getBytes(StandardCharsets.UTF_8);
        byte[] actual = (salt + sha256Hex(salt + password + pepper())).getBytes(StandardCharsets.UTF_8);
        return MessageDigest.isEqual(expected, actual);
    }

    /**
     * True if the stored value is a hash.  The GWT system treated any other value as a
     * plain-text password that had not yet been hashed.
     *
     * @param stored the stored value
     * @return true if it is an 80-character hash
     */
    public static boolean isHashed(String stored) {
        return stored != null && stored.trim().length() == HASH_LENGTH;
    }

    /**
     * Generate a password for a new or reset login, in the same form the GWT system used:
     * four capital letters, one punctuation character and four digits.
     *
     * @return the new plain-text password
     */
    public static String makePassword() {
        return randomString("ABCDEFGHIJKLMNOPQRSTUVWXYZ", 4)
                + randomString("!@#$%&*()", 1)
                + randomString("0123456789", 4);
    }

    /**
     * The GWT system's password rule: at least 7 characters, with at least one letter and at
     * least one non-letter.
     *
     * @param password the candidate password
     * @return true if it is acceptable
     */
    public static boolean isGoodPassword(String password) {
        if (password == null || password.length() < 7)
            return false;
        boolean letter = false;
        boolean nonLetter = false;
        for (char c : password.toCharArray())
            if (Character.isLetter(c))
                letter = true;
            else
                nonLetter = true;
        return letter && nonLetter;
    }

    private static String randomString(String set, int n) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < n; i++)
            sb.append(set.charAt(random.nextInt(set.length())));
        return sb.toString();
    }

    private static String pepper() {
        Object p = MainServlet.getEnvironment("PasswordPepper");
        if (p == null || p.toString().isEmpty())
            throw new IllegalStateException("PasswordPepper is not set in application.ini");
        return p.toString();
    }

    private static String sha256Hex(String str) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(str.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : digest)
                sb.append(String.format("%02x", b & 0xff));
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
