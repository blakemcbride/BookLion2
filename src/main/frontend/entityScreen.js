/* global $$, Server, Utils, Router, AGGrid, DOMUtils, BookLion */

'use strict';

/**
 * The common part of the Characters, Locations and Species screens, as in the GWT system: the
 * list on the left (hiding anything that first appears after the chapter limit) and, on the
 * right, the selected item's notes, one per chapter, with a chapter picker ("All Chapters" shows
 * every note up to the limit), Previous / Next, and Edit / Save / Undo.
 * <br><br>
 * A screen's HTML holds the common elements (ids <code>es-*</code>, see screens/Characters) and its
 * own add / edit popup.  Its JS calls <code>EntityScreen.run(cfg)</code>.
 */
window.EntityScreen = (function () {

    function capitalize(s) {
        return s.charAt(0).toUpperCase() + s.slice(1);
    }

    /**
     * Fill a chapter drop-down with the chapters the limit allows, for "Chapter first appeared in".
     */
    function fillChapters(id, ctx, chapterId) {
        const ctl = $$(id);
        ctl.clear();
        ctl.add('', '(select)');
        for (const c of ctx.shownChapters)
            ctl.add(String(c.chapterId), c.label);
        ctl.setValue(chapterId && ctx.chapterById[chapterId] && BookLion.withinLimit(ctx.chapterById[chapterId]) ? String(chapterId) : '');
    }

    /**
     * Wire an add / edit popup.
     *
     * @param {object} opts {id, focus, ok, cancel, enter: [ids that save on Enter], save: async function returning the saved id, or null to stay open}
     * @returns {function(): Promise<number|null>} opens the popup; resolves to the saved id, or null when cancelled
     */
    function popup(opts) {
        let done = null;

        function finish(result) {
            Utils.popup_close(opts.id);
            const d = done;
            done = null;
            if (d)
                d(result);
        }

        async function save() {
            const id = await opts.save();
            if (id)
                finish(id);
        }

        $$(opts.ok).onclick(save);
        for (const id of opts.enter || [])
            $$(id).onEnter(save);
        $$(opts.cancel).onclick(function () {
            finish(null);
        });

        return function () {
            Utils.popup_open(opts.id, opts.focus);
            return new Promise(function (resolve) {
                done = resolve;
            });
        };
    }

    /**
     * @param {object} cfg
     *   ws          the service, e.g. 'services/Characters'
     *   listKey     the list in its <code>list</code> result, e.g. 'characters'
     *   idKey       the id field, e.g. 'characterId'
     *   noun        e.g. 'character' (for messages)
     *   plural      e.g. 'characters'
     *   columns     AGGrid column definitions
     *   decorate    optional function(item) adding display fields
     *   instructions  shown when "All Chapters" is picked and there are no notes
     *   savedMsg    the notice after a note is saved
     *   edit        function(item|null, ctx) opening the add / edit popup; returns Promise<id|null>
     *   showDetail  optional function(item|null, ctx) for detail above the notes
     */
    async function run(cfg) {
        const book = await BookLion.enterBook(Router.params().bookId);
        if (!book) {
            Utils.showMessage('Error', 'That book no longer exists.');
            Router.go('/books');
            return;
        }

        const ctx = { book: book, chapters: [], shownChapters: [], chapterById: {}, res: null };
        let items = [];
        let current = null;         //  the item whose notes are shown
        let chapterValue = '';      //  the chapter picked for the notes ('' = All Chapters)
        let editing = false;        //  the note is open for editing
        let reverting = false;      //  a selection change made by this code, not the user

        const grid = new AGGrid('es-grid', cfg.columns, cfg.idKey);
        grid.show();
        const picker = $$('es-chapter');
        const note = $$('es-note');

        //  ------------------------------------------------------------------------------
        //  Loading

        async function load(selectId) {
            const res = await Server.call(cfg.ws, 'list', { bookId: book.bookId });
            if (!res._Success)
                return;
            ctx.res = res;
            ctx.chapters = res.chapters;
            BookLion.syncChapterLimit(ctx.chapters);
            ctx.shownChapters = ctx.chapters.filter(c => BookLion.withinLimit(c));
            ctx.chapterById = {};
            for (const c of ctx.chapters)
                ctx.chapterById[c.chapterId] = c;

            items = res[cfg.listKey];
            if (cfg.decorate)
                items.forEach(cfg.decorate);
            const shown = items.filter(i => BookLion.withinLimit(i));

            picker.clear();
            picker.add('', 'All Chapters');
            for (const c of ctx.shownChapters)
                picker.add(String(c.chapterId), c.label);
            if (!ctx.shownChapters.find(c => String(c.chapterId) === chapterValue))
                chapterValue = '';
            picker.setValue(chapterValue);

            reverting = true;
            grid.clear();
            grid.addRecords(shown);
            const sel = selectId ? shown.find(i => i[cfg.idKey] === selectId) : null;
            if (sel)
                grid.selectId(sel[cfg.idKey]);
            reverting = false;

            const limit = BookLion.chapterLimit();
            const hidden = items.length - shown.length;
            $$('es-limit-note').setValue(limit && hidden ?
                hidden + ' ' + (hidden === 1 ? cfg.noun : cfg.plural) + ' first appearing after ' + limit.label +
                (hidden === 1 ? ' is' : ' are') + ' not shown (see the chapter limit on Book Main).' : '');

            showItem(sel || null);
        }

        //  ------------------------------------------------------------------------------
        //  The notes

        function chapterId() {
            return Number(chapterValue) || 0;
        }

        function noteText(item) {
            if (!item)
                return cfg.instructions;
            const cid = chapterId();
            if (!cid) {
                const parts = item.notes.filter(n => BookLion.withinLimit(n)).map(n => n.note);
                return parts.length ? parts.join('\n\n') : cfg.instructions;
            }
            const n = item.notes.find(x => x.chapterId === cid);
            return n ? n.note : '';
        }

        function showItem(item) {
            current = item;
            editing = false;
            BookLion.setDirty(false);
            note.setValue(noteText(item));
            note.readOnly();
            if (cfg.showDetail)
                cfg.showDetail(item, ctx);
            showButtons();
        }

        function showButtons() {
            const dirty = BookLion.isDirty();
            if (current)
                DOMUtils.show('es-note-tools');
            else
                DOMUtils.hide('es-note-tools');
            $$('es-note-edit').show(!!current && !editing);
            $$('es-note-save').show(editing && dirty);
            $$('es-note-undo').show(editing && dirty);
        }

        /**
         * Run onYes unless the user wants to keep an edited note; otherwise run onNo.
         */
        function askLeave(onYes, onNo) {
            if (!editing || !BookLion.isDirty()) {
                onYes();
                return;
            }
            Utils.yesNo('Confirm', 'Summary changed.  Do you want to leave without saving?', onYes, onNo);
        }

        function goChapter(value) {
            if (value === chapterValue) {
                picker.setValue(value);
                return;
            }
            askLeave(function () {
                chapterValue = value;
                picker.setValue(value);
                showItem(current);
            }, function () {
                picker.setValue(chapterValue);
            });
        }

        picker.onChange(function () {
            goChapter(picker.getValue());
        });

        function chapterValues() {
            return [''].concat(ctx.shownChapters.map(c => String(c.chapterId)));
        }

        $$('es-prev').onclick(function () {
            const vals = chapterValues();
            const i = vals.indexOf(chapterValue);
            if (i > 0)
                goChapter(vals[i - 1]);
        });

        $$('es-next').onclick(function () {
            const vals = chapterValues();
            const i = vals.indexOf(chapterValue);
            if (i < vals.length - 1)
                goChapter(vals[i + 1]);
        });

        $$('es-note-edit').onclick(function () {
            if (!current || BookLion.notForGuest())
                return;
            const cid = chapterId();
            if (!cid) {
                Utils.showMessage('Information', capitalize(cfg.noun) + ' log cannot be edited when All Chapters is selected.  You must first select the chapter the log is to be associated with.');
                return;
            }
            if (ctx.chapterById[cid].seqno < current.seqno) {
                Utils.showMessage('Information', 'You can\'t add a ' + cfg.noun + ' log prior to when the ' + cfg.noun + ' was introduced.  You can edit the ' +
                    cfg.noun + ' to change when they were introduced.');
                return;
            }
            editing = true;
            note.setValue(noteText(current));
            note.readWrite();
            note.focus();
            showButtons();
        });

        note.onCChange(function () {
            if (editing && !BookLion.isDirty()) {
                BookLion.setDirty(true);
                showButtons();
            }
        });

        $$('es-note-save').onclick(async function () {
            const cid = chapterId();
            if (!current || !cid)
                return;
            const data = { chapterId: cid, note: note.getValue() };
            data[cfg.idKey] = current[cfg.idKey];
            const res = await Server.call(cfg.ws, 'saveNote', data);
            if (!res._Success)
                return;
            const i = current.notes.findIndex(n => n.chapterId === cid);
            if (res.note) {
                const n = { chapterId: cid, seqno: ctx.chapterById[cid].seqno, note: res.note };
                if (i >= 0)
                    current.notes[i] = n;
                else {
                    current.notes.push(n);
                    current.notes.sort((a, b) => a.seqno - b.seqno);
                }
            } else if (i >= 0)
                current.notes.splice(i, 1);
            showItem(current);
            Utils.toast.success(cfg.savedMsg);
        });

        $$('es-note-undo').onclick(function () {
            showItem(current);
        });

        //  Changing the selection with an edited note asks first, as the GWT screens did.
        grid.setOnSelectionChanged(function (rows) {
            if (reverting)
                return;
            const next = rows && rows.length === 1 ? rows[0] : null;
            if ((next ? next[cfg.idKey] : 0) === (current ? current[cfg.idKey] : 0))
                return;
            const prev = current;
            askLeave(function () {
                showItem(next);
            }, function () {
                reverting = true;
                if (prev)
                    grid.selectId(prev[cfg.idKey]);
                else
                    grid.deselectAll();
                reverting = false;
            });
        });

        //  ------------------------------------------------------------------------------
        //  Add / edit / delete

        async function unlessDirty(fun) {
            if (!await BookLion.leaveOk())
                return;
            if (editing)
                showItem(current);
            fun();
        }

        $$('es-add').onclick(function () {
            unlessDirty(async function () {
                if (BookLion.notForGuest())
                    return;
                const id = await cfg.edit(null, ctx);
                if (id)
                    load(id);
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
            const id = await cfg.edit(row, ctx);
            if (id)
                load(id);
        }

        $$('es-edit').onclick(function () {
            unlessDirty(editSelected);
        });

        grid.setOnRowDoubleClicked(function () {
            unlessDirty(editSelected);
        });

        $$('es-delete').onclick(function () {
            unlessDirty(function () {
                if (BookLion.notForGuest())
                    return;
                const row = grid.getSelectedRow();
                if (!row) {
                    Utils.showMessage('Information', 'The record to be deleted must be selected first.');
                    return;
                }
                let msg = 'Are you sure you want to delete the selected ' + cfg.noun + '?';
                const n = row.notes.length;
                if (n)
                    msg += '  Its ' + (n === 1 ? 'note' : n + ' notes') + ' will be deleted too.';
                Utils.yesNo('Confirm', msg, async function () {
                    const data = {};
                    data[cfg.idKey] = row[cfg.idKey];
                    const res = await Server.call(cfg.ws, 'delete', data);
                    if (res._Success)
                        load();
                });
            });
        });

        await load();
    }

    return {
        run: run,
        popup: popup,
        fillChapters: fillChapters
    };
})();
