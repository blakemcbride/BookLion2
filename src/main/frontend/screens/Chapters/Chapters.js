/* global $$, Server, Utils, Router, AGGrid, DOMUtils, BookLion */

'use strict';

/*
 * The chapters of the current book (left) and the selected chapter's summary (right),
 * as in the GWT Chapters screen.  With a chapter limit in effect, chapters after it are hidden.
 */
(async function () {

    const WS = 'services/Chapters';

    const INSTRUCTIONS = 'INSTRUCTIONS\n\n' +
        'Use the area in this gray box to specify events that occur during the course of the chapter.  Qualities associated to characters ' +
        'should not be recorded here, the character logs are for that purpose.\n\n' +
        'To add to this area, simply click on Edit Summary above.';

    const book = await BookLion.enterBook(Router.params().bookId);
    if (!book) {
        Utils.showMessage('Error', 'That book no longer exists.');
        Router.go('/books');
        return;
    }

    let chapters = [];          //  every chapter of the book, in reading order
    let current = null;         //  the chapter whose summary is shown
    let editing = false;        //  the summary is open for editing
    let reverting = false;      //  a selection change made by this code, not the user

    const grid = new AGGrid('ch-grid', [
        { headerName: 'Chapter', field: 'designation', width: 130 },
        { headerName: 'Title', field: 'name', width: 330 }
    ], 'chapterId');
    grid.show();

    //  ----------------------------------------------------------------------------------
    //  Loading

    /**
     * Reload the chapters and select <code>selectId</code> (if it is shown).
     */
    async function load(selectId) {
        const res = await Server.call(WS, 'list', { bookId: book.bookId });
        if (!res._Success)
            return;
        chapters = res.chapters;
        BookLion.syncChapterLimit(chapters);
        const shown = chapters.filter(c => BookLion.withinLimit(c));
        grid.clear();
        grid.addRecords(shown);

        const limit = BookLion.chapterLimit();
        const hidden = chapters.length - shown.length;
        $$('ch-limit-note').setValue(limit && hidden ?
            hidden + (hidden === 1 ? ' chapter after ' : ' chapters after ') + limit.label + (hidden === 1 ? ' is' : ' are') +
            ' not shown (see the chapter limit on Book Main).' : '');

        const sel = selectId ? shown.find(c => c.chapterId === selectId) : null;
        reverting = true;
        if (sel)
            grid.selectId(sel.chapterId);
        reverting = false;
        showChapter(sel || null);
    }

    //  ----------------------------------------------------------------------------------
    //  The summary

    function showChapter(chapter) {
        current = chapter;
        editing = false;
        BookLion.setDirty(false);
        $$('ch-summary').setValue(chapter && chapter.summary ? chapter.summary : INSTRUCTIONS);
        $$('ch-summary').readOnly();
        showSummaryButtons();
    }

    function showSummaryButtons() {
        const dirty = BookLion.isDirty();
        $$('ch-sum-edit').show(!!current && !editing);
        $$('ch-sum-save').show(editing && dirty);
        $$('ch-sum-undo').show(editing && dirty);
    }

    $$('ch-sum-edit').onclick(function () {
        if (!current || BookLion.notForGuest())
            return;
        editing = true;
        $$('ch-summary').setValue(current.summary || '');
        $$('ch-summary').readWrite();
        $$('ch-summary').focus();
        showSummaryButtons();
    });

    $$('ch-summary').onCChange(function () {
        if (!editing)
            return;
        if (!BookLion.isDirty()) {
            BookLion.setDirty(true);
            showSummaryButtons();
        }
    });

    $$('ch-sum-save').onclick(async function () {
        if (!current)
            return;
        const res = await Server.call(WS, 'saveSummary', { chapterId: current.chapterId, summary: $$('ch-summary').getValue() });
        if (!res._Success)
            return;
        current.summary = res.summary;
        showChapter(current);
        Utils.toast.success('Summary updated.');
    });

    $$('ch-sum-undo').onclick(function () {
        showChapter(current);
    });

    //  Changing the selection with an edited summary asks first, as the GWT screen did.
    grid.setOnSelectionChanged(function (rows) {
        if (reverting)
            return;
        const next = rows && rows.length === 1 ? rows[0] : null;
        if ((next ? next.chapterId : 0) === (current ? current.chapterId : 0))
            return;
        if (!editing || !BookLion.isDirty()) {
            showChapter(next);
            return;
        }
        const prev = current;
        const text = $$('ch-summary').getValue();
        Utils.yesNo('Confirm', 'Summary changed.  Do you want to leave without saving?', function () {
            showChapter(next);
        }, function () {
            reverting = true;
            if (prev)
                grid.selectId(prev.chapterId);
            else
                grid.deselectAll();
            reverting = false;
            $$('ch-summary').setValue(text);
        });
    });

    //  ----------------------------------------------------------------------------------
    //  Add / edit / delete a chapter

    let editingId = 0;
    let editDone = null;

    /**
     * @param {object|null} chapter the chapter to edit, or null to add one
     * @returns {Promise<number|null>} the saved chapter's id, or null when cancelled
     */
    function openEdit(chapter) {
        editingId = chapter ? chapter.chapterId : 0;
        $$('ch-popup-title').setValue(chapter ? 'Edit Chapter' : 'Add Chapter');
        $$('ch-designation').setValue(chapter ? chapter.designation : '');
        $$('ch-name').setValue(chapter ? chapter.name : '');
        Utils.popup_open('ch-popup', 'ch-designation');
        return new Promise(function (resolve) {
            editDone = resolve;
        });
    }

    function finishEdit(result) {
        Utils.popup_close('ch-popup');
        const done = editDone;
        editDone = null;
        if (done)
            done(result);
    }

    async function saveEdit() {
        if ($$('ch-designation').isError('Chapter Designation'))
            return;
        const data = {
            designation: $$('ch-designation').getValue().trim(),
            name: $$('ch-name').getValue().trim()
        };
        let res;
        if (editingId) {
            data.chapterId = editingId;
            res = await Server.call(WS, 'update', data);
        } else {
            data.bookId = book.bookId;
            res = await Server.call(WS, 'add', data);
        }
        if (res._Success)
            finishEdit(editingId || res.chapterId);
    }

    $$('ch-ok').onclick(saveEdit);
    $$('ch-designation').onEnter(saveEdit);
    $$('ch-name').onEnter(saveEdit);
    $$('ch-cancel').onclick(function () {
        finishEdit(null);
    });

    /**
     * Run <code>fun</code> unless the user wants to keep an unsaved summary.
     */
    async function unlessDirty(fun) {
        if (!await BookLion.leaveOk())
            return;
        if (editing)
            showChapter(current);
        fun();
    }

    $$('ch-add').onclick(function () {
        unlessDirty(async function () {
            if (BookLion.notForGuest())
                return;
            const id = await openEdit(null);
            if (!id)
                return;
            await load(id);
            const added = chapters.find(c => c.chapterId === id);
            if (added && !BookLion.withinLimit(added))
                Utils.showMessage('Information', 'The new chapter comes after the chapter limit (' + BookLion.chapterLimit().label +
                    '), so it is not shown.  The limit can be changed on Book Main.');
        });
    });

    async function editSelected() {
        if (BookLion.notForGuest())
            return;
        const row = grid.getSelectedRow();
        if (!row) {
            Utils.showMessage('Information', 'The record to be edited must be selected first.');
            return;
        }
        const id = await openEdit(row);
        if (id)
            load(id);
    }

    $$('ch-edit').onclick(function () {
        unlessDirty(editSelected);
    });

    grid.setOnRowDoubleClicked(function () {
        unlessDirty(editSelected);
    });

    $$('ch-delete').onclick(function () {
        unlessDirty(function () {
            if (BookLion.notForGuest())
                return;
            const row = grid.getSelectedRow();
            if (!row) {
                Utils.showMessage('Information', 'The record to be deleted must be selected first.');
                return;
            }
            Utils.yesNo('Confirm', 'Are you sure you want to delete the selected chapter?', async function () {
                const res = await Server.call(WS, 'delete', { chapterId: row.chapterId });
                if (res._Success)
                    load();
            });
        });
    });

    await load();

})();
