/* global $$, Server, Utils, Router, DOMUtils, BookLion, BookEdit, Mobile */

'use strict';

/*
 * The book list on a phone: search, sort, 50 books a page.  Tapping a book goes into it.
 */
(async function () {

    const WS = 'services/Books';

    //  The book list is outside any book.
    BookLion.clearBook();

    //  Page, search and sort survive going into a book and coming back.  The phone sorts A to Z only.
    const state = Object.assign({ page: 0, title: '', sort: 'title', asc: true }, Utils.getData('bookList') || {});
    state.asc = true;

    const sort = $$('bl-sort');
    sort.add('title', 'Title');
    sort.add('author', 'Author');
    sort.add('genre', 'Genre');
    sort.setValue(state.sort);

    async function load(toTop) {
        Utils.saveData('bookList', state);
        const res = await Server.call(WS, 'list', state);
        if (!res._Success)
            return;
        state.page = res.page;
        Utils.saveData('bookList', state);

        Mobile.list('bl-list', res.books,
            b => ({ title: b.title, sub: [b.authors, b.genre].filter(s => s).join(' · ') }),
            function (b) {
                BookLion.setBook(b.bookId, b.title);
                Router.go('/book/' + b.bookId);
            },
            state.title ? 'No book titles start with "' + state.title + '".' : 'There are no books yet.');

        const pages = Math.max(1, Math.ceil(res.total / res.pageSize));
        let count = res.total + (res.total === 1 ? ' book' : ' books');
        if (state.title)
            count += ' starting with "' + state.title + '"';
        $$('bl-count').setValue(count);
        $$('bl-page-info').setValue('Page ' + (res.page + 1) + ' of ' + pages);
        $$('bl-prev').enable(res.page > 0);
        $$('bl-next').enable(res.page + 1 < pages);
        if (pages > 1)
            DOMUtils.show('bl-pager');
        else
            DOMUtils.hide('bl-pager');
        if (toTop)
            window.scrollTo(0, 0);
    }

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

    sort.onChange(function () {
        state.sort = sort.getValue();
        state.page = 0;
        load();
    });

    $$('bl-prev').onclick(function () {
        state.page--;
        load(true);
    });

    $$('bl-next').onclick(function () {
        state.page++;
        load(true);
    });

    //  A new book is opened right away, ready for its chapters.
    $$('bl-add').onclick(async function () {
        if (BookLion.notForGuest())
            return;
        await window.BookEditReady;
        const bookId = await BookEdit.open(null);
        if (bookId)
            Router.go('/book/' + bookId);
    });

    $$('bl-search').setValue(state.title);
    await Utils.loadPageFragment('mobile/BookEdit/BookEdit', 'book-edit-host');
    load();

})();
