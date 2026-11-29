/* global $$, Server, EntityScreen */

'use strict';

(function () {

    const WS = 'services/Species';

    let editingId = 0;
    let editCtx = null;

    const openPopup = EntityScreen.popup({
        id: 'sp-popup',
        focus: 'sp-name',
        ok: 'sp-ok',
        cancel: 'sp-cancel',
        enter: ['sp-name'],
        save: async function () {
            if ($$('sp-name').isError('Species Name'))
                return null;
            const data = {
                bookId: editCtx.book.bookId,
                name: $$('sp-name').getValue().trim(),
                chapterId: Number($$('sp-chapter').getValue()) || 0
            };
            if (editingId) {
                data.speciesId = editingId;
                const res = await Server.call(WS, 'update', data);
                return res._Success ? editingId : null;
            }
            const res = await Server.call(WS, 'add', data);
            return res._Success ? res.speciesId : null;
        }
    });

    EntityScreen.run({
        ws: WS,
        listKey: 'species',
        idKey: 'speciesId',
        noun: 'species',
        plural: 'species',
        columns: [
            { headerName: 'Species', field: 'name', width: 400, sortable: true }
        ],
        instructions: 'INSTRUCTIONS\n\n' +
            'Use the area in this gray box to specify things you know about the species.  Events that occur to the species during the course of the book ' +
            'should not be recorded here, the chapter logs are for that purpose.\n\n' +
            'For example, you could record things like Elves are fast, or Orcs are large and slow.  You would not typically include events that transpire ' +
            'to a species over the course of a chapter.\n\n' +
            'To add to this area, use the chapter selector above to select the chapter that you found the information in, and then click on Edit.',
        savedMsg: 'Data updated.',
        edit: function (s, ctx) {
            editingId = s ? s.speciesId : 0;
            editCtx = ctx;
            $$('sp-title').setValue(s ? 'Edit Species' : 'New Species');
            $$('sp-name').setValue(s ? s.name : '');
            EntityScreen.fillChapters('sp-chapter', ctx, s ? s.chapterId : 0);
            return openPopup();
        }
    });

})();
