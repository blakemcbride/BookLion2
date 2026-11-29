/* global Utils, Server */

'use strict';

/**
 * State and helpers shared by the BookLion screens.
 * <br><br>
 * The logged-in user (saved by login.js), the book the user has gone into, and that book's
 * chapter limit are kept with <code>Utils.saveData</code>, so they survive a page reload.  The
 * shell (screens/Framework) registers a listener so its header and menu follow them.
 */
window.BookLion = (function () {

    let listener = null;
    let dirty = false;

    /**
     * Phone size: the device's screen is under 600,000 CSS pixels (the Kiss sample's rule), or
     * the window is under 600 pixels wide (a narrow window, or a browser's device emulation).
     */
    function phoneSize() {
        return screen.width * screen.height < 600000 || window.innerWidth < 600;
    }

    //  Decided once per page load, so the shell, the screens and mobile.css always agree.
    const isPhone = phoneSize();

    //  Crossing between phone and computer size (resizing a window, or turning a browser's
    //  device emulation on or off) reloads the page into the other set of screens, unless
    //  there is unsaved work.  Turning a phone doesn't cross: its screen size stays the same.
    let resizeTimer = null;
    window.addEventListener('resize', function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
            if (phoneSize() !== isPhone && !dirty)
                location.reload();
        }, 500);
    });

    function fireChange() {
        if (listener)
            listener(BookLion.book(), BookLion.chapterLimit());
    }

    //  Any navigation leaves the screen whose unsaved work set the flag.
    window.addEventListener('hashchange', function () {
        dirty = false;
    });

    return {

        /**
         * True on a phone or in a narrow window, where the phone screens (mobile/) are used
         * instead of screens/.  See phoneSize above; it doesn't change during a page load.
         */
        phone() {
            return isPhone;
        },

        /** @returns {{admin: boolean, guest: boolean, name: string}} */
        user() {
            return Utils.getData('user') || {};
        },

        isGuest() {
            return !!BookLion.user().guest;
        },

        isAdmin() {
            return !!BookLion.user().admin;
        },

        /**
         * Tell a guest that what they tried needs a regular login.
         *
         * @returns {boolean} true when the user is a guest (the caller should stop)
         */
        notForGuest() {
            if (!BookLion.isGuest())
                return false;
            Utils.showMessage('Information', 'This operation can only be performed by registered users.  There is no charge to become a registered user.  You can become a registered user from the initial login screen by clicking on New Login (just logout to get back to that screen).');
            return true;
        },

        //  ------------------------------------------------------------------------------
        //  The current book

        /** @returns {{bookId: number, title: string}|null} the book the user is in */
        book() {
            return Utils.getData('book') || null;
        },

        /**
         * Make a book current.  Moving to a different book drops the chapter limit.
         */
        setBook(bookId, title) {
            const old = BookLion.book();
            if (!old || old.bookId !== Number(bookId))
                Utils.getAndEraseData('chapterLimit');
            Utils.saveData('book', { bookId: Number(bookId), title: title });
            fireChange();
        },

        clearBook() {
            Utils.getAndEraseData('book');
            Utils.getAndEraseData('chapterLimit');
            fireChange();
        },

        /**
         * Make sure the given book is current, as after a deep link or a reload.
         *
         * @returns {Promise<{bookId: number, title: string}|null>} the book, or null if it no longer exists
         */
        async enterBook(bookId) {
            bookId = Number(bookId);
            const cur = BookLion.book();
            if (cur && cur.bookId === bookId)
                return cur;
            const res = await Server.call('services/Books', 'get', { bookId: bookId });
            if (!res._Success) {
                BookLion.clearBook();
                return null;
            }
            BookLion.setBook(res.bookId, res.title);
            return BookLion.book();
        },

        //  ------------------------------------------------------------------------------
        //  The chapter limit (spoiler protection): only show information up to and including
        //  a chapter of the current book.

        /** @returns {{chapterId: number, seqno: number, label: string}|null} */
        chapterLimit() {
            return Utils.getData('chapterLimit') || null;
        },

        setChapterLimit(chapter) {
            Utils.saveData('chapterLimit', { chapterId: chapter.chapterId, seqno: chapter.seqno, label: chapter.label });
            fireChange();
        },

        clearChapterLimit() {
            Utils.getAndEraseData('chapterLimit');
            fireChange();
        },

        /**
         * Keep the limit in step with the book's chapters as they are now: a deleted chapter
         * drops the limit, and a renamed or moved one updates it (and the header).
         *
         * @param {Array<{chapterId: number, seqno: number, label: string}>} chapters every chapter of the current book
         */
        syncChapterLimit(chapters) {
            const limit = BookLion.chapterLimit();
            if (!limit)
                return;
            const c = chapters.find(x => x.chapterId === limit.chapterId);
            if (!c)
                BookLion.clearChapterLimit();
            else if (c.label !== limit.label || c.seqno !== limit.seqno)
                BookLion.setChapterLimit(c);
        },

        /**
         * @param {{seqno: number}} chapter
         * @returns {boolean} true when the chapter limit allows the chapter to be shown
         */
        withinLimit(chapter) {
            const limit = BookLion.chapterLimit();
            return !limit || chapter.seqno <= limit.seqno;
        },

        /**
         * Called by the shell.  Only one listener is kept; a newly loaded shell replaces the old one.
         *
         * @param {function} fun called with (book, chapterLimit) whenever either changes
         */
        onChange(fun) {
            listener = fun;
        },

        //  ------------------------------------------------------------------------------
        //  Unsaved work

        /** A screen with unsaved work sets this; navigating away clears it. */
        setDirty(flg) {
            dirty = !!flg;
        },

        isDirty() {
            return dirty;
        },

        /**
         * Ask before leaving unsaved work, as the GWT menu did.
         *
         * @returns {Promise<boolean>} true when it is fine to leave
         */
        leaveOk() {
            if (!dirty)
                return Promise.resolve(true);
            return new Promise(function (resolve) {
                Utils.yesNo('Confirm', 'Unsaved data exists; Leave without saving?', function () {
                    dirty = false;
                    resolve(true);
                }, function () {
                    resolve(false);
                });
            });
        }
    };
})();
