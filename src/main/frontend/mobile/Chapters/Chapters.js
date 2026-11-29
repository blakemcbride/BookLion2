/* global $$, Server, Utils, Router, BookLion, Mobile, ChapterEdit */

'use strict';

/*
 * A book's chapters on a phone, up to the chapter limit.  Tapping one opens it (mobile/Chapter).
 */
(async function () {

    const WS = 'services/Chapters';

    const book = await Mobile.enterBook();
    if (!book)
        return;

    $$('ch-back').onclick(function () {
        Router.go('/book/' + book.bookId);
    });

    /** The start of a chapter's summary, for its row. */
    function summaryStart(c) {
        const text = (c.summary || '').replace(/\s+/g, ' ').trim();
        if (!text)
            return 'No summary yet';
        return text.length > 90 ? text.substring(0, 88).trim() + '…' : text;
    }

    /**
     * @returns {Promise<Array|null>} every chapter of the book
     */
    async function load() {
        const res = await Server.call(WS, 'list', { bookId: book.bookId });
        if (!res._Success)
            return null;
        const chapters = res.chapters;
        BookLion.syncChapterLimit(chapters);
        const shown = chapters.filter(c => BookLion.withinLimit(c));
        Mobile.list('ch-list', shown,
            c => ({ title: c.label, sub: summaryStart(c) }),
            function (c) {
                Router.go('/book/' + book.bookId + '/chapters/' + c.chapterId);
            },
            'This book has no chapters yet.');
        $$('ch-limit-note').setValue(Mobile.limitNote(chapters.length - shown.length, 'chapter', 'chapters', 'after'));
        return chapters;
    }

    //  Chapters are usually added several in a row, so the list stays open.
    $$('ch-add').onclick(async function () {
        if (BookLion.notForGuest())
            return;
        const id = await ChapterEdit.open(book.bookId, null);
        if (!id)
            return;
        const chapters = await load();
        const added = chapters ? chapters.find(c => c.chapterId === id) : null;
        if (added && !BookLion.withinLimit(added))
            Utils.showMessage('Information', 'The new chapter comes after the chapter limit (' + BookLion.chapterLimit().label +
                '), so it is not shown.  The limit can be changed on Book Main.');
    });

    await Utils.loadPageFragment('mobile/ChapterEdit/ChapterEdit', 'chapter-edit-host');
    await load();

})();
