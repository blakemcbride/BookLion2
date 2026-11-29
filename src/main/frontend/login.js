/* global $$, Server, Router, Utils */

'use strict';

(function () {

    const WS = 'services/Account';

    //  The form must never submit itself (the page's own code handles login).  Done here
    //  rather than with an inline onsubmit= attribute, which the Content-Security-Policy blocks.
    document.getElementById('username').form.addEventListener('submit', e => e.preventDefault());

    //  Reaching the login screen ends any existing session so a fresh login is required
    //  (e.g. when the user backs into it from inside the app).
    Server.clearSession();

    async function doLogin(username, password) {
        const res = await Server.call('', 'Login', { username: username, password: password });
        if (res._Success) {
            Server.setUUID(res.uuid);
            Server.setBootId(res._BootId);   //  record the server instance this session belongs to
            Utils.saveData('user', { admin: !!res.admin, guest: !!res.guest, name: res.name || '' });
            //  Go where the user was originally headed (deep link), else the home shell.
            Router.go(Router.returnTarget());
        } else
            $$('password').clear().focus();
    }

    async function login() {
        if ($$('username').isError('Login ID'))
            return;
        if ($$('password').isError('Password'))
            return;
        await doLogin($$('username').getValue().trim().toLowerCase(), $$('password').getValue());
    }

    $$('login').onclick(login);

    $$('username').onEnter(function () {
        $$('password').focus();
    });

    $$('password').onEnter(function () {
        login();
    });

    $$('guest-login').onclick(async function () {
        await Utils.showMessage('Guest Login', 'Continuing as a guest will allow you to look at any data, but you will not be able to add or change anything, and you will not be able to get support.  You will need a regular login for that.  There is no charge for a login.');
        await doLogin('_guest_', 'guest');
    });

    //  ---- More Information

    $$('more-information').onclick(function () {
        Utils.popup_open('intro-popup');
    });

    $$('intro-close').onclick(function () {
        Utils.popup_close();
    });

    //  ---- New Login

    $$('new-login').onclick(function () {
        $$('nu-fname').clear();
        $$('nu-lname').clear();
        $$('nu-email').clear();
        $$('nu-birth-date').clear();
        $$('nu-sex').clear();
        Utils.popup_open('new-user-popup', 'nu-fname');
    });

    $$('nu-ok').onclick(async function () {
        if ($$('nu-fname').isError('First Name'))
            return;
        if ($$('nu-lname').isError('Last Name'))
            return;
        if ($$('nu-email').isError('Email'))
            return;
        const email = $$('nu-email').getValue().trim();
        if (!email.includes('@')) {
            Utils.showMessage('Error', 'Invalid email address.');
            return;
        }
        const sex = $$('nu-sex').getValue();
        if (!sex) {
            Utils.showMessage('Error', 'Please select one of the options under sex.');
            return;
        }
        const data = {
            fname: $$('nu-fname').getValue().trim(),
            lname: $$('nu-lname').getValue().trim(),
            email: email,
            birthDate: $$('nu-birth-date').getIntValue(),
            sex: sex
        };
        const res = await Server.call(WS, 'newUser', data);
        if (res._Success) {
            Utils.popup_close();
            Utils.showMessage('New Login', 'Your email has been sent.  Please see it for further instructions.');
        }
    });

    $$('nu-cancel').onclick(function () {
        Utils.popup_close();
    });

    //  ---- Forgot Password

    $$('forgot-password').onclick(function () {
        $$('fp-email').setValue($$('username').getValue());
        Utils.popup_open('forgot-popup', 'fp-email');
    });

    $$('fp-ok').onclick(async function () {
        if ($$('fp-email').isError('Email'))
            return;
        const email = $$('fp-email').getValue().trim();
        if (!email.includes('@')) {
            Utils.showMessage('Error', 'Invalid email address.');
            return;
        }
        const res = await Server.call(WS, 'forgotPassword', { email: email });
        if (res._Success) {
            Utils.popup_close();
            Utils.showMessage('Forgot Password', 'Your email has been sent.  Please see it for further instructions.');
        }
    });

    $$('fp-cancel').onclick(function () {
        Utils.popup_close();
    });

    $$('username').focus();

})();
