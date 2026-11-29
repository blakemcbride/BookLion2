package com.booklion;

/**
 * How names are shown.
 */
public final class Names {

    private Names() {
    }

    /**
     * An author as the GWT system showed one: "Last, First", or just the last name.
     *
     * @return the name, or <code>null</code> when there is no last name (no author)
     */
    public static String author(String lname, String fname) {
        lname = lname == null ? "" : lname.trim();
        fname = fname == null ? "" : fname.trim();
        if (lname.isEmpty())
            return null;
        if (fname.isEmpty())
            return lname;
        return lname + ", " + fname;
    }
}
