/**
 * The menubar and its floating dialogs.
 *
 * One lil-gui panel with twenty folders was a list, not a workspace: the
 * folder you wanted was always scrolled off, and two panels you wanted to
 * watch at once could not both be open. So the sections become dialogs --
 * one per menubar entry, each draggable, collapsible and closable, each
 * remembering where it was put.
 *
 * DOM only, no three.js: the dialog hands back a container element and the
 * caller fills it (with a lil-gui instance, or anything else).
 */

const PERSIST = 'sewing.dockui.v1';

function loadState() {
  try { return JSON.parse(localStorage.getItem(PERSIST)) || {}; } catch { return {}; }
}

export class MenuBar {
  /**
   * @param {object} [opts]
   * @param {HTMLElement} [opts.mount]  where the bar and dialogs are attached
   * @param {boolean} [opts.persist]    remember position and open state
   * @param {number} [opts.reserveRight]  px of the right edge a dialog should
   *   not be dropped on by default (the panel that has not moved here yet)
   * @param {string} [opts.brand]  the leftmost cell of the bar. It used to be
   *   the word "bodice", hard-coded here -- which made a generic UI module
   *   know what garment the app makes, and lied the moment you drafted a
   *   skirt. It is the open document's name now; see `setBrand`.
   */
  constructor({ mount = document.body, persist = true, reserveRight = 0, brand = '' } = {}) {
    this.mount = mount;
    this.persist = persist;
    this.reserveRight = reserveRight;
    this.state = persist ? loadState() : {};
    this.dialogs = new Map();
    this.menus = new Map();
    this.toolbars = new Map();
    // above lil-gui's autoplaced panel, which sits at 1001
    this.topZ = 1100;

    // A menu closes on the next click anywhere else, and on Escape. Captured
    // on the document rather than on the popup, because the click that
    // dismisses a menu is by definition one the menu did not receive.
    addEventListener('pointerdown', (ev) => {
      // Not every pointerdown has an Element for a target -- the document
      // itself can be one -- and `closest` is an Element method, so the
      // unguarded version threw out of a capture-phase listener.
      // `.has-menu`, not `.menubar-item.has-menu`: a toolbar's dropdown wears
      // the same marker on a `.tool-item`, and the narrower selector closed
      // the menu on the pointerdown of the very button whose click then
      // reopened it -- a dropdown that could not be dismissed by pressing it
      // again (todos/cutting-table-dialog-spec.md section 4).
      const t = ev.target instanceof Element ? ev.target : null;
      if (!t || !t.closest('.menu-pop, .has-menu')) this.closeMenus();
    }, true);
    addEventListener('keydown', (ev) => { if (ev.key === 'Escape') this.closeMenus(); });

    this.el = document.createElement('div');
    this.el.className = 'menubar';
    this.el.innerHTML = '<span class="menubar-brand"></span>';
    this.brandEl = this.el.querySelector('.menubar-brand');
    this.setBrand(brand);
    mount.appendChild(this.el);
  }

  /**
   * Name the open document in the leftmost cell of the bar -- where every
   * editor puts it, and where this program had a constant instead.
   *
   * Empty text leaves the cell out of the layout entirely rather than
   * standing there as a blank gap the width of its padding.
   */
  setBrand(text) {
    const s = text == null ? '' : String(text);
    if (this.brandEl.textContent === s) return;      // called once per HUD paint
    this.brandEl.textContent = s;
    this.brandEl.style.display = s ? '' : 'none';
    this.brandEl.title = s;                          // in full, when it is elided
  }

  _save() {
    if (!this.persist) return;
    try { localStorage.setItem(PERSIST, JSON.stringify(this.state)); } catch { /* private mode */ }
  }

  /** Raise a dialog above the others, and keep that the stacking order. */
  raise(dlg) { dlg.el.style.zIndex = String(++this.topZ); }

