/* global $$, Server, Utils, Router, DOMUtils, BookLion, Mobile, ItemEdit */

'use strict';

/*
 * One character, location or species on a phone: its details, and all its notes up to the
 * chapter limit, one per chapter.  A note is added or edited in place; saving an empty note
 * deletes it.  The rules are those of entityScreen.js on a computer.
 */
(async function () {

    const kind = Mobile.kind();

    const book = await Mobile.enterBook();
    if (!book)
        return;

    const itemId = Number(Router.params().itemId);
    const listPath = '/book/' + book.bookId + '/' + kind.path;

    let ctx = null;             //  Mobile.loadItems's result
    let item = null;            //  this item
    let noteChapterId = 0;      //  the chapter of the note being edited, 0 when none is

    $$('id-back').setValue('‹ ' + kind.title);
    $$('id-edit').setValue('Edit ' + kind.Noun);
    $$('id-delete').setValue('Delete ' + kind.Noun);

    async function load() {
        ctx = await Mobile.loadItems(kind, book);
        if (!ctx)
            return;
        item = ctx.shown.find(i => i[kind.idKey] === itemId) || null;
        if (!item) {
            await Utils.showMessage('Information', 'That ' + kind.noun + ' no longer exists, or it first appears after the chapter limit.');
            Router.replace(listPath);
            return;
        }
        show();
    }

    function show() {
        noteChapterId = 0;
        BookLion.setDirty(false);
        $$('id-name').setValue(kind.fullName(item) || '(no name)');
        showDetails();
        showNotes();
        DOMUtils.hide('id-editor');
        DOMUtils.show('id-notes-view');
    }

    function showDetails() {
        const lines = [];
        if (kind.path === 'characters') {
            lines.push(['Significance', Mobile.relevance(item)]);
            lines.push(['Species', Mobile.otherSpecies(item)]);
            lines.push(['Relationship', item.relationship]);
            lines.push(['Affiliation', item.affiliation]);
            lines.push(['Occupation', item.occupation]);
        }
        const first = ctx.chapterById[item.chapterId];
        lines.push(['First appeared in', first ? first.label : '?']);

        DOMUtils.empty('id-details');
        for (const [label, value] of lines) {
            if (!value)
                continue;
            const row = Mobile.el('div');
            DOMUtils.appendChild(row, Mobile.el('span', 'm-muted', label + ': '));
            DOMUtils.appendChild(row, Mobile.el('span', null, value));
            DOMUtils.appendChild('id-details', row);
        }
    }

    function showNotes() {
        DOMUtils.empty('id-notes');
        const notes = item.notes.filter(n => BookLion.withinLimit(n));
        if (!notes.length)
            DOMUtils.appendChild('id-notes', Mobile.el('div', 'm-note m-text m-muted m-small', 'No notes yet.\n\n' + kind.instructions));
        for (const n of notes) {
            const box = Mobile.el('div', 'm-note');
            const head = Mobile.el('div', 'm-note-head');
            const chapter = ctx.chapterById[n.chapterId];
            DOMUtils.appendChild(head, Mobile.el('span', null, chapter ? chapter.label : ''));
            const edit = DOMUtils.create('button', { type: 'button', class: 'm-link' });
            DOMUtils.text(edit, 'Edit');
            DOMUtils.on(edit, 'click', function () {
                editNote(n.chapterId);
            });
            DOMUtils.appendChild(head, edit);
            DOMUtils.appendChild(box, head);
            DOMUtils.appendChild(box, Mobile.el('div', 'm-text', n.note));
            DOMUtils.appendChild('id-notes', box);
        }

        //  A note can be added for any chapter from the one the item first appeared in, up to the limit.
        const dd = $$('id-note-chapter');
        dd.clear();
        dd.add('', '(select)');
        for (const c of ctx.shownChapters)
            if (c.seqno >= item.seqno)
                dd.add(String(c.chapterId), c.label);
    }

    //  ----------------------------------------------------------------------------------
    //  Editing a note

    function editNote(chapterId) {
        if (BookLion.notForGuest())
            return;
        noteChapterId = chapterId;
        const n = item.notes.find(x => x.chapterId === chapterId);
        $$('id-editor-chapter').setValue(ctx.chapterById[chapterId].label);
        $$('id-editor-text').setValue(n ? n.note : '');
        BookLion.setDirty(false);
        DOMUtils.hide('id-notes-view');
        DOMUtils.show('id-editor');
        $$('id-editor-text').focus();
    }

    $$('id-note-add').onclick(function () {
        const chapterId = Number($$('id-note-chapter').getValue());
        if (!chapterId) {
            Utils.showMessage('Information', 'Please pick the chapter the note is for.');
            return;
        }
        editNote(chapterId);
    });

    $$('id-editor-text').onCChange(function () {
        if (noteChapterId)
            BookLion.setDirty(true);
    });

    $$('id-editor-save').onclick(async function () {
        const chapterId = noteChapterId;
        if (!chapterId)
            return;
        const data = { chapterId: chapterId, note: $$('id-editor-text').getValue() };
        data[kind.idKey] = itemId;
        const res = await Server.call(kind.ws, 'saveNote', data);
        if (!res._Success)
            return;
        const i = item.notes.findIndex(n => n.chapterId === chapterId);
        if (res.note) {
            const n = { chapterId: chapterId, seqno: ctx.chapterById[chapterId].seqno, note: res.note };
            if (i >= 0)
                item.notes[i] = n;
            else {
                item.notes.push(n);
                item.notes.sort((a, b) => a.seqno - b.seqno);
            }
        } else if (i >= 0)
            item.notes.splice(i, 1);
        show();
        Utils.toast.success(kind.savedMsg);
    });

    $$('id-editor-cancel').onclick(function () {
        if (!BookLion.isDirty()) {
            show();
            return;
        }
        Utils.yesNo('Confirm', 'Summary changed.  Do you want to leave without saving?', show);
    });

    //  ----------------------------------------------------------------------------------
    //  Back, edit and delete

    /** Run fun unless the user wants to keep an edited note. */
    async function unlessEditing(fun) {
        if (!await BookLion.leaveOk())
            return;
        if (noteChapterId)
            show();
        fun();
    }

    $$('id-back').onclick(async function () {
        if (await BookLion.leaveOk())
            Router.go(listPath);
    });

    $$('id-edit').onclick(function () {
        unlessEditing(async function () {
            if (BookLion.notForGuest())
                return;
            if (await ItemEdit.open(kind, item, ctx))
                load();
        });
    });

    $$('id-delete').onclick(function () {
        unlessEditing(function () {
            if (BookLion.notForGuest())
                return;
            let msg = 'Are you sure you want to delete this ' + kind.noun + '?';
            const n = item.notes.length;
            if (n)
                msg += '  Its ' + (n === 1 ? 'note' : n + ' notes') + ' will be deleted too.';
            Utils.yesNo('Confirm', msg, async function () {
                const data = {};
                data[kind.idKey] = itemId;
                const res = await Server.call(kind.ws, 'delete', data);
                if (res._Success)
                    Router.go(listPath);
            });
        });
    });

    await Utils.loadPageFragment('mobile/ItemEdit/ItemEdit', 'item-edit-host');
    await load();

})();
