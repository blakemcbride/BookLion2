/* global $$, Server, Utils, Router, BookLion, EntityScreen */

'use strict';

(async function () {

    const WS = 'services/Genres';

    BookLion.clearBook();

    if (!BookLion.isAdmin()) {
        Utils.showMessage('Error', 'Only an administrator can use this screen.');
        Router.replace('/books');
        return;
    }

    const list = $$('ag-list');
    let genres = [];            //  the tree from Genres.tree, flattened depth first

    //  The tree is shown indented, as the book popup's genre picker shows it.
    async function load(selectId) {
        const res = await Server.call(WS, 'tree');
        if (!res._Success)
            return;
        genres = res.genres;
        list.clear();
        for (const g of genres)
            list.add(String(g.genreId), ' '.repeat(g.depth * 6) + g.name, g);
        if (selectId) {
            const idx = genres.findIndex(g => g.genreId === selectId);
            if (idx >= 0)
                list.selectIndex(idx);
        }
    }

    function selected() {
        return list.selectedIndex() < 0 ? null : list.getData();
    }

    //  The Add / Rename popup
    let mode = null;            //  {parent} to add, {genre} to rename

    const openPopup = EntityScreen.popup({
        id: 'gp-popup',
        focus: 'gp-name',
        ok: 'gp-ok',
        cancel: 'gp-cancel',
        enter: ['gp-name'],
        save: async function () {
            if ($$('gp-name').isError('Genre'))
                return null;
            const name = $$('gp-name').getValue().trim();
            if (mode.genre) {
                const res = await Server.call(WS, 'rename', { genreId: mode.genre.genreId, name: name });
                return res._Success ? mode.genre.genreId : null;
            }
            const res = await Server.call(WS, 'add', { name: name, parentId: mode.parent ? mode.parent.genreId : 0 });
            return res._Success ? res.genreId : null;
        }
    });

    async function openGenre(m) {
        mode = m;
        $$('gp-title').setValue(m.genre ? 'Edit Genre' : 'Add Genre');
        $$('gp-under').setValue(m.genre ? '' : (m.parent ? 'Under ' + m.parent.name : 'At the top level'));
        $$('gp-name').setValue(m.genre ? m.genre.name : '');
        const id = await openPopup();
        if (id)
            load(id);
    }

    $$('ag-add-top').onclick(function () {
        openGenre({ parent: null });
    });

    $$('ag-add-sub').onclick(function () {
        const g = selected();
        if (!g)
            Utils.showMessage('Error', 'You must select a genre before you can add under it.');
        else
            openGenre({ parent: g });
    });

    $$('ag-rename').onclick(function () {
        const g = selected();
        if (!g)
            Utils.showMessage('Error', 'You must select a genre before you can rename it.');
        else
            openGenre({ genre: g });
    });

    list.onDblClick(function () {
        const g = selected();
        if (g)
            openGenre({ genre: g });
    });

    $$('ag-remove').onclick(function () {
        const g = selected();
        if (!g) {
            Utils.showMessage('Error', 'You must select a genre before you can remove it.');
            return;
        }
        Utils.yesNo('Confirm', 'Are you sure you want to delete ' + g.name + '?', async function () {
            const res = await Server.call(WS, 'remove', { genreId: g.genreId });
            if (res._Success)
                load(g.parentId || null);
        });
    });

    load();

})();
