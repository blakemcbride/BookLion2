/* global $$, Server, Utils, Router, AGGrid, DOMUtils, BookLion, EntityScreen */

'use strict';

(async function () {

    const WS = 'services/Users';

    BookLion.clearBook();

    if (!BookLion.isAdmin()) {
        Utils.showMessage('Error', 'Only an administrator can use this screen.');
        Router.replace('/books');
        return;
    }

    const STATUS = { A: 'Active', D: 'Deleted', B: 'Banned' };

    //  Page, search and sort survive leaving the screen and coming back.
    const state = Object.assign({ page: 0, email: '', lname: '', fname: '', sort: 'email', asc: true }, Utils.getData('adminUsers') || {});

    //  Grid field -> server sort key
    const SORT_KEYS = { userId: 'userId', email: 'email', lname: 'name' };

    const grid = new AGGrid('au-grid', [
        { headerName: 'User ID', field: 'userId', width: 100 },
        { headerName: 'Email', field: 'email', width: 290 },
        { headerName: 'Admin', field: 'adminText', width: 80, sortable: false },
        { headerName: 'Last Name', field: 'lname', width: 150 },
        { headerName: 'First Name', field: 'fname', width: 150, sortable: false },
        { headerName: 'Status', field: 'statusText', width: 100, sortable: false }
    ], 'userId');
    grid.show();

    grid.setServerSort(function (field) {
        const key = SORT_KEYS[field];
        if (!key)
            return;
        if (state.sort === key)
            state.asc = !state.asc;
        else {
            state.sort = key;
            state.asc = true;
        }
        state.page = 0;
        load();
    });

    grid.setOnRowDoubleClicked(function () {
        edit();
    });

    async function load(selectId) {
        Utils.saveData('adminUsers', state);
        const res = await Server.call(WS, 'list', state);
        if (!res._Success)
            return;
        state.page = res.page;
        Utils.saveData('adminUsers', state);
        grid.clear();
        for (const u of res.users) {
            u.adminText = u.admin ? 'Y' : '';
            u.statusText = STATUS[u.status] || u.status;
        }
        grid.addRecords(res.users);
        if (selectId)
            grid.selectId(selectId);
        const field = Object.keys(SORT_KEYS).find(f => SORT_KEYS[f] === state.sort);
        grid.setSortIndicators([{ field: field, asc: state.asc }]);

        const pages = Math.max(1, Math.ceil(res.total / res.pageSize));
        let info = 'Page ' + (res.page + 1) + ' of ' + pages + '   (' + res.total + (res.total === 1 ? ' user' : ' users');
        if (state.email || state.lname || state.fname)
            info += ' found';
        $$('au-page-info').setValue(info + ')');
        $$('au-prev').enable(res.page > 0);
        $$('au-next').enable(res.page + 1 < pages);
    }

    //  The Add / Edit popup.  `editing` is the row being edited, or null for a new user.
    let editing = null;

    const openPopup = EntityScreen.popup({
        id: 'up-popup',
        focus: 'up-email',
        ok: 'up-ok',
        cancel: 'up-cancel',
        enter: ['up-email', 'up-password', 'up-fname', 'up-lname', 'up-new-email', 'up-new-password'],
        save: async function () {
            if ($$('up-email').isError('Email'))
                return null;
            if (!editing && !$$('up-password').getValue()) {
                Utils.showMessage('Error', 'Password is required.');
                return null;
            }
            if ($$('up-fname').isError('First Name') || $$('up-lname').isError('Last Name'))
                return null;
            const data = {
                email: $$('up-email').getValue().trim(),
                password: $$('up-password').getValue(),
                fname: $$('up-fname').getValue().trim(),
                lname: $$('up-lname').getValue().trim(),
                birthDate: $$('up-birth-date').getIntValue(),
                sex: $$('up-sex').getValue(),
                admin: $$('up-admin').getValue()
            };
            if (!editing) {
                const res = await Server.call(WS, 'add', data);
                return res._Success ? res.userId : null;
            }
            data.userId = editing.userId;
            data.newEmail = $$('up-new-email').getValue().trim();
            data.newPassword = $$('up-new-password').getValue();
            data.status = $$('up-status').getValue();
            const res = await Server.call(WS, 'update', data);
            return res._Success ? editing.userId : null;
        }
    });

    async function openUser(u) {
        editing = u;
        $$('up-title').setValue(u ? 'Edit User' : 'Add User');
        $$('up-user-id').setValue(u ? String(u.userId) : '(new)');
        $$('up-email').setValue(u ? u.email : '');
        $$('up-password').clear();
        $$('up-fname').setValue(u ? u.fname : '');
        $$('up-lname').setValue(u ? u.lname : '');
        $$('up-birth-date').setValue(u && u.birthDate ? u.birthDate : 0);
        $$('up-sex').setValue(u ? (u.sex || 'U') : 'U');
        $$('up-admin').setValue(u ? u.admin : false);
        $$('up-new-email').setValue(u ? u.newEmail : '');
        $$('up-new-password').clear();
        $$('up-status').setValue(u ? u.status : 'A');
        if (u)
            DOMUtils.show('up-existing');
        else
            DOMUtils.hide('up-existing');
        $$('up-note').setValue(u ?
            'Leave Password blank to keep the current password.  New Email and New Password are a pending email change; it takes effect when the user logs in with them.' :
            'Passwords must be at least 7 characters long and contain at least one letter and at least one non-letter.');
        const result = openPopup();
        //  A new user has no pending email or status rows, so it needs less room.
        Utils.popup_set_height('up-popup', u ? '500px' : '370px');
        return result;
    }

    async function edit() {
        const rows = grid.getSelectedRows();
        if (rows.length < 1) {
            Utils.showMessage('Error', 'The record to be edited must be selected first.');
            return;
        }
        const id = await openUser(rows[0]);
        if (id) {
            Utils.toast.success('User updated.');
            load(id);
        }
    }

    $$('au-add').onclick(async function () {
        const id = await openUser(null);
        if (id) {
            Utils.toast.success('User added.');
            load(id);
        }
    });

    $$('au-edit').onclick(edit);

    $$('au-delete').onclick(function () {
        const rows = grid.getSelectedRows();
        if (rows.length < 1) {
            Utils.showMessage('Error', 'The record to be deleted must be selected first.');
            return;
        }
        const u = rows[0];
        Utils.yesNo('Confirm', 'Are you sure you want to delete ' + u.email + '?', async function () {
            const res = await Server.call(WS, 'delete', { userId: u.userId });
            if (res._Success) {
                Utils.toast.success('User deleted.');
                load();
            }
        });
    });

    function search() {
        state.email = $$('au-email').getValue().trim();
        state.lname = $$('au-lname').getValue().trim();
        state.fname = $$('au-fname').getValue().trim();
        state.page = 0;
        load();
    }

    $$('au-search').onclick(search);
    for (const id of ['au-email', 'au-lname', 'au-fname'])
        $$(id).onEnter(search);

    $$('au-show-all').onclick(function () {
        for (const id of ['au-email', 'au-lname', 'au-fname'])
            $$(id).clear();
        state.email = state.lname = state.fname = '';
        state.page = 0;
        load();
    });

    $$('au-prev').onclick(function () {
        state.page--;
        load();
    });

    $$('au-next').onclick(function () {
        state.page++;
        load();
    });

    $$('au-email').setValue(state.email);
    $$('au-lname').setValue(state.lname);
    $$('au-fname').setValue(state.fname);
    load();

})();
