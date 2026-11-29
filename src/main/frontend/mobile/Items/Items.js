/* global $$, Utils, Router, BookLion, Mobile, ItemEdit */

'use strict';

/*
 * A book's characters, locations or species on a phone, up to the chapter limit, with a name
 * filter.  Tapping one opens it (mobile/Item).
 */
(async function () {

    const kind = Mobile.kind();

    const book = await Mobile.enterBook();
    if (!book)
        return;

    const listPath = '/book/' + book.bookId + '/' + kind.path;
    let ctx = null;

    $$('it-title').setValue(kind.title);
    $$('it-add').setValue('Add ' + kind.Noun);

    $$('it-back').onclick(function () {
        Router.go('/book/' + book.bookId);
    });

    function render() {
        const filter = $$('it-filter').getValue().trim().toLowerCase();
        const items = ctx.shown.filter(i => !filter || (kind.name(i) || '').toLowerCase().includes(filter));
        Mobile.list('it-list', items,
            i => ({ title: kind.name(i), sub: kind.sub(i) }),
            function (i) {
                Router.go(listPath + '/' + i[kind.idKey]);
            },
            filter ? 'No ' + kind.plural + ' match "' + $$('it-filter').getValue().trim() + '".' : 'This book has no ' + kind.plural + ' yet.');
    }

    $$('it-filter').onCChange(function () {
        if (ctx)
            render();
    });

    //  A new item is opened right away, ready for its notes.
    $$('it-add').onclick(async function () {
        if (BookLion.notForGuest() || !ctx)
            return;
        const id = await ItemEdit.open(kind, null, ctx);
        if (id)
            Router.go(listPath + '/' + id);
    });

    await Utils.loadPageFragment('mobile/ItemEdit/ItemEdit', 'item-edit-host');

    ctx = await Mobile.loadItems(kind, book);
    if (!ctx)
        return;
    render();
    $$('it-limit-note').setValue(Mobile.limitNote(ctx.items.length - ctx.shown.length, kind.noun, kind.plural, 'first appearing after'));

})();
