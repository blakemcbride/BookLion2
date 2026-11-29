package com.booklion;

import org.kissweb.database.Connection;
import org.kissweb.database.Record;

import java.sql.SQLException;
import java.util.Date;

/**
 * BookLion's audit trail.  Every main table <code>X</code> has a history twin
 * <code>X_h</code> with the same columns plus a <code>history_id</code> (filled by its
 * sequence).  Each row carries <code>record_change_date</code>,
 * <code>record_change_type</code> (<code>N</code> new, <code>M</code> modified,
 * <code>D</code> deleted) and <code>record_user_id</code>.
 * <br><br>
 * The rules are the ones the GWT system's <code>business.B*</code> classes followed:
 * <ul>
 *     <li>New record: stamp <code>N</code>; no history row.</li>
 *     <li>Modify: copy the row as it was to history, then stamp <code>M</code>.  Call this
 *         <em>before</em> setting the new values.</li>
 *     <li>Delete: copy the row to history, stamp <code>D</code>, copy it to history again,
 *         then delete it.</li>
 * </ul>
 * Records passed in must have been read with <code>select *</code> so every column is copied.
 */
public final class History {

    private History() {
    }

    /**
     * Stamp a new record before it is added.
     *
     * @param rec    the new record
     * @param userId the user making the change
     * @return rec
     */
    public static Record stampNew(Record rec, long userId) {
        return stamp(rec, "N", userId);
    }

    /**
     * Write the record's current values to history and stamp it as modified.  Call this
     * before setting the new values, then call <code>rec.update()</code>.
     *
     * @param rec    the record as read from the database
     * @param userId the user making the change
     * @return rec
     * @throws SQLException on a database error
     */
    public static Record modify(Record rec, long userId) throws SQLException {
        write(rec);
        return stamp(rec, "M", userId);
    }

    /**
     * Write history for a deletion and delete the record.
     *
     * @param rec    the record as read from the database
     * @param userId the user making the change
     * @throws SQLException on a database error
     */
    public static void delete(Record rec, long userId) throws SQLException {
        write(rec);
        stamp(rec, "D", userId);
        write(rec);
        rec.delete();
    }

    /**
     * Copy a record, as it now stands in memory, to its history table.
     *
     * @param rec the record
     * @throws SQLException on a database error
     */
    public static void write(Record rec) throws SQLException {
        Connection db = rec.getConnection();
        Record hist = db.newRecord(rec.getTableName() + "_h");
        hist.copyCorresponding(rec);
        hist.addRecord();
    }

    private static Record stamp(Record rec, String type, long userId) {
        rec.setDateTime("record_change_date", new Date());
        rec.set("record_change_type", type);
        rec.set("record_user_id", userId);
        return rec;
    }
}
