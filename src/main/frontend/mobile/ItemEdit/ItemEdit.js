/* global $$, Server, EntityScreen, BookLion */

'use strict';

/*
 * The add / edit popups for characters, locations and species on a phone.  A screen loads this
 * fragment with Utils.loadPageFragment('mobile/ItemEdit/ItemEdit', placeholderId) and calls
 * ItemEdit.open.  The fields, defaults and server calls are those of the computer screens
 * (screens/Characters, Locations, Species).
 */
(function () {

    const CHARACTER_TEXT = ['fname', 'lname', 'suffix', 'nickname', 'affiliation', 'occupation', 'relationship'];

    let editingId = 0;      //  0 when adding
    let ctx = null;         //  Mobile.loadItems's result

    //  ----------------------------------------------------------------------------------
    //  Characters

    const openCharacter = EntityScreen.popup({
        id: 'cp-popup',
        focus: 'cp-fname',
        ok: 'cp-ok',
        cancel: 'cp-cancel',
        enter: CHARACTER_TEXT.map(f => 'cp-' + f),
        save: async function () {
            const data = {
                bookId: ctx.book.bookId,
                gender: $$('cp-gender').getValue(),
                relevance: $$('cp-relevance').getValue(),
                chapterId: Number($$('cp-chapter').getValue()) || 0,
                speciesId: Number($$('cp-species').getValue()) || 0
            };
            for (const f of CHARACTER_TEXT)
                data[f] = $$('cp-' + f).getValue().trim();
            if (editingId) {
                data.characterId = editingId;
                const res = await Server.call('services/Characters', 'update', data);
                return res._Success ? editingId : null;
            }
            const res = await Server.call('services/Characters', 'add', data);
            return res._Success ? res.characterId : null;
        }
    });

    function editCharacter(c) {
        $$('cp-title').setValue(c ? 'Edit Character' : 'New Character');
        for (const f of CHARACTER_TEXT)
            $$('cp-' + f).setValue(c ? c[f] : '');
        $$('cp-gender').setValue(c ? c.gender : 'U');
        $$('cp-relevance').setValue(c ? c.relevance : 'U');
        EntityScreen.fillChapters('cp-chapter', ctx, c ? c.chapterId : 0);

        //  The species the limit allows.  A new character defaults to Human (or the only species), as in GWT.
        const species = ctx.res.species.filter(s => BookLion.withinLimit(s));
        const sp = $$('cp-species');
        sp.clear();
        sp.add('', '(select)');
        for (const s of species)
            sp.add(String(s.speciesId), s.name);
        let speciesId = c ? c.speciesId : 0;
        if (!speciesId) {
            const human = species.find(s => s.name === 'Human');
            speciesId = species.length === 1 ? species[0].speciesId : (human ? human.speciesId : 0);
        }
        sp.setValue(species.find(s => s.speciesId === speciesId) ? String(speciesId) : '');
        return openCharacter();
    }

    //  ----------------------------------------------------------------------------------
    //  Locations and species: a name and the chapter first appeared in

    function namedPopup(prefix, ws, label, idKey) {
        return EntityScreen.popup({
            id: prefix + '-popup',
            focus: prefix + '-name',
            ok: prefix + '-ok',
            cancel: prefix + '-cancel',
            enter: [prefix + '-name'],
            save: async function () {
                if ($$(prefix + '-name').isError(label))
                    return null;
                const data = {
                    bookId: ctx.book.bookId,
                    name: $$(prefix + '-name').getValue().trim(),
                    chapterId: Number($$(prefix + '-chapter').getValue()) || 0
                };
                if (editingId) {
                    data[idKey] = editingId;
                    const res = await Server.call(ws, 'update', data);
                    return res._Success ? editingId : null;
                }
                const res = await Server.call(ws, 'add', data);
                return res._Success ? res[idKey] : null;
            }
        });
    }

    const openLocation = namedPopup('lp', 'services/Locations', 'Location Name', 'locationId');
    const openSpecies = namedPopup('sp', 'services/Species', 'Species Name', 'speciesId');

    function editNamed(prefix, noun, open, item) {
        $$(prefix + '-title').setValue((item ? 'Edit ' : 'New ') + noun);
        $$(prefix + '-name').setValue(item ? item.name : '');
        EntityScreen.fillChapters(prefix + '-chapter', ctx, item ? item.chapterId : 0);
        return open();
    }

    window.ItemEdit = {

        /**
         * @param {object} kind Mobile.kind()
         * @param {object|null} item the item to edit, or null to add one
         * @param {object} loaded Mobile.loadItems's result for the item's book
         * @returns {Promise<number|null>} the saved item's id, or null when cancelled
         */
        open(kind, item, loaded) {
            ctx = loaded;
            editingId = item ? item[kind.idKey] : 0;
            if (kind.path === 'characters')
                return editCharacter(item);
            if (kind.path === 'locations')
                return editNamed('lp', 'Location', openLocation, item);
            return editNamed('sp', 'Species', openSpecies, item);
        }
    };

})();
