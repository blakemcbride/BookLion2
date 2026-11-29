/* global Router, BookLion */

'use strict';

/**
 * BookLion route table.  See kiss/Router.js for the route-definition format.
 * Routes are registered at load; index.js calls Router.start() once components are ready.
 * <br><br>
 * The shell (menu bar and header) is the full-body route '/shell'.  Every other screen is a
 * sub-screen loaded into the shell's 'app-screen-area'.  The home route '/' is the book list,
 * as the GWT system opened on the book list.
 * <br><br>
 * On a phone (BookLion.phone()) the phone screens under mobile/ are used instead.  The page
 * is picked when the route is dispatched, after booklion.js has loaded.
 */

(function () {

    const SHELL = '/shell';
    const AREA = 'app-screen-area';

    /**
     * @param {string} desktop the computer screen
     * @param {string} phone the phone screen
     * @returns {function(): string} the page to load on this device
     */
    function either(desktop, phone) {
        return function () {
            return BookLion.phone() ? phone : desktop;
        };
    }

    function screen(path, page, focus) {
        Router.add(path, { page: page, shell: SHELL, tag: AREA, focus: focus });
    }

    const NOT_ON_PHONE = 'mobile/NotOnPhone/NotOnPhone';

    //  Full-body screens.  The login page fits both.
    Router.add('/login', { page: 'login', auth: false });
    Router.add(SHELL,    { page: either('screens/Framework/Framework', 'mobile/Shell/Shell') });

    //  Sub-screens
    const bookList = either('screens/BookList/BookList', 'mobile/BookList/BookList');
    screen('/',             bookList);
    screen('/books',        bookList);
    screen('/book/:bookId', either('screens/BookMain/BookMain', 'mobile/BookMain/BookMain'));
    screen('/book/:bookId/chapters', either('screens/Chapters/Chapters', 'mobile/Chapters/Chapters'));
    screen('/book/:bookId/chapters/:chapterId', either('screens/Chapters/Chapters', 'mobile/Chapter/Chapter'));
    for (const kind of [['characters', 'Characters'], ['locations', 'Locations'], ['species', 'Species']]) {
        const desktop = 'screens/' + kind[1] + '/' + kind[1];
        screen('/book/:bookId/' + kind[0], either(desktop, 'mobile/Items/Items'));
        screen('/book/:bookId/' + kind[0] + '/:itemId', either(desktop, 'mobile/Item/Item'));
    }
    screen('/account',      either('screens/AccountInfo/AccountInfo', 'mobile/AccountInfo/AccountInfo'), 'ai-fname');
    screen('/email-login',  either('screens/EmailLogin/EmailLogin', 'mobile/EmailLogin/EmailLogin'), 'el-old-password');
    screen('/admin/users',  either('screens/AdminUsers/AdminUsers', NOT_ON_PHONE));
    screen('/admin/genres', either('screens/AdminGenres/AdminGenres', NOT_ON_PHONE));

    //  Any other URL is loaded as a screen under 'screens', into the shell's content region.
    Router.setScreenRoot('screens', { shell: SHELL, tag: AREA });

})();
