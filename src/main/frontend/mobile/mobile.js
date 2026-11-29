/* global DOMUtils, Router, Server, Utils, BookLion */

'use strict';

/**
 * Shared by the phone screens (mobile/), and loaded only on a phone (see BookLion.phone()).
 * <br><br>
 * The lists are built with DOMUtils because no Kiss component draws a list of tappable rows.
 * Text is always set with DOMUtils.text, so nothing a user typed is ever read as HTML.
 */
window.Mobile = (function () {

    /**
     * Create an element.
     *
     * @param {string} tag
     * @param {string} cls optional class
     * @param {string} text optional text content
     * @returns {HTMLElement}
     */
    function el(tag, cls, text) {
        const e = DOMUtils.create(tag, cls ? { class: cls } : {});
        if (text !== undefined && text !== null)
            DOMUtils.text(e, String(text));
        return e;
    }

    /**
     * Fill a container with one tappable row per item.
     *
     * @param {string} id the container
     * @param {Array} items
     * @param {function(object): {title: string, sub: string|undefined}} describe the row's two lines
     * @param {function(object)} onTap
     * @param {string} empty shown when there are no items
     */
    function list(id, items, describe, onTap, empty) {
        DOMUtils.empty(id);
        if (!items.length) {
            DOMUtils.appendChild(id, el('div', 'm-empty', empty));
            return;
        }
        for (const item of items) {
            const d = describe(item);
            const row = DOMUtils.create('button', { type: 'button', class: 'm-row' });
            DOMUtils.appendChild(row, el('span', 'm-row-title', d.title || '(no name)'));
            if (d.sub)
                DOMUtils.appendChild(row, el('span', 'm-row-sub', d.sub));
            DOMUtils.on(row, 'click', function () {
                onTap(item);
            });
            DOMUtils.appendChild(id, row);
        }
    }

    /** "Last, First Suffix (Nickname)", the characters' list name, as in GWT. */
    function characterListName(c) {
        let name = c.lname || '';
        if (c.fname)
            name = name ? name + ', ' + c.fname : c.fname;
        if (c.suffix && name)
            name += ' ' + c.suffix;
        if (c.nickname)
            name = name ? name + ' (' + c.nickname + ')' : c.nickname;
        return name;
    }

    /** "First Last Suffix (Nickname)", a character's name on its own page. */
    function characterFullName(c) {
        let name = [c.fname, c.lname, c.suffix].filter(s => s).join(' ');
        if (c.nickname)
            name = name ? name + ' (' + c.nickname + ')' : c.nickname;
        return name;
    }

    function relevance(c) {
        return c.relevance === 'P' ? 'Primary' : (c.relevance === 'S' ? 'Secondary' : (c.relevance === 'I' ? 'Incidental' : ''));
    }

    function otherSpecies(c) {
        return c.species && c.species.toLowerCase() !== 'human' ? c.species : '';
    }

    /**
     * Characters, locations and species: the same pair of phone screens (mobile/Items and
     * mobile/Item) serves all three.  The kind comes from the route.
     */
    const KINDS = {
        characters: {
            ws: 'services/Characters',
            listKey: 'characters',
            idKey: 'characterId',
            noun: 'character',
            plural: 'characters',
            title: 'Characters',
            Noun: 'Character',
            name: characterListName,
            fullName: characterFullName,
            sub: c => [relevance(c) === 'Incidental' ? '' : relevance(c), otherSpecies(c)].filter(s => s).join(' · '),
            instructions: 'Use the notes to record things you know about the character.  Events that occur to the character during the course of the book ' +
                'should not be recorded here, the chapter logs are for that purpose.\n\n' +
                'For example, you could record things like John is tall, or friendly, or John has a scar on his left shoulder.  You would not typically include events that transpire ' +
                'to John over the course of a chapter.',
            savedMsg: 'Summary updated.'
        },
        locations: {
            ws: 'services/Locations',
            listKey: 'locations',
            idKey: 'locationId',
            noun: 'location',
            plural: 'locations',
            title: 'Locations',
            Noun: 'Location',
            name: l => l.name,
            fullName: l => l.name,
            sub: () => '',
            instructions: 'Use the notes to record things you know about the location.  Events that occur at this location ' +
                'should not be recorded here, the chapter logs are for that purpose.\n\n' +
                'For example, you could record qualities of a house, a town, or a planet.  You would not typically include events that transpire ' +
                'at that location over the course of a chapter.',
            savedMsg: 'Summary updated.'
        },
        species: {
            ws: 'services/Species',
            listKey: 'species',
            idKey: 'speciesId',
            noun: 'species',
            plural: 'species',
            title: 'Species',
            Noun: 'Species',
            name: s => s.name,
            fullName: s => s.name,
            sub: () => '',
            instructions: 'Use the notes to record things you know about the species.  Events that occur to the species during the course of the book ' +
                'should not be recorded here, the chapter logs are for that purpose.\n\n' +
                'For example, you could record things like Elves are fast, or Orcs are large and slow.  You would not typically include events that transpire ' +
                'to a species over the course of a chapter.',
            savedMsg: 'Data updated.'
        }
    };

    /**
     * @returns {string} 'characters', 'locations' or 'species', from the current route
     *                   (/book/:bookId/characters or /book/:bookId/characters/:itemId)
     */
    function kindName() {
        return (Router.current() || '').split('/')[3];
    }

    /**
     * Make the route's book current, as after a deep link or a reload.  If the book no longer
     * exists, say so and go to the book list.
     *
     * @returns {Promise<{bookId: number, title: string}|null>}
     */
    async function enterBook() {
        const book = await BookLion.enterBook(Router.params().bookId);
        if (!book) {
            Utils.showMessage('Error', 'That book no longer exists.');
            Router.go('/books');
        }
        return book;
    }

    /**
     * Load a book's characters, locations or species, as entityScreen.js does on a computer.
     *
     * @param {object} kind Mobile.kind()
     * @param {{bookId: number}} book
     * @returns {Promise<object|null>} {book, res, chapters, shownChapters, chapterById, items, shown};
     *          "shown" are the items the chapter limit allows
     */
    async function loadItems(kind, book) {
        const res = await Server.call(kind.ws, 'list', { bookId: book.bookId });
        if (!res._Success)
            return null;
        const ctx = { book: book, res: res, chapters: res.chapters, chapterById: {} };
        BookLion.syncChapterLimit(ctx.chapters);
        ctx.shownChapters = ctx.chapters.filter(c => BookLion.withinLimit(c));
        for (const c of ctx.chapters)
            ctx.chapterById[c.chapterId] = c;
        ctx.items = res[kind.listKey];
        ctx.shown = ctx.items.filter(i => BookLion.withinLimit(i));
        return ctx;
    }

    /**
     * @returns {string} e.g. "3 characters first appearing after 5 - The Storm are not shown
     *                   (see the chapter limit on Book Main).", or '' when none are hidden
     */
    function limitNote(hidden, what, whats, verb) {
        const limit = BookLion.chapterLimit();
        if (!limit || !hidden)
            return '';
        return hidden + ' ' + (hidden === 1 ? what : whats) + ' ' + verb + ' ' + limit.label + (hidden === 1 ? ' is' : ' are') +
            ' not shown (see the chapter limit on Book Main).';
    }

    return {
        el: el,
        list: list,
        relevance: relevance,
        otherSpecies: otherSpecies,
        enterBook: enterBook,
        loadItems: loadItems,
        limitNote: limitNote,

        /** @returns {object} the settings for the current route's kind (see KINDS) */
        kind() {
            const name = kindName();
            return Object.assign({ path: name }, KINDS[name]);
        }
    };
})();
