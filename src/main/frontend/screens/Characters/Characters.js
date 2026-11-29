/* global $$, Server, EntityScreen, BookLion */

'use strict';

(function () {

    const WS = 'services/Characters';
    const TEXT_FIELDS = ['fname', 'lname', 'suffix', 'nickname', 'affiliation', 'occupation', 'relationship'];

    /** The list's name: "Last, First Suffix (Nickname)", as in GWT. */
    function listName(c) {
        let name = c.lname || '';
        if (c.fname)
            name = name ? name + ', ' + c.fname : c.fname;
        if (c.suffix && name)
            name += ' ' + c.suffix;
        if (c.nickname)
            name = name ? name + ' (' + c.nickname + ')' : c.nickname;
        return name;
    }

    let editingId = 0;
    let editCtx = null;

    const openPopup = EntityScreen.popup({
        id: 'cp-popup',
        focus: 'cp-fname',
        ok: 'cp-ok',
        cancel: 'cp-cancel',
        enter: TEXT_FIELDS.map(f => 'cp-' + f),
        save: async function () {
            const data = {
                bookId: editCtx.book.bookId,
                gender: $$('cp-gender').getValue(),
                relevance: $$('cp-relevance').getValue(),
                chapterId: Number($$('cp-chapter').getValue()) || 0,
                speciesId: Number($$('cp-species').getValue()) || 0
            };
            for (const f of TEXT_FIELDS)
                data[f] = $$('cp-' + f).getValue().trim();
            if (editingId) {
                data.characterId = editingId;
                const res = await Server.call(WS, 'update', data);
                return res._Success ? editingId : null;
            }
            const res = await Server.call(WS, 'add', data);
            return res._Success ? res.characterId : null;
        }
    });

    function edit(c, ctx) {
        editingId = c ? c.characterId : 0;
        editCtx = ctx;
        $$('cp-title').setValue(c ? 'Edit Character' : 'New Character');
        for (const f of TEXT_FIELDS)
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
        return openPopup();
    }

    /** The detail above the notes: "First Last Suffix (Nickname) (Species) [first appeared in X]", then the other fields. */
    function showDetail(c, ctx) {
        let line = '';
        if (c) {
            line = [c.fname, c.lname, c.suffix].filter(s => s).join(' ');
            if (c.nickname)
                line += ' (' + c.nickname + ')';
            if (c.species && c.species !== 'Human')
                line += ' (' + c.species + ')';
            const first = ctx.chapterById[c.chapterId];
            line += ' [first appeared in ' + (first ? first.designation : '?') + ']';
        }
        $$('cd-name').setValue(line.trim());
        $$('cd-relationship').setValue(c ? c.relationship : '');
        $$('cd-affiliation').setValue(c ? c.affiliation : '');
        $$('cd-occupation').setValue(c ? c.occupation : '');
    }

    EntityScreen.run({
        ws: WS,
        listKey: 'characters',
        idKey: 'characterId',
        noun: 'character',
        plural: 'characters',
        columns: [
            { headerName: 'Name', field: 'name', width: 300, sortable: true },
            { headerName: 'Significance', field: 'significance', width: 110, sortable: true },
            { headerName: 'Species', field: 'speciesShown', width: 110, sortable: true }
        ],
        decorate: function (c) {
            c.name = listName(c);
            c.significance = c.relevance === 'P' ? 'Primary' : (c.relevance === 'S' ? 'Secondary' : '_');
            c.speciesShown = c.species && c.species.toLowerCase() !== 'human' ? c.species : '';
        },
        instructions: 'INSTRUCTIONS\n\n' +
            'Use the area in this gray box to specify things you know about the character.  Events that occur to the character during the course of the book ' +
            'should not be recorded here, the chapter logs are for that purpose.\n\n' +
            'For example, you could record things like John is tall, or friendly, or John has a scar on his left shoulder.  You would not typically include events that transpire ' +
            'to John over the course of a chapter.\n\n' +
            'To add to this area, use the chapter selector above to select the chapter that you found the information in, and then click on Edit.',
        savedMsg: 'Summary updated.',
        edit: edit,
        showDetail: showDetail
    });

})();
