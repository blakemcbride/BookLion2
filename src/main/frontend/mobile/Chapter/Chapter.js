/* global $$, Server, Utils, Router, DOMUtils, BookLion, Mobile, ChapterEdit */

'use strict';

/*
 * One chapter on a phone: its summary (edited in place), Previous / Next within the chapter
 * limit, and Edit / Delete.  The computer shows the same on its Chapters screen.
 */
(async function () {

    const WS = 'services/Chapters';

    const INSTRUCTIONS = 'No summary yet.\n\n' +
        'Use the summary to record events that occur during the course of the chapter.  Qualities associated to characters ' +
        'should not be recorded here, the character logs are for that purpose.';

    const book = await Mobile.enterBook();
    if (!book)
        return;

    const chapterId = Number(Router.params().chapterId);
    const listPath = '/book/' + book.bookId + '/chapters';

    let shown = [];             //  the chapters the limit allows, in reading order
    let current = null;         //  this chapter
    let editing = false;        //  the summary is open for editing

    async function load() {
        const res = await Server.call(WS, 'list', { bookId: book.bookId });
        if (!res._Success)
            return;
        BookLion.syncChapterLimit(res.chapters);
        shown = res.chapters.filter(c => BookLion.withinLimit(c));
        current = shown.find(c => c.chapterId === chapterId) || null;
        if (!current) {
            await Utils.showMessage('Information', 'That chapter no longer exists, or it is after the chapter limit.');
            Router.replace(listPath);
            return;
        }
        show();
    }

    function show() {
        editing = false;
        BookLion.setDirty(false);
        $$('cd-heading').setValue(current.label);
        $$('cd-summary').setValue(current.summary || '');
        $$('cd-empty').setValue(current.summary ? '' : INSTRUCTIONS);
        DOMUtils.hide('cd-editor');
        DOMUtils.show('cd-view');
        $$('cd-sum-edit').show();
        const i = shown.indexOf(current);
        $$('cd-prev').enable(i > 0);
        $$('cd-next').enable(i < shown.length - 1);
    }

    /** Leave for another route, asking first if the summary has unsaved changes. */
    async function leave(path) {
        if (await BookLion.leaveOk())
            Router.go(path);
    }

    /** Run fun unless the user wants to keep an edited summary. */
    async function unlessEditing(fun) {
        if (!await BookLion.leaveOk())
            return;
        if (editing)
            show();
        fun();
    }

    $$('cd-back').onclick(function () {
        leave(listPath);
    });

    $$('cd-prev').onclick(function () {
        const i = shown.indexOf(current);
        if (i > 0)
            leave(listPath + '/' + shown[i - 1].chapterId);
    });

    $$('cd-next').onclick(function () {
        const i = shown.indexOf(current);
        if (i < shown.length - 1)
            leave(listPath + '/' + shown[i + 1].chapterId);
    });

    //  ----------------------------------------------------------------------------------
    //  The summary

    $$('cd-sum-edit').onclick(function () {
        if (BookLion.notForGuest())
            return;
        editing = true;
        $$('cd-summary-text').setValue(current.summary || '');
        DOMUtils.hide('cd-view');
        DOMUtils.show('cd-editor');
        $$('cd-sum-edit').hide();
        $$('cd-summary-text').focus();
    });

    $$('cd-summary-text').onCChange(function () {
        if (editing)
            BookLion.setDirty(true);
    });

    $$('cd-sum-save').onclick(async function () {
        const res = await Server.call(WS, 'saveSummary', { chapterId: current.chapterId, summary: $$('cd-summary-text').getValue() });
        if (!res._Success)
            return;
        current.summary = res.summary;
        show();
        Utils.toast.success('Summary updated.');
    });

    $$('cd-sum-cancel').onclick(function () {
        if (!BookLion.isDirty()) {
            show();
            return;
        }
        Utils.yesNo('Confirm', 'Summary changed.  Do you want to leave without saving?', show);
    });

    //  ----------------------------------------------------------------------------------
    //  Edit / delete the chapter

    $$('cd-edit').onclick(function () {
        unlessEditing(async function () {
            if (BookLion.notForGuest())
                return;
            if (await ChapterEdit.open(book.bookId, current))
                load();
        });
    });

    $$('cd-delete').onclick(function () {
        unlessEditing(function () {
            if (BookLion.notForGuest())
                return;
            Utils.yesNo('Confirm', 'Are you sure you want to delete this chapter?', async function () {
                const res = await Server.call(WS, 'delete', { chapterId: current.chapterId });
                if (res._Success)
                    Router.go(listPath);
            });
        });
    });

    await Utils.loadPageFragment('mobile/ChapterEdit/ChapterEdit', 'chapter-edit-host');
    await load();

})();
