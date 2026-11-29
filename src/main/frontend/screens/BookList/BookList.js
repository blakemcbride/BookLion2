/* global $$, Server, Utils, Router, AGGrid, BookLion, BookEdit */

'use strict';

(async function () {

    const WS = 'services/Books';

    //  The book list is outside any book.
    BookLion.clearBook();

    //  Page, search and sort survive going into a book and coming back.
    const state = Object.assign({ page: 0, title: '', sort: 'title', asc: true }, Utils.getData('bookList') || {});

    //  Grid field -> server sort key
    const SORT_KEYS = { title: 'title', authors: 'author', genre: 'genre' };

    const grid = new AGGrid('bl-grid', [
        { headerName: 'Title', field: 'title', width: 400 },
        { headerName: 'Author(s)', field: 'authors', width: 280 },
        { headerName: 'Genre', field: 'genre', width: 200 }
    ], 'bookId');
    grid.multiSelect();
    grid.show();

    grid.setServerSort(function (field) {
        const key = SORT_KEYS[field];
        if (!key)
            return;
        if (state.sort === key)
            state.asc = !state.asc;
        else {
            state.sort = key;
            state.asc = true;
        }
        state.page = 0;
        load();
    });

    grid.setOnRowDoubleClicked(function () {
        enterBook();
    });

    async function load() {
        Utils.saveData('bookList', state);
        const res = await Server.call(WS, 'list', state);
        if (!res._Success)
            return;
        state.page = res.page;
        Utils.saveData('bookList', state);
        grid.clear();
        grid.addRecords(res.books);
        const field = Object.keys(SORT_KEYS).find(f => SORT_KEYS[f] === state.sort);
        grid.setSortIndicators([{ field: field, asc: state.asc }]);

        const pages = Math.max(1, Math.ceil(res.total / res.pageSize));
        let info = 'Page ' + (res.page + 1) + ' of ' + pages + '   (' + res.total + (res.total === 1 ? ' book' : ' books');
        if (state.title)
            info += ' starting with "' + state.title + '"';
        $$('bl-page-info').setValue(info + ')');
        $$('bl-prev').enable(res.page > 0);
        $$('bl-next').enable(res.page + 1 < pages);
    }

    function enterBook() {
        const rows = grid.getSelectedRows();
        if (rows.length < 1)
            Utils.showMessage('Error', 'The book to be entered must be selected in the list above first.');
        else if (rows.length > 1)
            Utils.showMessage('Error', 'Only one book may be entered at a time.  Please select only one book above.');
        else {
            BookLion.setBook(rows[0].bookId, rows[0].title);
            Router.go('/book/' + rows[0].bookId);
        }
    }

    $$('bl-enter').onclick(enterBook);

    $$('bl-add').onclick(async function () {
        if (BookLion.notForGuest())
            return;
        const bookId = await BookEdit.open(null);
        if (bookId)
            load();
    });

    $$('bl-delete').onclick(function () {
        if (BookLion.notForGuest())
            return;
        const rows = grid.getSelectedRows();
        if (rows.length < 1) {
            Utils.showMessage('Error', 'The book to be deleted must be selected first.');
            return;
        }
        Utils.yesNo('Confirm', 'Are you sure you want to delete the selected book' + (rows.length > 1 ? 's?' : '?'), async function () {
            const res = await Server.call(WS, 'delete', { bookIds: rows.map(r => r.bookId) });
            if (res._Success)
                load();
        });
    });

    function search() {
        state.title = $$('bl-search').getValue().trim();
        state.page = 0;
        load();
    }

    $$('bl-search-btn').onclick(search);
    $$('bl-search').onEnter(search);

    $$('bl-show-all').onclick(function () {
        $$('bl-search').clear();
        state.title = '';
        state.page = 0;
        load();
    });

    $$('bl-prev').onclick(function () {
        state.page--;
        load();
    });

    $$('bl-next').onclick(function () {
        state.page++;
        load();
    });

    $$('bl-search').setValue(state.title);
    await Utils.loadPageFragment('screens/BookEdit/BookEdit', 'book-edit-host');
    load();

})();