  /**
   * Add a menubar entry with a dialog behind it. Clicking the entry opens the
   * dialog, or closes it if it is already open.
   *
   * @param {object} opts
   * @param {string} opts.id      stable key for the remembered position
   * @param {string} opts.label   the menubar entry
   * @param {string} [opts.title] the dialog's own title (defaults to the label)
   * @param {string} [opts.hint]  what the section is for: a tooltip on the
   *   title and on the entry, NOT more words in the title bar
   * @param {number} [opts.width] dialog width in px
   * @param {number} [opts.x]     default position, if nothing is remembered
   * @param {number} [opts.y]
   * @param {boolean} [opts.open] open on first run
   * @param {boolean} [opts.entry] false for a dialog that NOTHING on the bar
   *   lists: no entry, no menu item. The window is opened by an action
   *   instead -- `1. lay the pieces out [J]` opens the arranging window as
   *   part of laying the pieces out -- and it is only safe where the dialog
   *   is pinned while it matters, because an unlisted window that can be
   *   closed is a window a person cannot get back
   *   (todos/arrange-dialog-spec.md sections 1 and 2).
   * @returns {Dialog}
   */
  dialog(opts) {
    const dlg = new Dialog(this, opts);
    this.dialogs.set(opts.id, dlg);
    if (opts.entry === false) return dlg;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = opts.label;
    btn.addEventListener('click', () => dlg.toggle());
    if (opts.menu) {
      // The entry lives in a menu rather than on the bar. The dialog itself
      // is unchanged -- same id, same remembered position, same toggle -- so
      // moving an entry under a menu does not move the window it opens.
      opts.menu._addItem(dlg, btn);
    } else {
      btn.className = 'menubar-item';
      this.el.appendChild(btn);
    }
    if (opts.hint) btn.title = opts.hint;
    dlg.button = btn;
    dlg._syncButton();

    return dlg;
  }

  /**
   * Add a menubar entry that opens a small menu of dialogs rather than one
   * dialog. `MenuBar.dialog({ ..., menu })` puts an entry inside it.
   *
   * The bar is flat, and the migration out of the single lil-gui panel has
   * eleven sections still to come: fifteen entries in one row is the panel's
   * own fault one level up -- the one you want scrolled off the edge. A menu
   * groups the ones that belong together (the two drop tests) without taking
   * away what the dialogs are for: each still opens, moves and closes on its
   * own, and two of them can be watched side by side.
   *
   * @param {object} opts
   * @param {string} opts.id     stable key (reserved; menus remember nothing yet)
   * @param {string} opts.label  the menubar entry
   * @returns {Menu}
   */
  menu(opts) {
    const m = new Menu(this, opts);
    this.menus.set(opts.id, m);
    return m;
  }

  /**
   * Add a toolbar: a strip under the bar, holding the tools of whatever is on
   * screen rather than a section's numbers.
   *
   * It is not a dialog and shares nothing with one. It does not move, does not
   * collapse and remembers nothing, because a toolbar is where a thing is and
   * a dialog is where you put it. What it does share is the popup: its
   * dropdowns are `MenuBar.menu({ host })`, the same `.menu-pop` with the same
   * close-on-click-anywhere, rather than a second one to keep in step
   * (todos/cutting-table-dialog-spec.md sections 2 and 4).
   *
   * @param {object} opts
   * @param {string} opts.id  stable key (reserved; a toolbar remembers nothing)
   * @returns {Toolbar}
   */
  toolbar(opts) {
    const t = new Toolbar(this, opts);
    this.toolbars.set(opts.id, t);
    return t;
  }

  /** Close every open menu. A menu is transient: it never survives a click. */
  closeMenus(except = null) {
    for (const m of this.menus.values()) if (m !== except) m.close();
  }

  /** Close every dialog -- the "give me the garment back" gesture. */
  closeAll() { this.closeMenus(); for (const d of this.dialogs.values()) d.close(); }
}

/**
 * A menubar entry that drops a short list of dialogs, of commands, or of both.
 *
 * It holds no state of its own: the entries are the same `Dialog`s, opened
 * and closed the same way, plus `command` entries, which hold no state at all.
 * The menu is transient -- it closes on the next click, on Escape, and on
 * choosing something -- so it is never a place the person has to tidy up
 * afterwards.
 */
