/* global $$, Server, Router, DOMUtils, Utils, BookLion, EntityScreen */

'use strict';

/*
 * The phone shell (the computer's is screens/Framework).  The menu slides in from the right;
 * the administrators' Users and Book Genre screens are left out on a phone.
 */
(function () {

    const user = BookLion.user();

    $$('user-name').setValue(user.guest ? 'Guest' : (user.name || ''));

    if (user.guest)
        DOMUtils.hide('account-menu-wrap');
    if (user.guest || !user.admin)
        DOMUtils.hide('m-admin-note');

    //  The bar under the header shows the book the user is in and its chapter limit, and the
    //  book's items are in the menu only inside a book.
    function showBook(book, limit) {
        $$('book-title').setValue(book ? book.title : '');
        $$('chapter-limit').setValue(book && limit ? '· up to ' + limit.label : '');
        $$('menu-book-title').setValue(book ? book.title : '');
        if (book) {
            DOMUtils.show('m-book-bar');
            DOMUtils.show('book-menu-wrap');
        } else {
            DOMUtils.hide('m-book-bar');
            DOMUtils.hide('book-menu-wrap');
        }
    }

    BookLion.onChange(showBook);
    showBook(BookLion.book(), BookLion.chapterLimit());

    //  ----------------------------------------------------------------------------------
    //  The menu

    function openMenu() {
        DOMUtils.show('m-menu-backdrop');
        DOMUtils.show('m-menu');
    }

    function closeMenu() {
        DOMUtils.hide('m-menu-backdrop');
        DOMUtils.hide('m-menu');
    }

    $$('m-menu-open').onclick(openMenu);
    $$('m-menu-close').onclick(closeMenu);
    DOMUtils.on('m-menu-backdrop', 'click', closeMenu);

    //  The browser's Back while the menu is open leaves the menu behind otherwise.
    window.addEventListener('hashchange', closeMenu);

    //  Every menu choice asks before leaving unsaved work.
    async function go(path) {
        closeMenu();
        if (path && await BookLion.leaveOk())
            Router.go(path);
    }

    function bookPath(suffix) {
        const book = BookLion.book();
        return book ? '/book/' + book.bookId + suffix : null;
    }

    const ITEMS = {
        'menu-book-list': () => '/books',
        'menu-book-main': () => bookPath(''),
        'menu-chapters': () => bookPath('/chapters'),
        'menu-characters': () => bookPath('/characters'),
        'menu-locations': () => bookPath('/locations'),
        'menu-species': () => bookPath('/species'),
        'menu-account': () => '/account',
        'menu-email-login': () => '/email-login'
    };

    for (const id of Object.keys(ITEMS))
        $$(id).onclick(function () {
            go(ITEMS[id]());
        });

    //  ----------------------------------------------------------------------------------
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
        closeMenu();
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
        closeMenu();
        if (await BookLion.leaveOk())
            Server.logout();
    });

})();
