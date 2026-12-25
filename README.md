# Koma

A manga reader for your phone. It finds the panels on each page, cuts them out and
shows them large, in reading order. It works offline and your books never leave the phone.

## Put it on your iPhone (once)

The app is the `docs` folder: plain files, nothing to build. It needs an `https://` address.

1. On GitHub, open **Settings → Pages**. Choose **Deploy from a branch**, pick `main` and the **/docs** folder, and save.
   On a free GitHub plan the repository has to be public for this. It holds only the app, never your manga.
2. Open the address GitHub shows in **Safari** on your iPhone.
3. Tap **Share → Add to Home Screen**, then open Koma from its icon. Do this before adding books: ones added in Safari don't carry over.

Needs iOS 16.4 or later.

## Add manga

1. On your PC, zip the folder of page images. `.cbz` files work as they are; `.cbr`/RAR and PDF don't.
2. Send the file with LocalSend and save it to Files.
3. In Koma, tap **Add manga → Choose Files** and pick it. You can pick several at once.

A zip becomes one book. Folders inside it (or zips inside it) become its chapters, in number order, whatever
they are called. Pages are sorted by file name (2 comes before 10).

## Reading

- **Scrolling** runs panels down the screen like a manhwa. **Swiping** shows up to three panels at a time.
- **Upright** shows whole pages with the lettering redrawn bigger and outlined. **Sideways** cuts pages into panels that fill the screen. **Pages** in the settings sheet turns cutting on or off for each position; **Reading** has the lettering size.
- Only the art is on screen. Double-tap the middle for the settings sheet; tap the page, or pull the sheet down, to put it away.
- Panels always come in manga order, upper right first. **Reading direction** only changes which way you swipe.
- When swiping, you can also tap the left or right edge to turn.
- iPhones don't let web apps hide the clock and battery upright. Turned sideways, they go away.
- Pinch to zoom the live page. The bigger lettering stays, and scrolling carries on through the book.
- Hold a finger on the page to look closer, and move it around. **Hold to zoom** in the menu picks the whole page, a round
  magnifier, or neither, and how strong it is.
- Reading runs on from one chapter to the next, with a small note at the top as you cross.
- **Size**, shown when scrolling sideways, zooms out; the sides take the background colour you chose.

## How pages are cut

`docs/panels.js` looks for gutters: straight or slanted blank lines with panel borders beside them.
Closed speech bubbles that cross a gutter go whole to the panel holding most of them. If art breaks
through a gutter, or nothing looks like one, those panels stay together. Wide images stay whole unless
a blank strip down the middle shows they are two pages.

`docs/text.js` finds lettering by its shape: rows of small, even marks on a flat background. It doesn't read
the words. `docs/bigtext.js` redraws it larger without letting blocks overlap. Large titles, sound effects and
handwriting are left alone. Everything runs on the phone, with no AI service.

## Development

`npm test` runs the tests, `npm start` serves the app at http://localhost:8080.
Bump `VERSION` in `panels.js` when cuts change, so saved books are cut again when opened.

Interface in English, French, Spanish, Portuguese, German and Japanese (`docs/i18n.js`), following the phone's language.

Font: Dela Gothic One, under the SIL Open Font License (`docs/fonts`).