class Menu {
  /**
   * @param {HTMLElement} [opts.host]  where the entry's own button goes, and
   *   with it which class it wears: the bar by default, or a toolbar's strip
   *   (`MenuBar.toolbar`). The popup is the same either way, and so is the
   *   dismissal, which is handled on the document by `MenuBar`.
   */
  constructor(bar, { id, label, host = null, className = 'menubar-item has-menu' }) {
    this.bar = bar;
    this.id = id;
    this.items = [];
    this.isOpen = false;

    this.btn = document.createElement('button');
    this.btn.className = className;
    this.btn.type = 'button';
    this.btn.textContent = label;
    this.btn.addEventListener('click', () => this.toggle());
    (host || bar.el).appendChild(this.btn);

    this.pop = document.createElement('div');
    this.pop.className = 'menu-pop';
    this.pop.style.display = 'none';
    bar.mount.appendChild(this.pop);
  }

  _addItem(dlg, btn) {
    btn.className = 'menu-item';
    // Choosing something closes the menu, whichever way the choice went:
    // a menu that stays open after a pick is a menu you then have to dismiss.
    btn.addEventListener('click', () => this.close());
    this.pop.appendChild(btn);
    this.items.push(dlg);
    dlg.menu = this;
  }

  /**
   * An entry that DOES something instead of opening a dialog.
   *
   * The bar's other menus group windows full of numbers. These group actions:
   * `1. lay the pieces out [J]`, `export the pattern as SVG [P]` -- things
   * that happen once, when picked. Wrapping each one in a one-button dialog
   * would have cost two clicks and a window to close, so the entry fires
   * directly (todos/action-menus-spec.md section 3).
   *
   * A command has no open state, which is three small consequences and not
   * one: it is not pushed onto `items`, so `_sync` cannot count it and a menu
   * of commands alone is never lit; it never carries the dot that means "this
   * dialog is already on screen"; and the key, if it has one, goes in the
   * label in brackets, where the panel's buttons wrote it and where a person
   * actually reads it.
   *
   * @param {object} opts
   * @param {string} opts.label  the entry, key in brackets if it has one
   * @param {function} opts.run  what picking it does
   * @param {string} [opts.hint] a tooltip: what it does, in full
   * @returns {HTMLButtonElement}
   */
  command({ label, run, hint = '' }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'menu-item';
    btn.textContent = label;
    if (hint) btn.title = hint;
    // Closed FIRST, then run: an action that opens a file picker or throws
    // would otherwise leave the menu standing over the page it changed.
    btn.addEventListener('click', () => { this.close(); run(); });
    this.pop.appendChild(btn);
    return btn;
  }

  _sync() {
    this.btn.classList.toggle('on', this.items.some((d) => d.isOpen));
  }

  open() {
    this.bar.closeMenus(this);
    this.isOpen = true;
    this.pop.style.display = 'block';
    // Measured from the button, not computed from an entry count: the bar
    // scrolls sideways when it is narrow, so the entry is not where its
    // index says it is.
    const r = this.btn.getBoundingClientRect();
    this.pop.style.top = `${Math.round(r.bottom)}px`;
    this.pop.style.left = `${Math.round(Math.min(r.left, innerWidth - this.pop.offsetWidth - 8))}px`;
    this.btn.classList.add('open');
  }

  close() {
    this.isOpen = false;
    this.pop.style.display = 'none';
    this.btn.classList.remove('open');
  }

  toggle() { if (this.isOpen) this.close(); else this.open(); }
}

/**
 * A strip under the menubar, holding the tools of whatever is on screen.
 *
 * It exists because the cutting table's thirteen controls are three different
 * things wearing one shape: eight tools, the selected tool's own setting, and
 * eight commands and numbers belonging to no tool. A tool is picked constantly
 * and is not a number, so it is a button on a strip and not a row in a window
 * (todos/cutting-table-dialog-spec.md section 2).
 *
 * It is shown only while there is something to use it on, and `--toolbar-h`
 * is how the rest of the page knows: the HUD and the lil-gui panel both start
 * at `calc(var(--bar-h) + var(--toolbar-h))`, so a toolbar SHIFTS them rather
 * than covering their first row. One variable rather than three callers.
 */
class Toolbar {
  constructor(bar, { id }) {
    this.bar = bar;
    this.id = id;
    this.tools = new Map();
    this.visible = false;

    this.el = document.createElement('div');
    this.el.className = 'toolbar';
    this.el.style.display = 'none';
    bar.mount.appendChild(this.el);
  }

