// ==UserScript==
// @name         ChatGPT/Claude/Gemini Bulk Chat Deleter
// @namespace    https://github.com/BulkChatDeleter
// @version      1.5.0
// @description  Batch delete ChatGPT, Claude, DeepSeek, Grok and Google AI Mode conversations, plus Gemini chats and Notebooks from the Gemini page.
// @author       KiraKiraAyu（原作者）/ ppanphper 修改
// @match        https://chatgpt.com/*
// @match        https://gemini.google.com/*
// @match        https://claude.ai/*
// @match        https://chat.deepseek.com/*
// @match        https://grok.com/*
// @match        https://www.google.com/search*
// @grant        none
// @run-at       document-idle
// @license      MIT
// @homepage     https://github.com/ppanphper/tampermonkey-scripts
// @updateURL    https://raw.githubusercontent.com/ppanphper/tampermonkey-scripts/main/bulk-chat-deleter/bulk-chat-deleter.user.js
// @downloadURL  https://raw.githubusercontent.com/ppanphper/tampermonkey-scripts/main/bulk-chat-deleter/bulk-chat-deleter.user.js
// ==/UserScript==

(async function BulkChatDeleter() {
  "use strict";

  const PLATFORM = (() => {
    const h = location.hostname;
    if (h === "chatgpt.com") return "chatgpt";
    if (h === "gemini.google.com") return "gemini";
    if (h === "claude.ai") return "claude";
    if (h === "chat.deepseek.com") return "deepseek";
    if (h === "grok.com") return "grok";
    // Switching between Google search tabs reloads the page, so only AI Mode
    // (udm=50) pages run the script.
    if (
      h === "www.google.com" &&
      new URLSearchParams(location.search).get("udm") === "50"
    )
      return "google";
    return null;
  })();

  if (!PLATFORM) {
    console.log("[BCD] Not a supported platform, exiting");
    return;
  }

  console.log(`[BCD] Running on platform: ${PLATFORM}`);

  const CONFIGS = {
    chatgpt: {
      // ChatGPT renders a narrow app rail (nav.group/sidebar-rail) before the
      // chat history nav. It is visible but holds no chats, so prefer the nav
      // that contains conversation links and never fall back to the rail.
      sidebar: [
        'nav[aria-label="Chat history"]',
        'nav:has(a[href^="/c/"])',
        'nav[class*="sidebar"]:not([class*="sidebar-rail"])',
        'nav:not([class*="sidebar-rail"])',
      ],
      // The sidebar nav is server-rendered and visible about a second before
      // React hydrates it. Inserting the toolbar in between freezes the page,
      // so a sidebar only counts once React has claimed it.
      waitForHydration: true,
      item: [
        '.sidebar-item:has(a[href^="/c/"])',
        'div[data-sidebar-archive-chatgpt-id]:has(a[href^="/c/"])',
        'li.list-none:has(a[href^="/c/"])',
        'li[data-sidebar-item="true"]',
        'nav li:has(a[href*="/c/"])',
        "nav li.list-none",
      ],
      itemLink: ['a[href^="/c/"]', 'a[href*="/c/"]'],
      menuTrigger: [
        'button[aria-haspopup="menu"]',
        'button[aria-label="Chat actions"]',
        'button[aria-label*="actions" i]',
        "button[data-conversation-options-trigger]",
        'button[data-testid$="-options"]',
        'button[aria-label*="options" i]',
        "button.__menu-item-trailing-btn",
      ],
      // The current menu has no test ids; Delete is the only `text-danger`
      // item and the dialog's only submit button, in every UI language. No
      // textMatch, so each selector must match nothing but the target.
      deleteMenuItem: {
        selectors: [
          '[role="menuitem"].text-danger',
          '[role="menuitem"][data-testid*="delete"]',
        ],
      },
      confirmButton: {
        selectors: [
          'button[data-testid="delete-conversation-confirm-button"]',
          '[role="dialog"] button[type="submit"]',
        ],
      },
      toolbarPrepend: true,
      toolbarAnchor: [
        'nav[aria-label="Chat history"] > div:first-child',
        "nav > div:first-child",
      ],
      stepDelay: 150,
      deletionDelay: 300,
      waitGoneTimeout: 15000, // ChatGPT takes ~6.5s to remove item from DOM
    },

    gemini: {
      sidebar: [
        "bard-sidenav", // actual 288px sidebar panel
        '[data-test-id="bard-sidenav-container"]', // fallback (full-page wrapper)
      ],
      item: [
        'gem-nav-list-item[data-test-id="conversation"]',
        '[data-test-id="conversation"]',
        "mat-list-item",
      ],
      itemLink: ["a[mat-list-item]", 'a[href^="/app/"]', "a"],
      menuTrigger: [
        '[data-test-id="actions-menu-button"] button',
        'gem-icon-button[data-test-id="actions-menu-button"]',
        'button[aria-label*="more" i]',
        "button[matIconButton]",
        "button:has(mat-icon)",
      ],
      deleteMenuItem: {
        selectors: [
          '[data-test-id="delete-button"]',
          'gem-menu-item[value="delete"]',
          'gem-menu-item[leadingicon="delete"]',
          '[role="menuitem"]',
          "button[mat-menu-item]",
          'button[role="menuitem"]',
        ],
        textMatch: /delete/i,
      },
      confirmButton: {
        strategy: "last-dialog-button",
        selectors: [
          '[data-test-id="delete-button"]',
          '[data-testid*="delete" i]',
          "mat-dialog-container button",
          '[role="dialog"] button',
          ".cdk-overlay-container button",
          '[role="alertdialog"] button',
        ],
        textMatch: /delete/i,
      },
      // Insert before the chats expandable section inside infinite-scroller (display:block, 276px)
      // Avoids inserting into mat-nav-list which breaks Angular Material layout.
      // Accounts without chats render an empty div.chat-history in the same
      // slot instead; without it the toolbar falls back to prepending into
      // bard-sidenav, a flex row, and squeezes the whole sidebar.
      toolbarInsertBefore:
        '[data-test-id="chats-expandable-section"], infinite-scroller > .chat-history',
      toolbarAnchor: [],
      stepDelay: 400,
      deletionDelay: 800,
    },

    claude: {
      sidebar: [
        'aside[aria-label="Sidebar"]',
        'aside:has(a[href^="/chat/"])',
        'nav:has(a[href^="/chat/"])',
        "aside",
        "nav",
      ],
      // Claude: conversation items are div[data-row-key^="chat:"] > ... > a[href^="/chat/"]
      item: [
        'div[data-row-key^="chat:"]:has(a[href^="/chat/"])',
        'div.hit-row:has(a[href^="/chat/"])',
        'li:has(a[href^="/chat/"])',
        'li:has(a[href*="/chat/"])',
      ],
      itemLink: ['a[href^="/chat/"]', 'a[href*="/chat/"]'],
      menuTrigger: [
        'button[aria-haspopup="menu"]',
        'button[aria-label*="options" i]',
        'button[aria-label*="conversation" i]',
        'button[aria-label*="menu" i]',
        "div.relative.group button",
        "button:has(svg)",
      ],
      deleteMenuItem: {
        selectors: [
          '[data-testid="delete-chat-trigger"]',
          '[role="menuitem"]',
          'button[role="menuitem"]',
          '[data-value*="delete" i]',
        ],
        textMatch: /delete/i,
      },
      confirmButton: {
        // Claude's confirmation dialog has no stable button test id. Its
        // destructive action is consistently the last enabled dialog button,
        // independent of the selected UI language.
        strategy: "last-dialog-button",
        selectors: [
          '[role="alertdialog"] button',
          '[role="dialog"] button',
          '[class*="modal" i] button',
        ],
        textMatch: /delete/i,
      },
      toolbarPrepend: true,
      toolbarAnchor: [
        "nav > div:first-child",
        "nav > ul",
        "aside > div:first-child",
      ],
      stepDelay: 350,
      deletionDelay: 1500,
    },

    deepseek: {
      // DeepSeek uses hashed CSS-module class names; only the `ds-` design
      // system classes and the `/chat/s/` hrefs are stable. The sidebar has no
      // nav/aside, so match the panel whose direct child scroll area lists chats.
      sidebar: ['div:has(> .ds-scroll-area a[href*="/chat/s/"])'],
      // Each conversation row is the <a> itself.
      item: ['a[href*="/chat/s/"]'],
      itemLink: ['a[href*="/chat/s/"]'],
      menuTrigger: ['[role="button"]', ".ds-button"],
      // The delete option and confirm button are the only error-styled
      // controls, which keeps matching independent of the UI language. No
      // textMatch: every candidate matching the selectors is accepted.
      deleteMenuItem: {
        selectors: [".ds-dropdown-menu-option--error"],
      },
      confirmButton: {
        selectors: ['[role="dialog"] .ds-button--error'],
      },
      toolbarInsertBefore: '.ds-scroll-area:has(a[href*="/chat/s/"])',
      toolbarAnchor: [],
      // DeepSeek sets body text to purple and colors each element through
      // theme variables, so `color: inherit` would be unreadable.
      toolbarColor: "var(--dsw-alias-label-primary)",
      stepDelay: 300,
      deletionDelay: 800,
    },

    grok: {
      // Grok rows are <button>s without hrefs inside the "recent" section;
      // bots and projects live in sibling sections and are never targeted.
      sidebar: ['aside:has([data-reorder-item="recent"])'],
      item: [
        '[data-reorder-item="recent"] div:has(> button[draggable="true"]):has(> span button[aria-haspopup="menu"])',
      ],
      itemLink: [],
      getItemId: getReactKeyId,
      menuTrigger: ['button[aria-haspopup="menu"]'],
      // Grok only offers archive (a soft delete: DELETE
      // /rest/app-chat/conversations/soft/{id}); archived chats can be
      // restored for 30 days. Match it by icon so any UI language works.
      deleteMenuItem: {
        selectors: ['[role="menuitem"]:has(use[href*="-archive"])'],
      },
      // The confirm button comes first in the dialog and Cancel last.
      confirmButton: {
        strategy: "first-dialog-button",
        selectors: [],
      },
      toolbarInsertBefore: '[data-reorder-item="recent"]',
      toolbarAnchor: [],
      stepDelay: 300,
      deletionDelay: 800,
    },

    google: {
      // Google search AI Mode history. Class names are obfuscated; the list's
      // data-xid and each row's data-thread-id are the stable hooks.
      sidebar: ['[role="navigation"]:has([data-xid="threads-list-root"])'],
      item: [
        '[data-xid="threads-list-root"] [role="listitem"]:has(button[data-thread-id])',
      ],
      itemLink: [],
      getItemId: (el) =>
        el.querySelector("button[data-thread-id]")?.dataset.threadId,
      // The row's own button has no role attribute; "More options" is the
      // only role=button in the row.
      menuTrigger: ['button[role="button"]'],
      // The menu has no test ids and is created when it opens. Match Delete by
      // its trash icon so any UI language works.
      deleteMenuItem: {
        selectors: [
          '[role="menuitem"]:has(path[d^="M393.69-100q-33.31,0-52.46"])',
        ],
      },
      // The dialog's buttons are Cancel, then Delete.
      confirmButton: {
        strategy: "last-dialog-button",
        selectors: [],
      },
      toolbarInsertBefore: '[data-xid="threads-list-root"]',
      toolbarAnchor: [],
      stepDelay: 300,
      deletionDelay: 800,
    },
  };

  const cfg = CONFIGS[PLATFORM];

  // Gemini exposes notebooks in two places: the sidebar and the dedicated
  // "All notebooks" card view. Keep this target separate from conversations
  // so the default batch mode cannot select the wrong resource type.
  const GEMINI_NOTEBOOK_CONFIG = {
    label: "Notebook",
    pluralLabel: "Notebooks",
    item: [
      'gem-nav-list-item[data-test-id="project-item-button-gem"]',
      ".notebook-card-view .project-card",
    ],
    itemLink: ['a[href^="/notebook/"]'],
    menuTrigger: [
      'gem-icon-button[data-test-id="actions-menu-icon"] button',
      'button[aria-label="Open notebook actions menu"]',
    ],
    deleteMenuItem: {
      selectors: [
        '[data-test-id="delete-button"]',
        'gem-menu-item[value="delete"]',
        'gem-menu-item[leadingicon="delete"]',
        '[role="menuitem"]',
        "button[mat-menu-item]",
        'button[role="menuitem"]',
        "gem-menu-item",
        '[data-test-id*="delete" i]',
      ],
      textMatch: /delete/i,
    },
    confirmButton: {
      strategy: "dialog-confirm-button",
      selectors: [
        '[data-test-id="delete-button"]',
        '[data-testid*="delete" i]',
        '[role="dialog"] button',
        '[role="alertdialog"] button',
        "mat-dialog-container button",
        ".cdk-overlay-container button",
        '[data-test-id*="delete" i]',
      ],
      textMatch: /delete/i,
    },
    stepDelay: 400,
    deletionDelay: 800,
    waitGoneTimeout: 10000,
    getItems: () => {
      if (location.pathname.startsWith("/notebooks/view")) {
        return Array.from(
          document.querySelectorAll(".notebook-card-view .project-card"),
        );
      }
      return sidebarElement
        ? Array.from(
            sidebarElement.querySelectorAll(
              'gem-nav-list-item[data-test-id="project-item-button-gem"]',
            ),
          )
        : [];
    },
  };

  let activeTarget = "conversations";

  function getActiveConfig() {
    return PLATFORM === "gemini" && activeTarget === "notebooks"
      ? GEMINI_NOTEBOOK_CONFIG
      : cfg;
  }

  function getTargetItems(itemConfig = getActiveConfig()) {
    if (typeof itemConfig.getItems === "function") return itemConfig.getItems();
    return sidebarElement
      ? Array.from(sidebarElement.querySelectorAll(itemConfig.item.join(", ")))
      : [];
  }

  // Some platforms (e.g. DeepSeek) render the row itself as the link.
  function findItemLink(itemEl, itemConfig) {
    if (itemConfig.itemLink.some((sel) => itemEl.matches(sel))) return itemEl;
    return trySelector(itemConfig.itemLink, itemEl);
  }

  const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  // React stores its fiber on every DOM node it has rendered or hydrated.
  function getReactFiber(el) {
    const fiberKey = Object.keys(el).find((k) => k.startsWith("__reactFiber$"));
    return fiberKey ? el[fiberKey] : null;
  }

  // For rows without an href (Grok), the conversation id is only exposed as
  // the React key of an ancestor component. The nearest UUID key walking up
  // the fiber tree belongs to the row itself.
  function getReactKeyId(el) {
    let fiber = getReactFiber(el);
    for (let depth = 0; fiber && depth < 25; depth++, fiber = fiber.return) {
      if (typeof fiber.key === "string" && UUID_RE.test(fiber.key))
        return fiber.key;
    }
    return null;
  }

  // Returns null when a config with getItemId cannot identify the row, so the
  // row is never selectable rather than matched by a guess.
  function getItemIdentity(itemEl, itemConfig) {
    const link = findItemLink(itemEl, itemConfig);
    if (link?.getAttribute("href"))
      return { type: "href", value: link.getAttribute("href") };

    if (itemConfig.getItemId) {
      const id = itemConfig.getItemId(itemEl);
      return id ? { type: "id", value: id } : null;
    }

    const title = itemEl
      .querySelector('.title, .title-text, [data-test-id="card-title"]')
      ?.textContent.trim();
    const all = getTargetItems(itemConfig);
    const occurrence =
      all
        .slice(0, all.indexOf(itemEl) + 1)
        .filter(
          (el) =>
            el
              .querySelector('.title, .title-text, [data-test-id="card-title"]')
              ?.textContent.trim() === title,
        ).length - 1;
    return { type: "card", title: title || "", occurrence };
  }

  function findItemByIdentity(identity, itemConfig) {
    const items = getTargetItems(itemConfig);
    if (identity.type === "href") {
      return items.find(
        (item) =>
          findItemLink(item, itemConfig)?.getAttribute("href") ===
          identity.value,
      );
    }
    if (identity.type === "id") {
      return items.find(
        (item) => itemConfig.getItemId(item) === identity.value,
      );
    }
    return (
      items.filter(
        (item) =>
          item
            .querySelector('.title, .title-text, [data-test-id="card-title"]')
            ?.textContent.trim() === identity.title,
      )[identity.occurrence] || null
    );
  }

  // ──────────────────────────────────────────────────────────────────
  // STATE
  // ──────────────────────────────────────────────────────────────────

  let batchModeActive = false;
  let abortRequested = false;
  let sidebarObserver = null;
  let sidebarElement = null;
  let injectingToolbar = false;

  // ──────────────────────────────────────────────────────────────────
  // UTILITIES
  // ──────────────────────────────────────────────────────────────────

  const delay = (ms) => new Promise((r) => setTimeout(r, ms));

  function trySelector(list, root = document) {
    for (const sel of list) {
      try {
        const el = root.querySelector(sel);
        if (el) return el;
      } catch (e) {
        // Invalid selector, continue
      }
    }
    return null;
  }

  function findByText(config, root = document) {
    if (!config.selectors.length) return null;
    const candidates = root.querySelectorAll(config.selectors.join(", "));
    for (const el of candidates) {
      const searchableText = [
        el.textContent,
        el.getAttribute("aria-label"),
        el.getAttribute("title"),
        el.getAttribute("data-testid"),
        el.getAttribute("data-test-id"),
        el.getAttribute("data-action"),
        el.getAttribute("data-value"),
        el.getAttribute("value"),
        el.getAttribute("leadingicon"),
      ]
        .filter(Boolean)
        .join(" ");
      if (!config.textMatch) return el;
      config.textMatch.lastIndex = 0;
      if (config.textMatch.test(searchableText)) return el;
    }
    return null;
  }

  function waitForElement(selector, root = document, timeout = 5000) {
    return new Promise((resolve, reject) => {
      const el = trySelector([selector], root);
      if (el) return resolve(el);

      const timer = setTimeout(() => {
        obs.disconnect();
        reject(new Error(`Timeout waiting for: ${selector}`));
      }, timeout);

      const obs = new MutationObserver(() => {
        const found = trySelector([selector], root);
        if (found) {
          clearTimeout(timer);
          obs.disconnect();
          resolve(found);
        }
      });

      obs.observe(root, { childList: true, subtree: true });
    });
  }

  function waitForGone(element, timeout = 5000) {
    return new Promise((resolve, reject) => {
      if (!document.contains(element)) return resolve();

      const timer = setTimeout(() => {
        obs.disconnect();
        reject(new Error("Element did not disappear"));
      }, timeout);

      const obs = new MutationObserver(() => {
        if (!document.contains(element)) {
          clearTimeout(timer);
          obs.disconnect();
          resolve();
        }
      });

      obs.observe(document.body, { childList: true, subtree: true });
    });
  }

  function isVisibleAndEnabled(el) {
    if (!el || el.disabled || el.hasAttribute("disabled")) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const style = getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden";
  }

  // Enabled buttons of the topmost visible dialog, in DOM order.
  function getTopDialogButtons() {
    const dialogs = Array.from(
      document.querySelectorAll(
        '[role="dialog"], [role="alertdialog"], mat-dialog-container',
      ),
    ).filter(isVisibleAndEnabled);
    const dialog = dialogs[dialogs.length - 1];
    if (!dialog) return [];

    return Array.from(dialog.querySelectorAll("button")).filter(
      isVisibleAndEnabled,
    );
  }

  function findDialogConfirmButton() {
    const dialogs = Array.from(
      document.querySelectorAll(
        '[role="dialog"], [role="alertdialog"], mat-dialog-container',
      ),
    ).filter(isVisibleAndEnabled);
    const dialog = dialogs[dialogs.length - 1];
    if (!dialog) return null;

    return (
      Array.from(
        dialog.querySelectorAll(
          '[data-test-id="confirm-button"] button, [data-testid="confirm-button"] button, button[data-test-id="confirm-button"], button[data-testid="confirm-button"]',
        ),
      ).find(isVisibleAndEnabled) || null
    );
  }

  async function waitForMenuItemWithRetry(menuItemConfig, timeout = 4000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const el = findByText(menuItemConfig, document.body);
      if (el) return el;
      await delay(100);
    }
    throw new Error("Delete menu item not found");
  }

  async function waitForConfirmButton(confirmConfig, timeout = 5000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      let el;
      if (confirmConfig.strategy === "dialog-confirm-button") {
        el = findDialogConfirmButton();
      } else if (confirmConfig.strategy === "last-dialog-button") {
        el = getTopDialogButtons().at(-1);
      } else if (confirmConfig.strategy === "first-dialog-button") {
        el = getTopDialogButtons()[0];
      }
      if (!el) el = findByText(confirmConfig, document.body);
      // Wait for button to exist AND not be disabled — some sites (e.g. Claude)
      // briefly disable the confirm button after the dialog opens to prevent mis-clicks.
      if (el && isVisibleAndEnabled(el)) return el;
      await delay(100);
    }
    throw new Error("Confirm button not found or stayed disabled");
  }

  async function waitForMenuButton(itemEl, itemConfig, timeout = 3000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const btn = trySelector(itemConfig.menuTrigger, itemEl);
      // Return as soon as the button exists in the DOM.
      // JS .click() works even when the button is CSS-hidden (e.g. Tailwind group-hover on Claude).
      if (btn) return btn;
      await delay(100);
    }
    throw new Error("Menu button not found");
  }

  // ──────────────────────────────────────────────────────────────────
  // UI INJECTION & MANAGEMENT
  // ──────────────────────────────────────────────────────────────────

  function injectStyles() {
    const style = document.createElement("style");
    style.textContent = `
      #bcd-toolbar {
        box-sizing: border-box;
        width: 100%;
        padding: 6px 12px;
      }

      #bcd-toolbar.bcd-floating {
        position: fixed;
        bottom: 8px;
        z-index: 2147483000;
        border: 1px solid rgba(128, 128, 128, 0.3);
        border-radius: 8px;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
      }

      #bcd-toggle-btn {
        display: flex;
        align-items: center;
        width: 100%;
        padding: 6px 12px;
        background: transparent;
        color: inherit;
        border: none;
        border-radius: 6px;
        cursor: pointer;
        font-size: 13px;
        font-family: inherit;
        text-align: left;
        gap: 6px;
        opacity: 0.7;
        transition: opacity 0.15s, background 0.15s;
        margin-bottom: 6px
      }

      #bcd-toggle-btn:hover {
        opacity: 1;
        background: rgba(128, 128, 128, 0.12);
      }

      body.bcd-active #bcd-toggle-btn {
        opacity: 1;
        color: #0070f3;
      }

      .bcd-controls {
        display: none;
        flex-direction: column;
        gap: 4px;
      }

      body.bcd-active .bcd-controls {
        display: flex;
      }

      .bcd-btn-row {
        display: flex;
        gap: 4px;
      }

      .bcd-target-row {
        display: flex;
        gap: 0;
        margin-bottom: 2px;
      }

      .bcd-target-btn {
        flex: 1;
        padding: 4px 8px;
        background: rgba(128, 128, 128, 0.1);
        border: 1px solid rgba(128, 128, 128, 0.25);
        cursor: pointer;
        font-size: 12px;
        font-family: inherit;
        color: inherit;
      }

      .bcd-target-btn:first-child { border-radius: 4px 0 0 4px; }
      .bcd-target-btn:last-child { border-radius: 0 4px 4px 0; }

      .bcd-target-btn.active {
        background: rgba(0, 112, 243, 0.16);
        border-color: rgba(0, 112, 243, 0.55);
        color: #0070f3;
      }

      .bcd-btn {
        flex: 1;
        padding: 4px 8px;
        background: rgba(128, 128, 128, 0.1);
        border: 1px solid rgba(128, 128, 128, 0.25);
        border-radius: 4px;
        cursor: pointer;
        font-size: 12px;
        font-family: inherit;
        color: inherit;
        transition: background 0.15s;
      }

      .bcd-btn:hover {
        background: rgba(128, 128, 128, 0.2);
      }

      #bcd-delete-btn {
        background: rgba(220, 38, 38, 0.15);
        border-color: rgba(220, 38, 38, 0.4);
        color: #dc2626;
        margin-top: 2px;
      }

      #bcd-delete-btn:hover:not(:disabled) {
        background: rgba(220, 38, 38, 0.25);
      }

      #bcd-delete-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }

      #bcd-progress {
        display: none;
        padding: 4px 8px 8px;
        font-size: 12px;
        font-family: inherit;
        color: inherit;
        opacity: 0.8;
      }

      #bcd-progress.visible {
        display: block;
      }

      #bcd-progress-bar {
        width: 100%;
        height: 3px;
        background: rgba(128, 128, 128, 0.2);
        border-radius: 2px;
        margin-top: 4px;
        overflow: hidden;
      }

      #bcd-progress-fill {
        height: 100%;
        background: #0070f3;
        transition: width 0.3s;
        width: 0%;
      }

      #bcd-cancel-btn {
        margin-top: 6px;
      }

      .bcd-checkbox {
        appearance: auto !important;
        -webkit-appearance: checkbox !important;
        position: absolute;
        right: 1rem;
        top: 50%;
        transform: translateY(-70%);
        z-index: 9999;
        width: 20px;
        height: 20px;
        cursor: pointer;
        accent-color: #0070f3;
      }

      .bcd-notebook-card-checkbox {
        right: 2rem;
        top: 0.8rem;
        transform: none;
      }

      body:not(.bcd-active) .bcd-checkbox {
        display: none;
      }
    `;
    document.head.appendChild(style);
  }

  function createEl(tag, attrs = {}, children = []) {
    const el = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => {
      if (k === "style") Object.assign(el.style, v);
      else if (k === "textContent") el.textContent = v;
      else el.setAttribute(k, v);
    });
    children.forEach((c) =>
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c),
    );
    return el;
  }

  // The toolbar only fits where it stacks above its siblings; inside a flex
  // row or a grid it becomes a column that squeezes the sidebar.
  // `display: contents` boxes leave layout to their nearest real ancestor.
  function stacksVertically(el) {
    while (el && getComputedStyle(el).display === "contents") {
      el = el.parentElement;
    }
    if (!el) return false;
    const { display, flexDirection } = getComputedStyle(el);
    if (["block", "flow-root", "list-item"].includes(display)) return true;
    return /^(inline-)?flex$/.test(display) && flexDirection.startsWith("column");
  }

  // The sidebar itself, otherwise its first descendant that stacks
  // vertically, spans most of the sidebar and holds content (which rules out
  // icon wrappers and empty spacers).
  function findStackingContainer(root) {
    if (stacksVertically(root)) return root;
    const minWidth = root.getBoundingClientRect().width * 0.8;
    return (
      Array.from(root.querySelectorAll("*")).find(
        (el) =>
          el.children.length >= 2 &&
          el.getBoundingClientRect().width >= minWidth &&
          stacksVertically(el),
      ) || null
    );
  }

  // Last resort: a fixed toolbar covers a corner of the sidebar instead of
  // squeezing its layout. The nearest opaque background keeps it readable.
  function floatToolbar(toolbar) {
    const rect = sidebarElement.getBoundingClientRect();
    let background = "Canvas";
    for (let el = sidebarElement; el; el = el.parentElement) {
      const color = getComputedStyle(el).backgroundColor;
      if (!/^transparent$|^rgba\(.*,\s*0\)$/.test(color)) {
        background = color;
        break;
      }
    }
    toolbar.classList.add("bcd-floating");
    Object.assign(toolbar.style, {
      left: `${Math.max(rect.left, 0) + 8}px`,
      width: `${Math.min(Math.max(rect.width - 16, 200), 280)}px`,
      background,
      color: cfg.toolbarColor || getComputedStyle(sidebarElement).color,
    });
    document.body.appendChild(toolbar);
  }

  async function injectToolbar() {
    if (document.getElementById("bcd-toolbar") || injectingToolbar) return;
    if (!sidebarElement || !document.contains(sidebarElement)) return;
    injectingToolbar = true;
    try {

    // Build toolbar without innerHTML to satisfy Trusted Types CSP (e.g. Gemini)
    const toolbar = createEl("div", {
      id: "bcd-toolbar",
      style: cfg.toolbarColor ? { color: cfg.toolbarColor } : {},
    });

    const toggleBtn = createEl("button", { id: "bcd-toggle-btn" }, [
      createEl("span", { style: { fontSize: "15px" } }, ["🗑"]),
      createEl("span", {}, [" Batch Delete"]),
    ]);
    toolbar.appendChild(toggleBtn);

    const controls = createEl("div", { class: "bcd-controls" });

    if (PLATFORM === "gemini") {
      const targetRow = createEl("div", {
        class: "bcd-target-row",
        role: "group",
        "aria-label": "Batch delete target",
      });
      targetRow.appendChild(
        createEl("button", {
          class: "bcd-target-btn active",
          id: "bcd-target-conversations",
          textContent: "Chats",
          type: "button",
        }),
      );
      targetRow.appendChild(
        createEl("button", {
          class: "bcd-target-btn",
          id: "bcd-target-notebooks",
          textContent: "Notebooks",
          type: "button",
        }),
      );
      controls.appendChild(targetRow);
    }

    const btnRow = createEl("div", { class: "bcd-btn-row" });
    btnRow.appendChild(
      createEl("button", {
        class: "bcd-btn",
        id: "bcd-select-all",
        textContent: "Select All",
      }),
    );
    btnRow.appendChild(
      createEl("button", {
        class: "bcd-btn",
        id: "bcd-deselect-all",
        textContent: "Clear",
      }),
    );
    controls.appendChild(btnRow);
    controls.appendChild(
      createEl("button", {
        class: "bcd-btn",
        id: "bcd-delete-btn",
        disabled: "",
        textContent: "Delete (0)",
      }),
    );
    toolbar.appendChild(controls);

    const progress = createEl("div", { id: "bcd-progress" });
    progress.appendChild(
      createEl("div", { id: "bcd-progress-text", textContent: "Deleting..." }),
    );
    const bar = createEl("div", { id: "bcd-progress-bar" });
    bar.appendChild(createEl("div", { id: "bcd-progress-fill" }));
    progress.appendChild(bar);
    progress.appendChild(
      createEl("button", {
        class: "bcd-btn",
        id: "bcd-cancel-btn",
        textContent: "Cancel",
      }),
    );
    toolbar.appendChild(progress);

    // Find insertion point — wait for anchor when platform uses lazy-rendered content
    let insertionParent = null;
    let insertionBefore = null;

    if (cfg.toolbarInsertBefore) {
      try {
        const anchor = await waitForElement(
          cfg.toolbarInsertBefore,
          sidebarElement,
          10000,
        );
        if (stacksVertically(anchor.parentElement)) {
          insertionParent = anchor.parentElement;
          insertionBefore = anchor;
        } else {
          console.warn(
            "[BCD] toolbarInsertBefore anchor is not in a vertical container, using fallback",
          );
        }
      } catch (e) {
        console.warn(
          "[BCD] toolbarInsertBefore anchor not found, using fallback",
        );
      }
    }

    if (!insertionParent && !cfg.toolbarPrepend) {
      try {
        const firstItem = await waitForElement(
          cfg.item[0],
          sidebarElement,
          8000,
        );
        if (stacksVertically(firstItem.parentElement)) {
          insertionParent = firstItem.parentElement;
          insertionBefore = firstItem;
        }
      } catch (e) {
        // ignore
      }
    }

    if (!insertionParent) {
      insertionParent = findStackingContainer(sidebarElement);
      insertionBefore = insertionParent?.firstChild ?? null;
    }

    if (insertionParent) {
      insertionParent.insertBefore(toolbar, insertionBefore);
    } else {
      console.warn(
        "[BCD] No vertical container in the sidebar, showing a floating toolbar; CONFIGS selectors need updating",
      );
      floatToolbar(toolbar);
    }

    document
      .getElementById("bcd-toggle-btn")
      .addEventListener("click", toggleBatchMode);
    document
      .getElementById("bcd-target-conversations")
      ?.addEventListener("click", () => setActiveTarget("conversations"));
    document
      .getElementById("bcd-target-notebooks")
      ?.addEventListener("click", () => setActiveTarget("notebooks"));
    document
      .getElementById("bcd-select-all")
      .addEventListener("click", selectAll);
    document
      .getElementById("bcd-deselect-all")
      .addEventListener("click", deselectAll);
    document
      .getElementById("bcd-delete-btn")
      .addEventListener("click", deleteSelected);
    document
      .getElementById("bcd-cancel-btn")
      .addEventListener("click", abortDeletion);

    if (batchModeActive) {
      const toggleBtnEl = document.getElementById("bcd-toggle-btn");
      const textSpan = toggleBtnEl?.querySelector("span:last-child");
      if (textSpan) textSpan.textContent = " Exit Batch Mode";
      const iconSpan = toggleBtnEl?.querySelector("span:first-child");
      if (iconSpan) iconSpan.textContent = "✖";
      addCheckboxesToItems();
    }
    } finally {
      injectingToolbar = false;
    }
  }

  function toggleBatchMode() {
    batchModeActive = !batchModeActive;
    document.body.classList.toggle("bcd-active", batchModeActive);

    const toggleBtn = document.getElementById("bcd-toggle-btn");
    // Update just the text span, not the icon span
    const textSpan = toggleBtn.querySelector("span:last-child");
    if (textSpan) {
      textSpan.textContent = batchModeActive
        ? " Exit Batch Mode"
        : " Batch Delete";
    }
    const iconSpan = toggleBtn.querySelector("span:first-child");
    if (iconSpan) {
      iconSpan.textContent = batchModeActive ? "✖" : "🗑";
    }

    if (batchModeActive) {
      addCheckboxesToItems();
    } else {
      removeAllCheckboxes();
    }
  }

  function setActiveTarget(target) {
    if (
      PLATFORM !== "gemini" ||
      !["conversations", "notebooks"].includes(target) ||
      target === activeTarget
    )
      return;
    activeTarget = target;
    removeAllCheckboxes();
    document
      .getElementById("bcd-target-conversations")
      ?.classList.toggle("active", target === "conversations");
    document
      .getElementById("bcd-target-notebooks")
      ?.classList.toggle("active", target === "notebooks");
    if (batchModeActive) addCheckboxesToItems();
  }

  function addCheckboxesToItems() {
    const itemConfig = getActiveConfig();
    const items = getTargetItems(itemConfig);
    items.forEach((item, idx) => {
      // Skip if checkbox already exists
      if (item.querySelector(".bcd-checkbox")) return;
      // Rows that cannot be identified reliably are not offered for deletion
      if (itemConfig.getItemId && !itemConfig.getItemId(item)) return;

      // Set relative positioning if needed
      const computed = getComputedStyle(item);
      if (computed.position === "static") {
        item.style.position = "relative";
      }

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "bcd-checkbox";
      checkbox.dataset.bcdId = idx;
      if (item.classList.contains("project-card")) {
        checkbox.classList.add("bcd-notebook-card-checkbox");
      }

      // Keep selection interactions inside the checkbox from reaching row/card
      // click or navigation handlers (e.g. ChatGPT sidebar items, Gemini cards).
      [
        "pointerdown",
        "pointerup",
        "mousedown",
        "mouseup",
        "touchstart",
        "click",
        "keydown",
      ].forEach((type) =>
        checkbox.addEventListener(type, (event) => event.stopPropagation()),
      );

      item.prepend(checkbox);
    });

    updateDeleteButton();
  }

  function removeAllCheckboxes() {
    document.querySelectorAll(".bcd-checkbox").forEach((cb) => cb.remove());
    updateDeleteButton();
  }

  function selectAll() {
    getTargetItems(getActiveConfig())
      .flatMap((item) => Array.from(item.querySelectorAll(".bcd-checkbox")))
      .forEach((cb) => {
        cb.checked = true;
      });
    updateDeleteButton();
  }

  function deselectAll() {
    getTargetItems(getActiveConfig())
      .flatMap((item) => Array.from(item.querySelectorAll(".bcd-checkbox")))
      .forEach((cb) => {
        cb.checked = false;
      });
    updateDeleteButton();
  }

  function getSelectedItems() {
    const itemConfig = getActiveConfig();
    const checkboxes = getTargetItems(itemConfig).flatMap((item) =>
      Array.from(item.querySelectorAll(".bcd-checkbox:checked")),
    );
    return checkboxes
      .map((cb) => {
        const itemEl = cb.closest(itemConfig.item.join(", "));
        return {
          checkbox: cb,
          itemEl,
          identity: itemEl && getItemIdentity(itemEl, itemConfig),
        };
      })
      .filter((item) => item.itemEl && item.identity);
  }

  function updateDeleteButton() {
    const selected = getSelectedItems();
    const deleteBtn = document.getElementById("bcd-delete-btn");
    const label = getActiveConfig().pluralLabel || "Chats";
    deleteBtn.textContent = `Delete ${label} (${selected.length})`;
    deleteBtn.disabled = selected.length === 0;
  }

  function showProgress(current, total) {
    const progress = document.getElementById("bcd-progress");
    const text = document.getElementById("bcd-progress-text");
    const fill = document.getElementById("bcd-progress-fill");

    progress.classList.add("visible");
    text.textContent = `Deleting ${current} / ${total}...`;
    fill.style.width = `${(current / total) * 100}%`;

    // Hide batch controls during deletion
    document.querySelector(".bcd-controls").style.display = "none";
  }

  function hideProgress() {
    const progress = document.getElementById("bcd-progress");
    progress.classList.remove("visible");

    // Show batch controls again
    if (batchModeActive) {
      document.querySelector(".bcd-controls").style.display = "flex";
    }
  }

  // ──────────────────────────────────────────────────────────────────
  // DELETION AUTOMATION
  // ──────────────────────────────────────────────────────────────────

  async function deleteOne(itemEl, itemConfig) {
    // 1. Scroll into view
    itemEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
    await delay(itemConfig.stepDelay);

    // 2. Trigger hover — fire on item and all ancestors up to sidebar
    // so CSS group-hover and Angular CDK overlay triggers fire correctly
    const hoverTargets = [itemEl];
    let parent = itemEl.parentElement;
    while (parent && parent !== sidebarElement) {
      hoverTargets.unshift(parent);
      parent = parent.parentElement;
    }
    for (const target of hoverTargets) {
      target.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      target.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
      target.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    }
    await delay(itemConfig.stepDelay);

    // 3. Find and click menu trigger, waiting for it to become visible
    const menuBtn = await waitForMenuButton(itemEl, itemConfig);
    menuBtn.focus();
    await delay(50);
    menuBtn.click();
    await delay(itemConfig.stepDelay);

    // 4. Wait for and click delete menu item
    const deleteItem = await waitForMenuItemWithRetry(
      itemConfig.deleteMenuItem,
    );
    deleteItem.click();
    await delay(itemConfig.stepDelay);

    // 5. Wait for and click confirm button
    const confirmBtn = await waitForConfirmButton(itemConfig.confirmButton);
    confirmBtn.click();

    // Notebook deletion is asynchronous. Treat a card that remains mounted as
    // a failed deletion instead of reporting success when only the dialog closed.
    if (itemConfig === GEMINI_NOTEBOOK_CONFIG) {
      await waitForGone(itemEl, itemConfig.waitGoneTimeout || 10000);
    }

    // Brief pause to let the dialog close before the next item's menu opens
    await delay(itemConfig.deletionDelay);
  }

  async function deleteSelected() {
    const itemConfig = getActiveConfig();
    abortRequested = false;

    // Collect stable hrefs upfront — DOM nodes will be re-rendered by some
    // platforms (e.g. ChatGPT) after each deletion, but hrefs stay valid.
    const initialItems = getSelectedItems();
    const total = initialItems.length;
    if (total === 0) return;

    const label = itemConfig.pluralLabel || "conversations";
    if (
      !confirm(
        `Are you sure you want to delete ${total} ${label.toLowerCase()}?`,
      )
    )
      return;

    const targets = initialItems.map(({ identity }) => identity);
    if (
      itemConfig === GEMINI_NOTEBOOK_CONFIG &&
      location.pathname.startsWith("/notebooks/view")
    ) {
      targets.reverse();
    }

    let succeeded = 0;
    const failed = [];
    showProgress(0, total);

    for (let i = 0; i < targets.length; i++) {
      if (abortRequested) {
        console.log("[BCD] Aborted");
        break;
      }

      showProgress(i + 1, total);
      const identity = targets[i];

      // Find item by href — survives sidebar re-renders
      const itemEl = findItemByIdentity(identity, itemConfig);
      if (!itemEl) {
        // Already gone (deleted in a previous batch or by server)
        succeeded++;
        continue;
      }
      try {
        await deleteOne(itemEl, itemConfig);
        succeeded++;
      } catch (err) {
        console.warn("[BCD] Failed:", err.message);
        failed.push(identity.type === "href" ? identity.value : identity.title);
        // Google's menu only closes on an Escape that reaches its focused item.
        (document.activeElement || document).dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Escape",
            code: "Escape",
            keyCode: 27,
            bubbles: true,
          }),
        );
        await delay(itemConfig.stepDelay * 2);
      }
    }

    hideProgress();
    const msg =
      failed.length > 0
        ? `Done. Deleted ${succeeded}, failed ${failed.length}.`
        : `Successfully deleted ${succeeded} ${label.toLowerCase()}.`;
    console.log(`[BCD] ${msg}`);

    if (batchModeActive) {
      removeAllCheckboxes();
      await delay(500);
      addCheckboxesToItems();
    }
  }

  function abortDeletion() {
    abortRequested = true;
  }

  // ──────────────────────────────────────────────────────────────────
  // INITIALIZATION
  // ──────────────────────────────────────────────────────────────────

  async function waitForSidebar(timeout = 15000) {
    console.log("[BCD] Waiting for sidebar...");
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const el = findVisibleSidebar();
      if (el) {
        console.log("[BCD] Found visible sidebar:", el.tagName, el.getAttribute("aria-label") || "");
        return el;
      }
      await delay(200);
    }
    throw new Error("Could not find sidebar");
  }

  function findVisibleSidebar() {
    for (const selector of cfg.sidebar) {
      try {
        const candidates = document.querySelectorAll(selector);
        for (const el of candidates) {
          if (cfg.waitForHydration && !getReactFiber(el)) continue;
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) return el;
        }
      } catch (e) {
        // Invalid selector, continue
      }
    }
    return null;
  }

  function setupSidebarObserver() {
    if (sidebarObserver) {
      sidebarObserver.disconnect();
    }

    let debounceTimer;
    sidebarObserver = new MutationObserver(() => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        // A floating toolbar is not removed with a re-rendered sidebar, so
        // the reference has to be refreshed here.
        if (sidebarElement && !document.contains(sidebarElement)) {
          sidebarElement = findVisibleSidebar() || sidebarElement;
        }
        if (!document.getElementById("bcd-toolbar")) {
          const currentSidebar = findVisibleSidebar();
          if (currentSidebar) {
            sidebarElement = currentSidebar;
            injectToolbar();
          }
        }
        if (batchModeActive) {
          addCheckboxesToItems();
        }
      }, 100);
    });

    sidebarObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  async function init() {
    try {
      injectStyles();
      document.addEventListener("change", (e) => {
        if (e.target.matches(".bcd-checkbox")) updateDeleteButton();
      });
      // Observe first so the toolbar still appears if the sidebar is
      // collapsed at load and opened after waitForSidebar gives up.
      setupSidebarObserver();
      try {
        sidebarElement = await waitForSidebar();
      } catch (err) {
        console.warn("[BCD] Sidebar not visible yet; waiting for it to open");
        return;
      }
      await injectToolbar();
      console.log("[BCD] Initialization complete");
    } catch (err) {
      console.error("[BCD] Initialization failed:", err);
    }
  }

  await init();
})();
