/* global $$, Server, EntityScreen */

'use strict';

/*
 * The Add / Edit Chapter popup on a phone.  A screen loads this fragment with
 * Utils.loadPageFragment('mobile/ChapterEdit/ChapterEdit', placeholderId) and calls ChapterEdit.open.
 */
(function () {

    const WS = 'services/Chapters';

    let bookId = 0;
    let editingId = 0;      //  0 when adding

    const openPopup = EntityScreen.popup({
        id: 'ch-popup',
        focus: 'ch-designation',
        ok: 'ch-ok',
        cancel: 'ch-cancel',
        enter: ['ch-designation', 'ch-name'],
        save: async function () {
            if ($$('ch-designation').isError('Chapter Designation'))
                return null;
            const data = {
                designation: $$('ch-designation').getValue().trim(),
                name: $$('ch-name').getValue().trim()
            };
            let res;
            if (editingId) {
                data.chapterId = editingId;
                res = await Server.call(WS, 'update', data);
            } else {
                data.bookId = bookId;
                res = await Server.call(WS, 'add', data);
            }
            return res._Success ? (editingId || res.chapterId) : null;
        }
    });

    window.ChapterEdit = {

        /**
         * @param {number} book the book's id
         * @param {object|null} chapter the chapter to edit, or null to add one
         * @returns {Promise<number|null>} the saved chapter's id, or null when cancelled
         */
        open(book, chapter) {
            bookId = book;
            editingId = chapter ? chapter.chapterId : 0;
            $$('ch-popup-title').setValue(chapter ? 'Edit Chapter' : 'Add Chapter');
            $$('ch-designation').setValue(chapter ? chapter.designation : '');
            $$('ch-name').setValue(chapter ? chapter.name : '');
            return openPopup();
        }
    };

})();
