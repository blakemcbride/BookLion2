/* global $$, Server, Utils, AGGrid, BookLion */

'use strict';

/**
 * The Add / Edit Book popup and its author picker.  A screen loads this fragment with
 * <code>Utils.loadPageFragment('screens/BookEdit/BookEdit', placeholderId)</code> and then calls
 * <code>BookEdit.open(book)</code>.
 */
(function () {

    const WS = 'services/Books';
    const AUTHORS = 'services/Authors';

    //  The selected authors, 1 to 3 ([0] is unused).  The names are shown read-only.
    const authors = [null, { id: 0, name: '' }, { id: 0, name: '' }, { id: 0, name: '' }];

    let editingBookId = 0;      //  0 when adding
    let bookDone = null;        //  resolves BookEdit.open
    let pickDone = null;        //  resolves pickAuthor
    let pickGrid = null;
    let authorEditDone = null;  //  resolves editAuthor
    let editingAuthorId = 0;    //  0 when adding

    //  ----------------------------------------------------------------------------------
    //  Genres: an indented drop-down in place of the GWT genre tree.

    const ready = (async function () {
        const res = await Server.call('services/Genres', 'tree');
        const dd = $$('be-genre');
        dd.clear();
        dd.add('', '(select)');
        if (res._Success)
            for (const g of res.genres)
                dd.add(String(g.genreId), ' '.repeat(g.depth * 4) + g.name);
    })();

    //  ----------------------------------------------------------------------------------
    //  The book popup

    for (let n = 1; n <= 3; n++)
        $$('be-author' + n).readOnly();

    function setAuthor(n, id, name) {
        authors[n] = { id: id || 0, name: name || '' };
        $$('be-author' + n).setValue(authors[n].name);
    }

    window.BookEdit = {

        /**
         * Open the popup.
         *
         * @param {object|null} book the result of Books.get to edit, or null to add a book
         * @returns {Promise<number|null>} the book's id once saved, or null if cancelled
         */
        async open(book) {
            await ready;
            editingBookId = book ? book.bookId : 0;
            $$('be-title').setValue(book ? 'Edit Book' : 'Add Book');
            $$('be-book-title').setValue(book ? book.title : '');
            $$('be-genre').setValue(book ? String(book.genreId) : '');
            for (let n = 1; n <= 3; n++)
                setAuthor(n, book ? book['author' + n + 'Id'] : 0, book ? book['author' + n] : '');
            $$('be-year').setValue(book ? book.yearPublished : 0);
            $$('be-description').setValue(book ? book.description : '');
            Utils.popup_open('be-popup', 'be-book-title');
            return new Promise(function (resolve) {
                bookDone = resolve;
            });
        }
    };

    function finishBook(result) {
        Utils.popup_close('be-popup');
        const done = bookDone;
        bookDone = null;
        if (done)
            done(result);
    }

    $$('be-ok').onclick(async function () {
        if ($$('be-book-title').isError('Book Title'))
            return;
        if ($$('be-genre').isError('Genre'))
            return;
        if (!authors[1].id) {
            Utils.showMessage('Error', 'Please select Author 1.');
            return;
        }
        if ($$('be-year').isError('Year Published'))
            return;
        const data = {
            title: $$('be-book-title').getValue().trim(),
            genreId: Number($$('be-genre').getValue()),
            author1Id: authors[1].id,
            author2Id: authors[2].id,
            author3Id: authors[3].id,
            yearPublished: $$('be-year').getValue() || 0,
            description: $$('be-description').getValue()
        };
        let res;
        if (editingBookId) {
            data.bookId = editingBookId;
            res = await Server.call(WS, 'update', data);
        } else
            res = await Server.call(WS, 'add', data);
        if (res._Success)
            finishBook(editingBookId || res.bookId);
    });

    $$('be-cancel').onclick(function () {
        finishBook(null);
    });

    for (let n = 1; n <= 3; n++)
        $$('be-select' + n).onclick(async function () {
            const a = await pickAuthor();
            if (a)
                setAuthor(n, a.authorId, a.name);
        });

    for (let n = 2; n <= 3; n++)
        $$('be-erase' + n).onclick(function () {
            setAuthor(n, 0, '');
        });

    //  ----------------------------------------------------------------------------------
    //  The author picker

    /**
     * @returns {Promise<object|null>} the chosen author {authorId, lname, fname, name}, or null
     */
    function pickAuthor() {
        Utils.popup_open('as-popup', 'as-lname');
        //  The one column fills the grid, whatever its width (the phone's picker is narrower).
        pickGrid = new AGGrid('as-grid', [{ headerName: 'Name', field: 'name', flex: 1 }], 'authorId');
        pickGrid.show();
        pickGrid.setOnRowDoubleClicked(function () {
            const row = pickGrid.getSelectedRow();
            if (row)
                finishPick(row);
        });
        searchAuthors();
        return new Promise(function (resolve) {
            pickDone = resolve;
        });
    }

    async function searchAuthors(selectId) {
        const res = await Server.call(AUTHORS, 'search', { lname: $$('as-lname').getValue().trim() });
        if (!res._Success || !pickGrid)
            return;
        pickGrid.clear();
        pickGrid.addRecords(res.authors);
        if (selectId)
            pickGrid.selectId(selectId);
        $$('as-more').setValue(res.more ? 'Only the first 30 matches are shown.  Type more of the last name to narrow the list.' : '');
    }

    function finishPick(result) {
        Utils.popup_close('as-popup');
        pickGrid = null;
        const done = pickDone;
        pickDone = null;
        if (done)
            done(result);
    }

    function selectedAuthor(what) {
        const row = pickGrid ? pickGrid.getSelectedRow() : null;
        if (!row)
            Utils.showMessage('Error', 'The record to be ' + what + ' must be selected first.');
        return row;
    }

    $$('as-search').onclick(function () {
        searchAuthors();
    });

    $$('as-lname').onEnter(function () {
        searchAuthors();
    });

    $$('as-select').onclick(function () {
        const row = selectedAuthor('used');
        if (row)
            finishPick(row);
    });

    $$('as-new').onclick(async function () {
        const a = await editAuthor(null);
        if (a) {
            $$('as-lname').setValue(a.lname);
            searchAuthors(a.authorId);
        }
    });

    $$('as-edit').onclick(async function () {
        const row = selectedAuthor('edited');
        if (!row)
            return;
        const a = await editAuthor(row);
        if (a) {
            for (let n = 1; n <= 3; n++)
                if (authors[n].id === a.authorId)
                    setAuthor(n, a.authorId, a.name);
            searchAuthors(a.authorId);
        }
    });

    $$('as-delete').onclick(function () {
        const row = selectedAuthor('deleted');
        if (!row)
            return;
        Utils.yesNo('Confirm', 'Are you sure you want to delete the selected author?', async function () {
            const res = await Server.call(AUTHORS, 'delete', { authorId: row.authorId });
            if (res._Success) {
                for (let n = 1; n <= 3; n++)
                    if (authors[n].id === row.authorId)
                        setAuthor(n, 0, '');
                searchAuthors();
            }
        });
    });

    $$('as-cancel').onclick(function () {
        finishPick(null);
    });

    //  ----------------------------------------------------------------------------------
    //  Add / edit one author

    /**
     * @param {object|null} row the author to edit, or null to add one
     * @returns {Promise<object|null>} the saved author {authorId, lname, name}, or null
     */
    function editAuthor(row) {
        editingAuthorId = row ? row.authorId : 0;
        $$('ae-title').setValue(row ? 'Edit Author' : 'Add New Author');
        $$('ae-lname').setValue(row ? row.lname : $$('as-lname').getValue().trim());
        $$('ae-fname').setValue(row ? row.fname : '');
        Utils.popup_open('ae-popup', 'ae-lname');
        return new Promise(function (resolve) {
            authorEditDone = resolve;
        });
    }

    function finishAuthorEdit(result) {
        Utils.popup_close('ae-popup');
        const done = authorEditDone;
        authorEditDone = null;
        if (done)
            done(result);
    }

    async function saveAuthor() {
        if ($$('ae-lname').isError('Last (or only) Name'))
            return;
        const data = {
            lname: $$('ae-lname').getValue().trim(),
            fname: $$('ae-fname').getValue().trim()
        };
        let res;
        if (editingAuthorId) {
            data.authorId = editingAuthorId;
            res = await Server.call(AUTHORS, 'update', data);
        } else
            res = await Server.call(AUTHORS, 'add', data);
        if (res._Success)
            finishAuthorEdit({ authorId: editingAuthorId || res.authorId, lname: data.lname, name: res.name });
    }

    $$('ae-ok').onclick(saveAuthor);
    $$('ae-fname').onEnter(saveAuthor);

    $$('ae-cancel').onclick(function () {
        finishAuthorEdit(null);
    });

})();