  /**
   * A tool: a button that is pressed to choose it and stays lit while it is
   * chosen.
   *
   * @param {object} opts
   * @param {string} opts.id      the value `select` sets
   * @param {string} opts.label   the tool's NAME. What the gesture is goes in
   *   the hint: a button has no room for a sentence, and a name with its
   *   explanation inside it is the habit this project is undoing
   *   (todos/arrange-dialog-spec.md section 6).
   * @param {string} [opts.hint]  the gesture, as a tooltip
   * @param {function} opts.run   called with the id when it is pressed
   */
  tool({ id, label, hint = '', run }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tool-item';
    btn.textContent = label;
    if (hint) btn.title = hint;
    btn.addEventListener('click', () => run(id));
    this.el.appendChild(btn);
    this.tools.set(id, btn);
    return btn;
  }

  /** Light the chosen tool, and only it. */
  select(id) {
    for (const [k, btn] of this.tools) btn.classList.toggle('on', k === id);
  }

  /**
   * A dropdown on the strip: the same popup the bar's menus use, so a
   * dropdown of commands and dialogs is not a second thing to maintain.
   */
  menu({ id, label }) {
    return this.bar.menu({ id, label, host: this.el, className: 'tool-item has-menu' });
  }

  /**
   * Show or hide the strip, and tell the page its height.
   *
   * Derived, never remembered: a toolbar belongs to what is on screen, and the
   * caller pushes that from its own paint the way `Dialog.setPinned` is pushed
   * (todos/cutting-table-dialog-spec.md section 1).
   */
  setVisible(v) {
    const on = !!v;
    if (on === this.visible) return;          // called once per HUD paint
    this.visible = on;
    this.el.style.display = on ? 'flex' : 'none';
    // Read back rather than assumed: the strip's height is its buttons' and
    // its padding's, and a label that wraps would make a constant here a lie.
    const h = on ? this.el.offsetHeight : 0;
    document.documentElement.style.setProperty('--toolbar-h', `${h}px`);
  }
}

class Dialog {
  constructor(bar, { id, label, title = label, hint = '', width = 430, x, y, open = false }) {
    // Pinned means the x is not there and `close` refuses: a window whose
    // section still has something on screen to work on. `setPinned`.
    this.pinned = false;
    this.bar = bar;
    this.id = id;
    const saved = bar.state[id] || {};

    this.el = document.createElement('section');
    this.el.className = 'dlg';
    this.el.style.width = `${width}px`;
    this.el.innerHTML = `
      <header class="dlg-bar">
        <button class="dlg-fold" type="button" title="collapse / expand">▾</button>
        <span class="dlg-title"></span>
        <button class="dlg-close" type="button" title="close">×</button>
      </header>
      <div class="dlg-body"></div>`;
    const titleEl = this.el.querySelector('.dlg-title');
    titleEl.textContent = title;
    // A title is a NAME. `.dlg-title` clips at the width of the dialog with an
    // ellipsis, so a title that explains itself loses the explanation first:
    // `the cloth itself -- shared by every test` measured 379 px into a 357 px
    // bar and read `...shared by every te`. What a section is for goes in the
    // hint, which is a tooltip on the title and on the entry that opens it.
    this.hint = hint;
    if (hint) titleEl.title = hint;
    this.titleEl = titleEl;
    this.body = this.el.querySelector('.dlg-body');
    this.foldBtn = this.el.querySelector('.dlg-fold');
    this.closeBtn = this.el.querySelector('.dlg-close');

    // Where it goes if nothing was ever dragged: stacked down the right side,
    // clear of the HUD on the left.
    // Nothing remembered yet: cascade, so a dialog opened second does not sit
    // exactly on top of the first and look like it never opened.
    const n = bar.dialogs.size;
    this.x = saved.x ?? x ?? Math.max(12, innerWidth - width - 24 - bar.reserveRight - n * 30);
    this.y = saved.y ?? y ?? 46 + n * 30;
    this.collapsed = saved.collapsed ?? false;
    this.isOpen = saved.open ?? open;

    this._place();
    this._applyFold();
    this.el.style.display = this.isOpen ? 'block' : 'none';
    bar.mount.appendChild(this.el);
    bar.raise(this);

    this.el.addEventListener('pointerdown', () => bar.raise(this));
    this.foldBtn.addEventListener('click', () => this.setCollapsed(!this.collapsed));
    this.closeBtn.addEventListener('click', () => this.close());
    this._dragFrom(this.el.querySelector('.dlg-bar'));
  }

