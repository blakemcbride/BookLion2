/* global $$, Router */

'use strict';

(function () {
    $$('np-books').onclick(function () {
        Router.go('/books');
    });
})();
