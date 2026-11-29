/* global $$, Server, EntityScreen */

'use strict';

(function () {

    const WS = 'services/Locations';

    let editingId = 0;
    let editCtx = null;

    const openPopup = EntityScreen.popup({
        id: 'lp-popup',
        focus: 'lp-name',
        ok: 'lp-ok',
        cancel: 'lp-cancel',
        enter: ['lp-name'],
        save: async function () {
            if ($$('lp-name').isError('Location Name'))
                return null;
            const data = {
                bookId: editCtx.book.bookId,
                name: $$('lp-name').getValue().trim(),
                chapterId: Number($$('lp-chapter').getValue()) || 0
            };
            if (editingId) {
                data.locationId = editingId;
                const res = await Server.call(WS, 'update', data);
                return res._Success ? editingId : null;
            }
            const res = await Server.call(WS, 'add', data);
            return res._Success ? res.locationId : null;
        }
    });

    EntityScreen.run({
        ws: WS,
        listKey: 'locations',
        idKey: 'locationId',
        noun: 'location',
        plural: 'locations',
        columns: [
            { headerName: 'Location', field: 'name', width: 400, sortable: true }
        ],
        instructions: 'INSTRUCTIONS\n\n' +
            'Use the area in this gray box to specify things you know about the location.  Events that occur at this location ' +
            'should not be recorded here, the chapter logs are for that purpose.\n\n' +
            'For example, you could record qualities of a house, a town, or a planet.  You would not typically include events that transpire ' +
            'at that location over the course of a chapter.\n\n' +
            'To add to this area, use the chapter selector above to select the chapter that you found the information in, and then click on Edit.',
        savedMsg: 'Summary updated.',
        edit: function (l, ctx) {
            editingId = l ? l.locationId : 0;
            editCtx = ctx;
            $$('lp-title').setValue(l ? 'Edit Location' : 'New Location');
            $$('lp-name').setValue(l ? l.name : '');
            EntityScreen.fillChapters('lp-chapter', ctx, l ? l.chapterId : 0);
            return openPopup();
        }
    });

})();
