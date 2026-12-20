# #169 JSON Formatter Pro

Advanced project #169 from the 280-project plan (#153-200 Advanced series).

Built by MITHAIGHAR TOUFIQ

## What it does

A complete offline JSON workbench. Paste JSON and it is validated live, formatted with syntax coloring, explorable as a collapsible tree, searchable, and queryable with a JSONPath-lite syntax - with clear error positions when the JSON is broken.

## Features

- Live validation as you type with a Valid / Invalid badge
- Clear error reporting: parser message plus line and column, with the offending line shown and a caret pointing near the error
- Format (pretty print) with 2 spaces, 4 spaces, or tab indentation, and optional sort-keys A-Z at every level
- Minify to a single line
- Syntax-colored output: keys, strings, numbers, booleans, and null each get their own color
- Collapsible tree view with object/array item counts, Expand all / Collapse all
- Tree search across keys and values: matches are highlighted, ancestor nodes auto-expand, and a match count is shown
- Statistics panel: total keys, max depth, size in bytes, and counts of objects, arrays, strings, numbers, booleans, and nulls
- JSONPath-lite queries: $.user.name, $.items[0].price, $.items[*].id wildcard, $['key with space'], or plain user.address.city; result type and value shown, with friendly errors for bad paths and missing keys
- Copy formatted output or download it as formatted.json
- Sample loader: user profile, API response, app config, and a deliberately broken JSON to demo error positions
- History of the latest 15 formatted documents in localStorage, with load and delete per entry
- Current input persists in localStorage across reloads
- All user text is HTML-escaped before rendering (XSS-safe output and tree)

## How to run

Open `index.html` in any modern browser by double-clicking it. No server, no internet, no build step. Everything works offline from `file://`.

## Files

- `index.html` - page structure
- `style.css` - light ivory and deep teal styling
- `script.js` - parser wiring, tree builder, search, JSONPath-lite, history
- `README.md` - this file

## Honest limits

- JSONPath-lite is a small subset: dot keys, numeric indexes, quoted keys, and one wildcard form. Filters, recursive descent (..), and script expressions are not supported.
- Error line/column comes from the browser parser message when available; when the engine omits the position, a built-in strict JSON scanner locates the first syntax error instead. Exact parser wording differs between browsers, and the caret points near the error, not always exactly on the bad character.
- Very large documents (many megabytes) will be slow because parsing, highlighting, and tree building run on the main thread. Tree expansion stops at depth 100.
- History and saved input live in this browser localStorage only and are not synced anywhere.
