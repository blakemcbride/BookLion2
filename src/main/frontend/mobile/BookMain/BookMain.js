/* global $$, Server, Utils, Router, BookLion, BookEdit */

'use strict';

/*
 * Book Main on a phone: the book's details, buttons to its screens, the chapter limit, and
 * Edit / Delete.  (On a computer the book is deleted from the book list.)
 */
(async function () {

    const WS = 'services/Books';
    const bookId = Number(Router.params().bookId);

    async function load() {
        const res = await Server.call(WS, 'get', { bookId: bookId });
        if (!res._Success) {
            BookLion.clearBook();
            return null;
        }
        $$('bm-title').setValue(res.title);
        $$('bm-authors').setValue(res.authors ? 'by ' + res.authors : '');
        $$('bm-genre-year').setValue([res.genre, res.yearPublished ? String(res.yearPublished) : ''].filter(s => s).join(' · '));
        $$('bm-description').setValue(res.description || 'No description.');
        BookLion.setBook(res.bookId, res.title);
        return res;
    }

    if (!await load())
        return;

    for (const screen of ['chapters', 'characters', 'locations', 'species'])
        $$('bm-' + screen).onclick(function () {
            Router.go('/book/' + bookId + '/' + screen);
        });

    //  The chapter limit, as on the computer's Book Main.

    async function setupChapterLimit() {
        const res = await Server.call('services/Chapters', 'list', { bookId: bookId });
        const chapters = res._Success ? res.chapters : [];
        const byId = {};
        const ctl = $$('bm-chapter');

        ctl.clear();
        ctl.add('', '(select)');
        for (const c of chapters) {
            byId[c.chapterId] = c;
            ctl.add(c.chapterId, c.label);
        }

        BookLion.syncChapterLimit(chapters);
        const limit = BookLion.chapterLimit();

        //  A book with no chapters has nothing to limit to.  (Set before the group's
        //  onChange, which replaces the radio elements.)
        if (!chapters.length)
            $$('bm-limit-some').disable();

        $$('bm-limit').onChange(function (value) {
            if (value === 'all') {
                BookLion.clearChapterLimit();
                ctl.disable();
            } else {
                ctl.enable();
                const c = byId[ctl.getValue()];
                if (c)
                    BookLion.setChapterLimit(c);
            }
        });

        ctl.onChange(function () {
            const c = byId[ctl.getValue()];
            if (c)
                BookLion.setChapterLimit(c);
            else
                BookLion.clearChapterLimit();
        });

        if (limit) {
            $$('bm-limit').setValue('some');
            ctl.setValue(limit.chapterId);
            ctl.enable();
        } else {
            $$('bm-limit').setValue('all');
            ctl.setValue('');
            ctl.disable();
        }
    }

    await setupChapterLimit();

    await Utils.loadPageFragment('mobile/BookEdit/BookEdit', 'book-edit-host');

    $$('bm-edit').onclick(async function () {
        if (BookLion.notForGuest())
            return;
        const book = await load();
        if (!book)
            return;
        await window.BookEditReady;
        if (await BookEdit.open(book))
            load();
    });

    $$('bm-delete').onclick(function () {
        if (BookLion.notForGuest())
            return;
        Utils.yesNo('Confirm', 'Are you sure you want to delete this book?', async function () {
            const res = await Server.call(WS, 'delete', { bookIds: [bookId] });
            if (res._Success) {
                BookLion.clearBook();
                Router.go('/books');
            }
        });
    });

})();
