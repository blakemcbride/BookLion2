/* global $$, Server, Utils, Router, BookLion */

'use strict';

(async function () {

    const WS = 'services/Account';

    //  The menu hides this screen from guests; this covers a typed or bookmarked link.
    if (BookLion.notForGuest()) {
        Router.replace('/books');
        return;
    }

    //  The form exists only so the browser handles the password field properly; it must
    //  never submit (an inline onsubmit= would be blocked by the Content-Security-Policy).
    document.getElementById('el-form').addEventListener('submit', e => e.preventDefault());

    async function load() {
        const res = await Server.call(WS, 'getEmail');
        if (res._Success)
            $$('el-old-email').setValue(res.email);
        $$('el-old-password').clear();
        $$('el-new-email1').clear();
        $$('el-new-email2').clear();
    }

    $$('el-save').onclick(async function () {
        if ($$('el-old-password').isError('Old Password'))
            return;
        if ($$('el-new-email1').isError('New Email / Login'))
            return;
        if ($$('el-new-email2').isError('New Email / Login (re-enter)'))
            return;
        const email1 = $$('el-new-email1').getValue().trim();
        const email2 = $$('el-new-email2').getValue().trim();
        if (!email1.includes('@')) {
            Utils.showMessage('Error', 'Invalid email address.');
            return;
        }
        if (email1.toLowerCase() !== email2.toLowerCase()) {
            Utils.showMessage('Error', 'New email addresses must match.');
            return;
        }
        const res = await Server.call(WS, 'saveNewEmail', {
            oldPassword: $$('el-old-password').getValue(),
            newEmail: email1
        });
        if (res._Success) {
            await Utils.showMessage('Email / Login', 'An email has been sent to your new email address with a new password.  You can change your password once you login in.');
            load();
        }
    });

    load();

})();
