/* global getScript */

'use strict';

/*
 * The phone layout of the Add / Edit Book popups (BookEdit.html here) behaves exactly as the
 * computer's, so it runs the computer's code.  A screen loads this fragment with
 * Utils.loadPageFragment and then waits for "window.BookEditReady" before calling BookEdit.open.
 */
window.BookEditReady = getScript('screens/BookEdit/BookEdit.js');
