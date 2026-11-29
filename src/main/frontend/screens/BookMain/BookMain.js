/* global $$, Server, Utils, Router, BookLion, BookEdit */

'use strict';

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
        $$('bm-authors').setValue(res.authors);
        $$('bm-genre').setValue(res.genre);
        $$('bm-year').setValue(res.yearPublished ? String(res.yearPublished) : '');
        $$('bm-description').setValue(res.description);
        BookLion.setBook(res.bookId, res.title);
        return res;
    }

    if (!await load())
        return;

    //  The chapter limit.  "show all chapters" drops it; "only show information up to and
    //  including a specific chapter" limits the other screens to the chapter picked here.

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

    await Utils.loadPageFragment('screens/BookEdit/BookEdit', 'book-edit-host');

    $$('bm-edit').onclick(async function () {
        if (BookLion.notForGuest())
            return;
        const book = await load();
        if (book && await BookEdit.open(book))
            load();
    });

    //  As in the GWT system, the note is also shown as a message the first time a book is opened.
    if (!Utils.getData('bookMainNoteShown')) {
        Utils.saveData('bookMainNoteShown', true);
        Utils.showMessage('Information', 'Please note that what you see on this page is just generic and very brief information.  Now that you\'ve gone into the book, you can get to the real data by clicking on Chapters, Characters, Locations, or Species above.');
    }

})();
