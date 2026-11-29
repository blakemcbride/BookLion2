/* global $$, Server, Router, DOMUtils, Utils, BookLion, EntityScreen */

'use strict';

(async function () {

    const user = BookLion.user();

    $$('user-name').setValue(user.guest ? 'Guest' : (user.name || ''));

    //  Administrators get the Users and Book Genre items; guests get no account menu.
    if (user.guest || !user.admin)
        DOMUtils.hide('admin-menu-wrap');
    if (user.guest || user.admin)
        DOMUtils.hide('account-menu-wrap');

    //  The header shows the book the user is in and its chapter limit, and the book items
    //  appear only inside a book (as in the GWT menu bar).
    function showBook(book, limit) {
        $$('book-title').setValue(book ? book.title : '');
        $$('chapter-limit').setValue(book && limit ? '(' + limit.label + ')' : '');
        if (book)
            DOMUtils.show('book-menu-wrap');
        else
            DOMUtils.hide('book-menu-wrap');
    }

    BookLion.onChange(showBook);
    showBook(BookLion.book(), BookLion.chapterLimit());

    //  Every menu choice asks before leaving unsaved work.
    async function go(path) {
        if (await BookLion.leaveOk())
            Router.go(path);
    }

    function bookPath(suffix) {
        const book = BookLion.book();
        return book ? '/book/' + book.bookId + suffix : null;
    }

    for (const id of ['admin-menu', 'account-menu'])
        $$(id).onselect(function (value) {
            go('/' + value);
        });

    $$('menu-book-list').onclick(function () {
        go('/books');
    });

    $$('menu-book-main').onclick(function () {
        const path = bookPath('');
        if (path)
            go(path);
    });

    //  The screens inside a book: menu button -> route suffix
    const BOOK_SCREENS = {
        'menu-chapters': '/chapters',
        'menu-characters': '/characters',
        'menu-locations': '/locations',
        'menu-species': '/species'
    };

    for (const id of Object.keys(BOOK_SCREENS))
        $$(id).onclick(function () {
            const path = bookPath(BOOK_SCREENS[id]);
            if (path)
                go(path);
        });

    //  Support is a popup over the current screen, so nothing unsaved is lost.
    const openSupport = EntityScreen.popup({
        id: 'support-popup',
        focus: 'support-subject',
        ok: 'support-ok',
        cancel: 'support-cancel',
        enter: ['support-subject'],
        save: async function () {
            if ($$('support-subject').isError('Subject') || $$('support-message').isError('Details'))
                return null;
            const res = await Server.call('services/Support', 'send', {
                subject: $$('support-subject').getValue().trim(),
                message: $$('support-message').getValue()
            });
            return res._Success ? true : null;
        }
    });

    $$('menu-support').onclick(async function () {
        if (user.guest) {
            Utils.showMessage('Support', 'Support is only available to registered users.  Please create a login and then submit your support request.');
            return;
        }
        $$('support-subject').clear();
        $$('support-message').clear();
        if (await openSupport())
            Utils.showMessage('Support', 'Your support request has been received.  You will receive a response via your registered email account.');
    });

    $$('logout').onclick(async function () {
        if (await BookLion.leaveOk())
            Server.logout();
    });

})();