  _place() {
    this.el.style.left = `${Math.round(this.x)}px`;
    this.el.style.top = `${Math.round(this.y)}px`;
    // A dialog dragged down the screen scrolls its contents rather than
    // running off the bottom edge, where the last controls are unreachable.
    const bar = this.el.querySelector('.dlg-bar').offsetHeight || 34;
    this.body.style.maxHeight = `${Math.max(120, innerHeight - this.y - bar - 12)}px`;
  }

  _applyFold() {
    this.body.style.display = this.collapsed ? 'none' : '';
    this.el.classList.toggle('collapsed', this.collapsed);
    this.foldBtn.textContent = this.collapsed ? '▸' : '▾';
  }

  _syncButton() {
    if (this.button) this.button.classList.toggle('on', this.isOpen);
    // The menu's own entry lights up while any dialog under it is open, so
    // the bar still says what is on screen without being opened first.
    if (this.menu) this.menu._sync();
  }

  _remember() {
    this.bar.state[this.id] = { x: this.x, y: this.y, collapsed: this.collapsed, open: this.isOpen };
    this.bar._save();
  }

  /** Drag by the title bar, clamped so the bar can always be grabbed again. */
  _dragFrom(handle) {
    handle.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('button')) return;      // fold and close are not handles
      ev.preventDefault();
      handle.setPointerCapture(ev.pointerId);
      const dx = ev.clientX - this.x;
      const dy = ev.clientY - this.y;
      const move = (e) => {
        const w = this.el.offsetWidth;
        this.x = Math.min(Math.max(e.clientX - dx, 8 - w + 60), innerWidth - 60);
        this.y = Math.min(Math.max(e.clientY - dy, 0), innerHeight - 24);
        this._place();
      };
      const up = () => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        this._remember();
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
    });
  }

  /**
   * Rename the dialog. Still a NAME, not a sentence -- the constructor's note
   * about what gets clipped applies to whatever is set here.
   *
   * It exists because a section can rename itself: the body measurements are
   * `measurements (cm)` or `measurements (in)` and the form is destroyed and
   * rebuilt on every unit change, so the unit is in the title the same way
   * `setBrand` puts the document's name on the bar rather than a constant.
   * The entry that opens the dialog keeps its own label, which is the name of
   * the section and does not move.
   */
  setTitle(text) {
    const s = text == null ? '' : String(text);
    if (this.titleEl.textContent === s) return;
    this.titleEl.textContent = s;
    if (!this.hint) this.titleEl.title = s;   // ...so a clipped name is readable
  }

  /**
   * Refuse to close while the section still has work on screen.
   *
   * The x is REMOVED rather than disabled: a dead button is a thing a person
   * presses twice and then wonders about, and the fold button next to it is
   * the gesture that actually gives the garment the screen back. Collapsing is
   * untouched by the pin, which is what the user asked for: *"The window
   * cannot be closed while there are pieces that can be moved or selected, but
   * can be collapsed"* (2026-11-29, todos/arrange-dialog-spec.md section 2).
   *
   * Pinned is never remembered. It is derived from what is in hand, pushed
   * from the HUD paint, so the state that releases it does not have to know
   * the window exists.
   */
  setPinned(v) {
    const p = !!v;
    if (p === this.pinned) return;            // called once per HUD paint
    this.pinned = p;
    this.closeBtn.style.display = p ? 'none' : '';
    this.el.classList.toggle('pinned', p);
  }

  setCollapsed(v) { this.collapsed = !!v; this._applyFold(); this._remember(); }

  open() {
    this.isOpen = true;
    this.el.style.display = 'block';
    // A dialog dragged off-screen, or left behind by a window resize, comes
    // back where it can be reached.
    this.x = Math.min(this.x, innerWidth - 60);
    this.y = Math.min(this.y, innerHeight - 24);
    this._place();
    this.bar.raise(this);
    this._syncButton();
    this._remember();
  }

  close() {
    if (this.pinned) return;                  // setPinned
    this.isOpen = false;
    this.el.style.display = 'none';
    this._syncButton();
    this._remember();
  }

  toggle() { if (this.isOpen) this.close(); else this.open(); }
}
