# mode_2: building widgets (EN)

Polish version: [mode_2-widgets-pl.md](mode_2-widgets-pl.md)

`tables/mode_2` is the widget-desktop table. The screen is one grid (columns x rows). Every window on it is a **widget**: one plain `.html` file with its own `<style>` and `<script>`. The table wraps it, syncs its data and lets widgets talk to each other. You do not need a build step to write one.

- [Quick start](#quick-start)
- [Anatomy of a widget](#anatomy-of-a-widget)
- [The manifest](#the-manifest)
- [VTT API reference](#vtt-api-reference)
- [Rolls and `@fields`](#rolls-and-fields)
- [Widgets talking to each other](#widgets-talking-to-each-other)
- [Example: fate token pool and character sheet](#example-fate-token-pool-and-character-sheet)
- [Player widgets](#player-widgets)
- [Visibility, lock and permissions](#visibility-lock-and-permissions)
- [Files (assets)](#files-assets)
- [Using an old template as a character sheet](#using-an-old-template-as-a-character-sheet)
- [Security rules](#security-rules)
- [Running mode_2](#running-mode_2)

## Quick start

1. Save this as `hello.html`:

```html
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<script type="application/json" id="vtt-manifest">
{ "name": "Hello", "size": [3, 2] }
</script>
<style>
  button { font-size: 18px; }
</style>
</head>
<body>
  <p>Clicks: <b id="n">0</b></p>
  <button id="b">Click</button>
<script>
  VTT.ready(function () {
    var n = document.getElementById('n');
    n.textContent = VTT.state.get('clicks', 0);
    VTT.state.onChange(function () { n.textContent = VTT.state.get('clicks', 0); });
    document.getElementById('b').onclick = function () {
      VTT.state.set('clicks', VTT.state.get('clicks', 0) + 1);
    };
  });
</script>
</body>
</html>
```

2. Open **Files** (GM), create a folder `widgets` and upload `hello.html` there (`files/widgets/hello.html`).
3. Click **+ Widget** and pick "Hello". Open the eye to show it to players and the padlock to let them click.

Built-in widgets live in `tables/mode_2/widgets/` and are written exactly this way. They are the best examples: `text.html`, `image.html`, `images.html`, `card.html`, `cards.html`, `dice.html`, `dice3d.html`, `fate-die.html`, `l5r.html`, `sheet.html`, `map.html`, `whiteboard.html`, `assets.html`, `pool.html`, `initiative.html`, `clocks.html`, `torch.html`, `deck.html`, `tables.html`, `datatables.html`, `handout.html`, `safety.html`, `party.html`, `chat.html`, `adventure.html`, `pdf.html`, `pdf-legacy.html`. `dice.html` rolls standard dice, Fate dice and L5R. `fate-die.html` is Fate dice only, `l5r.html` is L5R only. L5R face images live in `widgets/l5r/`. `images.html` ("Obrazki") is a gallery: many pictures in one widget, moved with arrows, thumbnails and a swipe, fitted like Obrazek. Whoever has the widget unlocked can edit; everyone else only browses. The Karta frame (`card.html`) lives in `widgets/card/`: the white backdrop is cut out, the upper field takes a picture (`VTT.assets.pick` or a `map-asset` drop), and the lower parchment is text with a scrollbar. The "To players" button stores a copy in the Karty widget (`cards.html`). `cards.html` ("Karty", singleton, `gm_only`) is the deck: the GM builds cards, moves along the strip and shares individual cards with the players. Players get a carousel of only the shared cards. The copy stays in the deck, so closing the Karta widget does not take it away. Karty can be added later, as long as the source Karta is still on the table: it then picks up the waiting copy. `torch.html` ("Pochodnia") is a countdown bar: the GM sets a duration and presses start, and the fire from `widgets/torch/` burns down behind the frame, with no digits. `adventure.html` ("Przygoda", singleton, `gm_only`) is the GM adventure notebook: an entry list, tabs, a WYSIWYG editor with an HTML view (custom markup and tables pasted from a page), links between entries, clickable dice formulas, asset images, and ZIP export/import. It stores data in `gm:adv.*` keys, so players do not receive it even if the widget is shown. `dice3d.html` ("Kości 3D") is the 3D roller, see below. `pdf.html` and `pdf-legacy.html` are only a manifest with a `host` field: the table draws them itself, not inside a frame.

`assets.html` ("Assety") and `map.html` ("Mapa") are the tactical scene. The tool (select, place, erasers, element edit, ping) is this client's cursor: `VTT.tool`. It lives only in the browser, not in `state.json`, and a reload clears it. Escape, right-click, and closing the widget that set the tool also put it away. The same cursor applies to every open map; tokens and elements stay separate on each map.

Assets shows a library: an elements or tokens tab, and a table or `global/map|tokens` source. Clicking a picture picks it up, and clicking it again puts it away. A drag (`map-asset`) places the object on the map under the pointer and does not change the tool.

The map stores each token at `tok.<id>` and each map element at `el.<id>` (`n` is the draw order). A GM note on a token is `gm:note.<id>` and is not sent to players. Older data in the `tokens` and `elements` arrays and the `gm:notes` object is still read, and when the widget can save, it is moved in one `VTT.state.commit` with `expect`. With no tool, the left button pans the map, and on a token it moves the token. Space plus the left button pans even while a tool is held.

A ping stores `ping` as `{ x, y, id, by, ts }`. `by` is a per-map-instance token. Every map shows the animation; every map except the one that sent the ping also scrolls so that cell is centered. Opening the widget only remembers the current ping, with no animation. Freshness does not depend on the client's clock.

Fog of war lives in the public key `fog`: `{ on, mode, grid, shapes }`. `mode` is `grid` or `shapes`. Only the active mode is shown; the other one stays stored. Turning fog on covers the whole stage. `grid` is a cell bitmap (`c`, `r`, base64 `bits`, bit 1 = revealed). `shapes` is a shape layer: rectangle, ellipse, polygon and freehand, in cell units. `reveal` cuts a hole, `hide` paints fog back, and a later shape covers an earlier one. Selecting a shape switches the action to that shape’s state, and Show or Hide writes that state back, so a room can be hidden before the session and revealed later. Only a `gm` role sees the fog bar (it is not a `VTT.tool`). Opacity is fixed: 75% for role `gm`, 100% for role `player`, including when the GM is viewing a player's table. Outside edit mode the fog does not take clicks. Pings stay above it.

`whiteboard.html` ("Tablica") is a shared drawing in the Scene group. Each object is `o.<id>` (`pen`, `rect`, `ellipse`, `line`, `arrow`, `text`, `image`; `n` is the draw order) and the background color is `paper`. Whoever has `VTT.canEdit` can draw. An image is an asset path: the button calls `VTT.assets.pick`, and dropping `map-asset` places the picture under the pointer. Undo and redo stay in that browser. One widget's data is capped at about 400 KB.

`dice3d.html` ("Kości 3D") is the 3D roller (three.js: d4, d6, d8, d10, d12, d20 and d100 as two d10, tens + units). It is a separate widget, not a mode of the plain dice, so looks are a player preference: whoever has a strong computer adds Kości 3D, everyone else sticks with plain dice or the character sheet. The widget has `"rolls": true`, so it receives every table roll (from a character sheet, from "Rzuty kością", from its own button). The server rolls the numbers as always; the widget only animates dice so they land showing exactly the rolled faces. A table with plain dice and Kości 3D therefore shows the same result on both. When the dice stop, the field dims and the total appears in the center. Fate and L5R rolls appear only as result text. It is not `gm_only`: a player can add it as an own widget and the GM as a table widget. The **Cienie** (shadows) button turns shadows off and lowers the resolution (weaker hardware); `prefers-reduced-motion` skips the dice animation and the result reveal. Without WebGL only the result text is shown. The canvas is drawn only while dice move, so an idle widget does not use the GPU.

The file is assembled: three.js cannot be loaded from the network (frame CSP), so `three.min.js` (r149) is pasted inline. Edit the source in `tables/mode_2/widgets-src/dice3d/dice3d.src.html`, then `node scripts/build-dice3d.mjs` writes `widgets/dice3d.html` (committed). Keep the manifest at the top of the file: the server reads only the first 16 KB of a widget for it.

## Anatomy of a widget

- One file, UTF-8. `<style>` in `<head>`, `<script>` anywhere. No external scripts or stylesheets (the frame blocks them).
- It runs in an `<iframe sandbox="allow-scripts">`. It cannot read the table's cookies, DOM, or call the server. Everything goes through `window.VTT`, which the table injects before your first script.
- The table adds a base style that follows the table colour theme (the same themes as mode_1, see [Running mode_2](#running-mode_2)). CSS variables: `--bg --panel --panel2 --text --dim --accent --accent-text --border --danger --ok`. Use them instead of fixed colours and your widget matches every theme. Override freely.
- Always start work inside `VTT.ready(function () { ... })`.
- Images and files: use `VTT.assets.url(path)`. Data and fonts via `data:` URIs also work.

## The manifest

An optional JSON block in the page. The server reads it when someone adds the widget:

```html
<script type="application/json" id="vtt-manifest">
{
  "name": "Character sheet",
  "category": "sheets",
  "size": [5, 5],
  "singleton": false,
  "exports": ["name", "fate"],
  "accepts": ["fate-token"],
  "rolls": false
}
</script>
```

| Field | Meaning |
|---|---|
| `name` | Default title (the GM can rename it). |
| `category` | Group in the **+ Widget** menu. Allowed: `dice`, `handouts`, `session` (Trackers), `comms`, `scene`, `sheets`, `draw` (Random). Empty or anything else lands in Custom. |
| `size` | Default width and height in 16×16 px grid cells. The minimum is about 8×6 cells so the title bar can be grabbed. |
| `singleton` | `true` = only one instance may exist (for example the dice window). The server rejects a second one. |
| `exports` | Keys other widgets may read from this widget. `["*"]` exports everything. Not listed = private. |
| `accepts` | Drag kinds this widget accepts as a drop target (`"*"` = any). |
| `rolls` | `true` = the table pushes the shared roll history to you (`VTT.rolls`). |
| `chat` | `true` = the table pushes the chat log (`VTT.chat`). A separate file, not widget data. Only a table widget opens the log; a player's own widget does not. |
| `gm_only` | `true` = only the GM can add this type. Players do not see it in **+ Widget** and the server rejects their `add` (403). The GM adds it normally and shows it with the eye, so everyone sees the same instance. Set on `dice`, `fate-die`, `l5r`, `safety`, `party`, `chat` and `cards`; your own file in `files/widgets/` can set it too. |
| `host` | Built-in widgets only. `pdf` or `pdf-legacy`: the table draws a component instead of a frame. The field is ignored in `files/widgets/`. |

The **+ Widget** menu groups types by `category`, and alphabetically inside a group. Search also matches the group name. Built-ins:

- `dice`: `dice`, `dice3d`, `fate-die`, `l5r`
- `handouts`: `text`, `image`, `card` (Karta: picture on top, text below), `cards` (Karty: GM deck and player carousel), `handout` (the handout viewer: image or letter), `pdf`, `pdf-legacy`
- `session` (Trackers): `clocks` (progress clock, counter and countdown), `torch` (torch countdown bar), `initiative`, `party`, `pool` (Fate token pool)
- `comms`: `chat`, `safety`
- `scene`: `map`, `whiteboard`, `assets`
- `sheets`: `sheet`
- `draw` (Random): `tables`, `deck`

The manifest is stored when the widget is added. Change it later by removing and re-adding the widget. The menu group does not come from that copy: the list reads `category` from the file each time it opens.

## VTT API reference

### Basics

| Call | Meaning |
|---|---|
| `VTT.ready(fn)` | Runs `fn` when the table has sent the widget its data. |
| `VTT.me` | `{ role: 'gm' \| 'player', name, id, spectator?, actorName? }`. `id` is the stable profile (`pid`): a hash of the name, the same after logging in again and on another computer. Private keys are `priv:<pid>:`. `spectator` means the GM is viewing that player's table. In a **player's own widget** (see below) `role` is `'gm'`: the owner is its host and has the GM tools of that widget. |
| `VTT.widget` | `{ id, alias, title, own }`. `own` is `true` for a player's own widget. |
| `VTT.canEdit` | `true` if this client may write the widget's data (the GM always may). |
| `VTT.onPermission(fn)` | Called with the new `canEdit` when the GM toggles the padlock. |
| `VTT.players.list()` / `onChange(fn)` | Active players at the table (`[{ id, name, role }]`). |
| `VTT.banner.get()` / `show(opts)` / `clear()` / `onChange(fn)` | Anonymous banner or pause overlay (`{ title, text, tone, pause, audience: 'all' \| 'gm' }`). `show` works even when locked. |

### State (synced to everybody who sees the widget)

| Call | Meaning |
|---|---|
| `VTT.state.get(key, fallback)` | Read a value. |
| `VTT.state.all()` | Copy of all data. |
| `VTT.state.set(key, value)` / `set({a:1, b:2})` | Write. Returns `false` (and does nothing) if `!VTT.canEdit`. |
| `VTT.state.unset(key)` | Delete a key. |
| `VTT.state.push(key, item, { limit })` | Atomically appends an item to an array (returns a promise; default limit 200, max 500). |
| `VTT.state.commit({ set, unset, expect, push })` | Atomic commit with optional `expect` (compare-and-set, returns a promise). |
| `VTT.state.onChange(fn)` | `fn(changes, all)` for local and remote changes. `changes` maps key to new value. |

Rules: keys match `[A-Za-z0-9_.:*-]`, max 64 chars. Values are anything JSON. One widget's data is limited to about 400 KB. Keys that **end with `Html`** hold a string that the server sanitizes (allowed tags `p br div span b strong i em u s h1-h3 ul ol li blockquote hr a img font table`, styles `color`, `background`, `background-color`, `font-size`, `text-align`, `vertical-align`, `width`; the sanitizer also keeps validated adventure markers: `adv-entry-link`, `adv-roll`, `adv-table`, `adv-ref` with `data-entry-id`/`data-roll`/`data-src`, and for `adv-table` also `data-table-id` and `data-widget` (the marker text is the random-table name)). Write often-typed text with a debounce (see `text.html`); polling runs every 2 seconds.

Server-enforced private key prefixes:
- `gm:<name>` — readable and writable only by the GM (stripped from player JSON responses). Exception: in a player's own widget the owning player has them, because nobody else sees that widget (same for `inbox:` and the `priv:*` pattern).
- `priv:<id>:<name>` — `id` is the profile `pid`. That profile can read it. The GM's own view does not include other players' keys, but the player tab (the `as` view) shows them and the GM can change them. The GM can also unset `priv:*` or `priv:*:<suffix>`. Old `priv:c_…` keys (session ids) are orphaned.
- `inbox:<name>` — readable only by the GM, while players may append entries using `VTT.state.push` (e.g. player-to-GM whispers).

### Rolls

| Call | Meaning |
|---|---|
| `VTT.roll(formula, { label, check, target, name })` | Rolls on the server and returns a promise with the entry. `check` is `lte`, `lt`, `gte` or `gt` against `target`. `name` is the name stored with the roll. |
| `VTT.focus()` | Asks the desktop to bring this widget to the front. If it was minimized, it comes back from the bar. |
| `VTT.injectVttStyles()` | Injects the character-sheet style set (bordered fields, buttons, lists, dialogs) from the theme tokens. A second call only refreshes that same sheet. |
| `VTT.clearVttStyles()` | Removes the set from `injectVttStyles()`. |
| `VTT.hotkeys.set(bindings)` | Registers this widget's shortcuts on this computer. Up to 40 entries: `{ id, code, alt, ctrl, shift, meta }`. `code` is `KeyboardEvent.code` (`KeyQ`, `Digit1`). The desktop hears the key from another frame too, and fires the shortcut while the widget is minimized (the frame stays alive). Holding the key does not repeat (`repeat` is ignored), and the same shortcut waits 450 ms after release. It stays quiet while a text field is focused. |
| `VTT.hotkeys.onFire(fn)` | `fn(id)` when the desktop matches a shortcut. |
| `VTT.hotkeys.suspend(on)` | Pauses firing while a new shortcut is being captured. Releases itself after 8 s. |
| `VTT.rollFate({ name, count, modifier })` | The server rolls Fate dice. `count` is 1–10 (default 4). Faces are `+1`, `0` and `−1`, two of each. Stores `dice`, `modifier` and `total`. |
| `VTT.rollL5r({ name, label, dice, totals })` | Stores an L5R roll (the widget rolls the faces). |
| `VTT.rolls.list()` / `VTT.rolls.onChange(fn)` / `VTT.rolls.clear()` | Shared history (needs `"rolls": true` in the manifest). `clear` is GM only. |
| `VTT.expand(text)` | Replaces `@fields` in a text. |

### Chat (`VTT.chat`)

Requires `"chat": true` in the manifest. The log lives in `data/chat/log.jsonl`, not in widget data, and it does not bump `state.version`. The 2 s poll appends only new lines (`check` with `chat` and `chatEpoch`); the client asks for chat only while a widget with `chat` is on the board. The server refuses reads and writes (403) when the player cannot see such a widget (writes: also when it is locked). A whisper (`to` empty = public, `@gm`, or a `pid`) is delivered to the sender, the recipient and the GM.

| Call | Meaning |
|---|---|
| `VTT.chat.list()` | Messages already fetched (`{ seq, ts, from, name, role, to, toName, text }`). |
| `VTT.chat.more()` | `true` when older messages can be loaded. |
| `VTT.chat.onMessage(fn)` | `fn(list)` after every update. |
| `VTT.chat.send({ text, to, toName })` | Sends. Author and role come from the session. |
| `VTT.chat.loadOlder()` | The previous page. |
| `VTT.chat.clear()` | Clears the log. GM only. Bumps the epoch and clients drop their buffer. |

The old chat stored messages in the widget's `messages` and `priv:*:whispers`. The new widget does not read that.

### Assets

| Call | Meaning |
|---|---|
| `VTT.assets.url(path)` | URL for `<img src>` etc. `path` is relative to `files/`. `global/map`, `global/tokens` and `global/backgrounds` are the shared library (read-only) when the table has global assets on. |
| `VTT.assets.read(path, 'text' \| 'json' \| 'binary')` | Promise with the file content; `binary` returns an `ArrayBuffer`. |
| `VTT.assets.pick({ types: ['image'] })` | Opens the file browser, resolves with a path or `null`. A player can only pick an existing file (no upload). Types: `image`, `html`, `json`, `pdf`. |
| `VTT.assets.list()` | Promise with the list of files. Readable by everyone; upload and delete are GM only. |
| `VTT.assets.upload(path, data, type?)` | Uploads an `ArrayBuffer`/typed array as a file (the server validates the type like the Files panel). The host accepts it only from a table widget while the GM is on their own view: not from a player-owned widget, and not while the GM is looking at a player's desk. Resolves with the saved path. |
| `VTT.assets.remove(path)` | Deletes a file under `files/`. Same caller restriction as `upload`. Paths in `global/` are rejected. |
| `VTT.download(name, data, type?)` | Downloads binary data through the table window. Same caller restriction as `upload`. Bridge limit: 64 MB. |

### Cursor (`VTT.tool`)

One tool per browser, shared by every widget of this client. It is not saved and it is not sent to other players. A reload clears it.

| Call | Meaning |
|---|---|
| `VTT.tool.get()` | `null` or `{ id, asset?, owner }`. |
| `VTT.tool.set({ id, asset })` | Sets the tool. Returns `false` when `id` is unknown or the placement asset is invalid. |
| `VTT.tool.clear()` | Puts the tool away. |
| `VTT.tool.onChange(fn)` | `fn(tool)` on every change. Returns an unsubscribe function. |

Map and Assets understand these ids: `place-element`, `place-token` (both require `asset: { src, name }`), `erase-token`, `erase-element`, `edit-element`, `ping`. `null` means select and pan. A widget may swallow the first Escape (`preventDefault` during capture), for example to close its own menu; the next Escape puts the tool away. The table adds `owner` and uses it to clear the tool when that frame goes away.

### Other widgets

| Call | Meaning |
|---|---|
| `VTT.read(aliasOrId, key)` | Promise with a value another widget exports (supports `'*'` for all public exported fields). |
| `VTT.watch(alias, key, fn)` | `fn(value)` on every change (supports `'*'`); returns an `unwatch` function. |
| `VTT.widgets()` | Promise with `[{ id, alias, title, src, exports }]`. |
| `VTT.onWidgets(fn)` | `fn(list)` when the visible widget list changes; returns an unsubscribe function. |
| `VTT.emit(topic, data, { to })` | Broadcast an event (or send to one `to` alias, or `'@gm'` for GM only). |
| `VTT.on(topic, fn)` | `fn(data, { topic, id })`. `'*'` listens to all topics. |
| `VTT.drag.start(opts, onCommit, onCancel)` | See below. |
| `VTT.drop.on(kind, handler)` | See below. `info.x` and `info.y` are pixels inside the target frame. |
| `VTT.drop.hover(kind, fn)` | Preview while dragging: `fn(payload, { x, y, active })`. `active === false` ends the preview. |

## Rolls and `@fields`

Formulas: `d20`, `2d6+3`, `d20-1`, `4d6+d4+2`. Limits: 100 dice total, 2-1000 sides.

`@name` pulls a value from the widget's own data (the same rules as in character-sheet templates):

- `d20+@str` adds the number stored under `str`.
- If the field holds dice (`d4`) the dice are added to the roll.
- `d20+@athletics+@prof?@athletics_prof` adds `@prof` only when `athletics_prof` is checked (`true`).
- Labels may use fields too: `"Attack: @weapon"`.

Values from other widgets: `@alias.key` or `@{alias.key}` (use braces when the alias has `-`): `d20+@{karta-a.str}`. The key must be listed in that widget's `exports`. A condition works the same way: `d20+@sheet.mod+@sheet.prof?@sheet.flag`, and with a hyphen in the alias `+@{sheet-2.prof}?@{sheet-2.flag}`.

## Widgets talking to each other

There are three tools. Pick the lightest that works.

### 1. Reading shared fields (exports)

Widget A exports `["fate"]`. Widget B:

```js
VTT.read('karta-a', 'fate').then(function (n) { /* ... */ });
VTT.watch('karta-a', 'fate', function (n) { /* live */ });
```

The alias is shown in the tooltip of the `@` button in the widget header; the GM can change it. Read-only: you cannot write into another widget this way.

### 2. Moving things between widgets (drag and drop transfer)

A source widget starts a drag, a target widget accepts it, and **both changes are saved in one atomic server transaction**: either both happen or none. A coin cannot be duplicated or lost.

Source:

```js
img.addEventListener('pointerdown', function (e) {
  VTT.drag.start(
    { kind: 'fate-token', payload: { value: 1 }, ghost: 'tokens/coin.png', x: e.clientX, y: e.clientY },
    function onCommit() {            // runs only if the target accepted
      var n = VTT.state.get('coins', 0);
      if (n < 1) return false;       // returning false cancels the whole transfer
      VTT.state.set('coins', n - 1);
    }
  );
});
```

Target (its manifest must list the kind in `accepts`):

```js
VTT.drop.on('fate-token', function (payload, info) {
  if (!VTT.canEdit) return false;     // false = reject
  VTT.state.set('fate', VTT.state.get('fate', 0) + payload.value);
});
```

Details:
- `ghost` is an asset path (image), an image URL / `data:` URI, or a short text/emoji.
- Writes made with `VTT.state.*` inside `onCommit` / the drop handler are not sent separately. The table bundles them, adds a compare-and-set guard on the previous values, and sends one request. If someone changed those values in the meantime the server answers "state changed" and the transfer is rolled back (the widgets resync).
- The target must be visible and editable for the person who drops (the GM always can). The server checks the permission on both widgets.
- The handler may return a promise.
- `info.x` and `info.y` (also in `VTT.drop.hover`) are measured from the top-left of the target frame, not from the table page. `VTT.drop.hover(kind, fn)` calls `fn(payload, { x, y, active: true })` while the pointer is over the target and `fn(null, { active: false })` when it leaves.

### 3. Events

```js
VTT.emit('highlight', { id: 'goblin-1' });
VTT.on('highlight', function (data) { /* ... */ });
```

Events are a short shared log (last 60). They are delivered to clients that are online; there is no guarantee. Never use them to change state: use the transfer above, or write to the widget's own state.

## Example: fate token pool and character sheet

Both are included: `widgets/pool.html` ("Pula tokenów losu") and `widgets/sheet.html` ("Karta postaci").

1. Add one pool and two sheets. The sheet's manifest has `"accepts": ["fate-token"]` and `"exports": ["*"]`.
2. Unlock the pool and sheet A (padlock) if players should move coins. The GM can always.
3. Drag a coin from the pool onto sheet A: the pool loses a coin and the sheet's `fate` goes up by one, in one transaction. Drag a coin from the sheet strip back to the pool to return it.

## Player widgets

Two kinds of widgets live in the same `state.json`:

- **Table widget** (`owner` empty): one instance of the data. The GM adds it, the eye shows it to players, the padlock lets them write. A position on a player's desktop is not the GM's position.
- **Own widget** (`owner` = the player's `pid`): the player adds it with **+ Widget** (the list leaves out `gm_only` types). On that player's table the GM gets the same button and the same list. Only that player and the GM, in that player's tab, see the window and the data. While private, it does not enter the GM's grid, the saved layouts or the GM's free spots, and the party monitor and initiative on the GM side do not read cards a player placed only for themselves. The server sets `editable: true` and `visible: true`; the padlock and the eye do not apply.

On an own widget the player has close, rename (double-click) and the sharing eye, but no visibility eye, padlock or alias. They can pick a file from `files/` in it (a PDF, image, map, sheet template) but cannot upload, create folders or delete files. The limit is 60 table widgets and, separately, 20 own widgets per player. An own widget does not open the chat or the table log and cannot set the banner.

### Sharing an own widget

An own widget carries an **eye with a menu** on its bar (not the GM's visibility eye). The menu has three entries:

- **Only me (private)** — the initial state: only you and the GM, in your tab, see the widget.
- **Show to the GM** — the widget lands on the first free spot of the shared grid on the GM's table. The GM can move it, resize it and edit its data without asking for consent.
- **Show everyone at the table** — everybody sees the widget. On each player's desktop it lands on the first free cell of their own layout.

Other players can **never** edit such a widget: they get a read-only view (`VTT.canEdit` is `false` for them) and cannot close or rename it. The owner and the GM always can. The GM may also change or revoke the sharing without the player's consent — the same eye menu is on the GM's table. A shared widget occupies cells of the shared grid (it blocks shrinking, and saved layouts only clamp it to the new size instead of shelving it). Revoking the share removes it from the GM's table and from the other players' screens; for the owner nothing changes.

Colors tell where a widget comes from:

- **Golden gradient bar and a golden glow** — a widget shown by the GM (in the player view).
- **Greenish glow** with the regular bar — a widget shared by a player. In the forest theme the glow is violet, since green would blend into the theme. The badge next to the title says whose it is: `with GM` or `at table` for the owner, the owner's name for everybody else.

## Visibility, lock and permissions

Each widget header has:

- **Eye** (GM): open = players see the widget in the same grid position; closed = hidden. A hidden widget (and its data) is not even sent to players.
- **Padlock** (GM): open = players may write the widget's data (`VTT.canEdit` is true for them); closed = read only. The GM always can.
- **@** (GM): shows and changes the alias (`a-z 0-9 _ -`) used in `@alias.field` and `VTT.read`.
- **minimize**: the widget leaves the desktop and stays on the bottom bar; a click restores it in the same cells and brings it to the front. Local to your screen.
- **maximize**: fills the desktop between the top bar and the widget bar. Local to your screen.

Double-click the title to rename (GM, and the player on their own widget).

## Layout, ready-made layouts and the shelf

A cell is always 16×16 px, with no gap. The desktop fills the window and the cells stay hidden. At a width of 1024 px or more there are as many columns as fit. Below 1024 px the column count stays at 64, and the board scrolls sideways when something sticks out. Rows fill the window and grow when a widget moves further down. There is no manual column or row counter. Resizing the window does not move widgets.

There is no layout edit mode: **drag a widget by its header** and **resize it with the right edge, bottom edge or bottom-right corner**, at any time, snapping to the grid. While you move or resize, the grid is barely visible and the target cell is shown. Dropping a widget on another one does **not** push it aside: windows may overlap. The one in front is the one you grab, restore from the bottom bar, or that calls `VTT.focus()`. A widget cannot be resized below about 8×6 cells.

A new widget lands in the **first free spot**: from the left, row by row, in the columns on screen (or in the 64 columns on a narrow screen), with one empty cell between it and the grid edges and the other windows. It drops down only when that width has no rectangle free.

The bottom bar lists widgets the way a taskbar does. A button is as wide as its label. An open window has a rounded-rectangle icon beside the name; a minimized one has a flat underscore. A click brings a covered widget to the front. A minimized widget stays only on that bar.

The GM has **My table | Player list** on the top bar. The list opens other players' tables when there are any. An inactive player (not the GM) has a close mark in that list. It removes their profile and widgets, including the character sheet. An active player cannot be removed. If they log in during the removal or later with the same name, they get an empty profile and a blank sheet.

- **GM**: the table arrangement is shared, and the eye, padlock and ready-made layouts act on it.
- **Player**: the GM's coordinates are not used. A widget the GM shows (eye, or taken off the shelf) and the player's own new widget land on the **first free cell of that player's desktop** (from the left, row by row, within that player's desktop width, with one empty cell from the edges and from other windows; when there is no room, a row is added for that player only). The size comes from the widget at the moment it is placed. Positions are stored in the player's profile (`ui.grid`): moving or resizing a widget on the GM side does not touch the player's copy, and a widget that already sits there and stays visible keeps the place the player gave it. Hiding a widget with the eye or the shelf drops the stored position, so the next time it is shown it looks for a free spot again. **Reset my layout** clears the positions and arranges everything the player currently sees again (it does not bring back the GM's coordinates). From the player list the GM arranges that player's desktop the same way, and can add a widget for them with the same **+ Widget** button and the same list the player sees.
- **Ready-made layouts (GM)**: the pills in the top bar (for example `Narration | Combat | Map`). The `+` button saves the current arrangement under a new name; a click on a pill switches everybody to it at once. A layout stores for each widget: position, eye (shown or hidden) and padlock, and the grid size. For the active layout a `*` means "changed since saved". Then the arrows button overwrites the layout with the current state; the pencil renames it and the cross deletes it. At most 20 layouts.
- **Shelf**: switching to a layout moves the widgets that are not in it off the board. They keep their data, are not visible to players and do not take any place, so different layouts can use the same cells. The GM sees them as dashed buttons on the bottom bar; a click puts the widget in the first free spot, with the same one-cell gap, without pushing the others. Minimize and maximize stay local to each screen and are not part of layouts.

**Macros** (`macros.html`) has three tabs. **All** lists sheet rolls (`data-roll`; an empty `data-roll` reads the die from the field beside it, as with a Mörk Borg weapon) and custom macros, grouped by sheet section. **Custom** is only the ones you built, with a key shortcut. **Add new** builds a macro from dice, a flat number and sheet fields, including `+@bonus?@box`. Search sits on the list and on the field picker. A formula `@field` is read as `@alias.field` (or `@{alias.field}` when the alias contains `-`). With more than one sheet the name is prefixed with the alias; a second widget of the same title gets an alias ending in `-2`. The shortcut still works while the widget is minimized: the desktop hears the key. Holding it does not repeat the roll, and there is a short gap after release. It stays quiet while a text field is focused.

**Cards** (`cards.html`): players see the thumbnail strip, the same as the GM. When the GM shows a new card, it comes to the front for the player with an animation, and the cards widget is focused (`VTT.focus()`), including when it was minimized.

The **character sheet** takes its colours from the table theme. After loading any template except L5R, the widget calls `VTT.injectVttStyles()`: fields, lists, buttons and dialogs share one look, an input always has a border, and the font is the table font. The L5R sheet (`l5r_5e.html`) does not get that call and stays as it was. Where a weapon or armor list is closed (Shadowdark v2, Neuroshima armor), there is a way to type your own item. The previous sheet files are in `tables/mode_2/archive/templates/`.

In the table manager, on a widget-table card, **Widgets** opens the list of types (built-in and files from `files/widgets`). Unchecking hides that type from the menu and from the desktop. The data stays in `data/state.json`. The disabled list is `data/disabled-widgets.json` and survives a table update.

## Files (assets)

The **Files** panel (GM) is a small file browser for `files/`. Accepted types: `.pdf`, `.html`, `.json`, `.jpg`, `.jpeg`, `.png`, `.gif`, `.webp` (max 20 MB). No SVG, no scripts. Drag files onto the panel to upload.

- The **Files** panel and uploads are GM only. A player can pick an existing file for their own widget (a read-only browser), and widgets show any file through `VTT.assets.url`. `VTT.assets.upload` and `VTT.assets.remove` work from a table widget on the GM's own view. `remove` does not delete the shared library.
- Widgets you want in the **+ Widget** menu go to `files/widgets/*.html`.
- Character sheet templates go anywhere, for example `files/templates/`.

The **PDF** widget shows the file the GM picked (a path in the widget data) in the browser's native PDF viewer. **PDF - legacy device** draws the same files with pdf.js (the same approach as mode_1's bottom panel) and works on older tablets, such as a 2015 iPad. In both, every player can also open a PDF from their own disk. The file stays in that browser's IndexedDB. Only the list of names (`pdfs` in the profile) is stored on the server, so on another computer the row is greyed out until the file is there locally.

The name at login is required. It decides the profile `data/profiles/<pid>.json`: the player's own layout, minimized widgets and the local PDF list. On entry the server overwrites the browser copy. The GM picks a player's table from "Player list" and can rearrange widgets there and edit data (including that player's `priv:` keys). Names saved in this browser come back as a list; "New player" adds another one.

## Using an old template as a character sheet

The sheet widget loads the same HTML templates as mode_1 (`data-field`, `data-roll`, `data-roll-label`, `data-roll-check`, `@field`, `+@a?@b`). The mode_1 files are in `tables/mode_1/backend/assets/templates/`, and the desktop copy is in `tables/mode_2/files/templates/`. As GM, add "Karta postaci" and pick a template from the dropdown. Field values live in the widget data under the field's name, so other widgets can read them (`@{karta-a.str}`). The names `template` and `fate` are reserved.

Template scripts are stripped by default. A template can explicitly enable them with `<meta name="vtt-template-scripts" content="enabled">`; the widget then runs local `<script>` blocks without `src` using the same API as mode_1: `vtt.root`, `vtt.fields`, `getField`, `setField`, `onFieldChange`, `onMount` and `onDestroy`. `setField` respects the widget lock/permissions. `<iframe>`, `<link>` and external scripts are still stripped, and template styles are kept. The `data-roll-check` attribute understands `lte` and `gte`.

If the player does not yet have a field in the widget data, a non-empty `value` attribute (and `checked` on a checkbox) is stored the first time the template opens. A list option with `data-set` in the form `field=value|field2=value` writes those fields when the choice changes.

The sheet widget calls `VTT.injectVttStyles()` after loading a template, except when the file path contains `l5r`. Template styles stay, and fields, buttons and lists still take the table border and font. The originals of the rebuilt sheets are in `tables/mode_2/archive/templates/`.

## Security rules

- Widgets run without `allow-same-origin`, with a CSP (`default-src 'none'`) that blocks `fetch`, XHR, WebSocket, forms and nested frames. Only images, media and fonts may load from other origins. They cannot reach the session, the DOM of the table, or other widgets directly.
- Uploaded files are served only through the API with `X-Content-Type-Options: nosniff`; HTML gets `Content-Security-Policy: sandbox`.
- The server enforces everything: GM-only actions, `gm_only`, widget ownership, visibility, lock, upload type, path traversal, singleton.
- Still: only use widgets from people you trust. A malicious widget can spoof what its own window shows.

## Running mode_2

Development (two terminals):

```bash
cd tables/mode_2 && php -S localhost:8080
cd tables/mode_2/frontend && npm install && npm run dev   # http://localhost:5173
```

There is no login in dev (no `.env` and a localhost client). The bottom-right button switches GM and player. Dev data: `tables/mode_2/data/state.json`.

The dev colour scheme for both tables is `VTT_COLOR_SCHEME` in the repo-root `.env`: 1 crimson, 2 ember, 3 forest, 4 ocean, 5 violet. An unknown number means crimson. Fate dice and L5R dice are always available; `VTT_ENABLE_L5R` does not turn them on in mode_2.

Production: run `scripts\build_mode2.bat`. The package always includes `widgets/l5r` plus the `fate-die.html` and `l5r.html` widgets. Edit `VTT_PASSWORD`, `VTT_GM_PASSWORD`, `VTT_LANGUAGE`, optional `VTT_COLOR_TEMPLATE` (`crimson`, `ember`, `forest`, `ocean`, `violet`) and, for the shared library, `VTT_GLOBAL_ASSETS=1` plus `VTT_GLOBAL_ASSETS_PATH` in `build\mode_2\.env`. Upload the contents of `build/mode_2/` (PHP 7.4+). `data/` and `files/` must be writable. State, rolls and uploads stay in `data/` and `files/`.

Table Manager copies that package to `current-source/mode_2` together with `widgets/l5r`. A commit of mode_2 sources bumps the shared `VERSION` and rebuilds mode_1 as well. The owner attaches global assets when creating the table or in its settings.
