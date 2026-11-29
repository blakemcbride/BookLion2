/* global $$, Server, Utils, Router, BookLion */

'use strict';

(async function () {

    const WS = 'services/Account';

    //  The menu hides this screen from guests; this covers a typed or bookmarked link.
    if (BookLion.notForGuest()) {
        Router.replace('/books');
        return;
    }

    //  The form exists only so the browser handles the password fields properly; it must
    //  never submit (an inline onsubmit= would be blocked by the Content-Security-Policy).
    document.getElementById('ai-form').addEventListener('submit', e => e.preventDefault());

    function goodPassword(pw) {
        if (pw.length < 7)
            return false;
        return /\p{L}/u.test(pw) && /[^\p{L}]/u.test(pw);
    }

    async function load() {
        const res = await Server.call(WS, 'getUserInfo');
        if (!res._Success)
            return;
        $$('ai-fname').setValue(res.fname);
        $$('ai-lname').setValue(res.lname);
        $$('ai-email').setValue(res.email);
        $$('ai-birth-date').setValue(res.birthDate || 0);
        $$('ai-sex').setValue(res.sex || 'U');
        $$('ai-old-password').clear();
        $$('ai-new-password1').clear();
        $$('ai-new-password2').clear();
    }

    $$('ai-save').onclick(async function () {
        if ($$('ai-fname').isError('First name'))
            return;
        if ($$('ai-lname').isError('Last name'))
            return;
        if (!$$('ai-sex').getValue()) {
            Utils.showMessage('Error', 'Please select one of the options under sex.');
            return;
        }
        const pw1 = $$('ai-old-password').getValue();
        const pw2 = $$('ai-new-password1').getValue();
        const pw3 = $$('ai-new-password2').getValue();
        if (pw1 || pw2 || pw3) {
            if (!pw1 || !pw2 || !pw3) {
                Utils.showMessage('Error', 'Password fields are not complete.');
                return;
            }
            if (pw2 !== pw3) {
                Utils.showMessage('Error', 'New passwords do not match.');
                return;
            }
            if (!goodPassword(pw2)) {
                Utils.showMessage('Error', 'Passwords must be at least 7 characters long and contain at least one letter and at least one non-letter.');
                return;
            }
        }
        const data = {
            fname: $$('ai-fname').getValue().trim(),
            lname: $$('ai-lname').getValue().trim(),
            birthDate: $$('ai-birth-date').getIntValue(),
            sex: $$('ai-sex').getValue(),
            oldPassword: pw1,
            newPassword: pw2
        };
        const res = await Server.call(WS, 'saveUserInfo', data);
        if (res._Success) {
            const user = Utils.getData('user') || {};
            user.name = data.fname + ' ' + data.lname;
            Utils.saveData('user', user);
            $$('user-name').setValue(user.name);
            await Utils.showMessage('Account Info', 'Your account information has been saved.');
            load();
        }
    });

    load();

})();
