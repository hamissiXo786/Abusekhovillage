// Accessible tabs (WAI-ARIA tabs pattern, automatic activation, roving tabindex).
// Markup: a [role="tablist"] containing [role="tab"][aria-controls], and matching [role="tabpanel"] elements.
// Dispatches a bubbling "tabchange" event ({ detail: { tab, panel } }) on the tablist when the selection changes.

export function initTabs(tablist) {
  if (!tablist) return;
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  const panelFor = (tab) => document.getElementById(tab.getAttribute('aria-controls'));

  const select = (tab, { focus = false } = {}) => {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = panelFor(t);
      if (panel) panel.hidden = !on;
    });
    if (focus) tab.focus();
    tablist.dispatchEvent(new CustomEvent('tabchange', { bubbles: true, detail: { tab, panel: panelFor(tab) } }));
  };

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (e) => {
      const i = tabs.indexOf(tab);
      const horizontal = tablist.getAttribute('aria-orientation') !== 'vertical';
      const prev = horizontal ? 'ArrowLeft' : 'ArrowUp';
      const next = horizontal ? 'ArrowRight' : 'ArrowDown';
      let target = null;
      if (e.key === next) target = tabs[(i + 1) % tabs.length];
      else if (e.key === prev) target = tabs[(i - 1 + tabs.length) % tabs.length];
      else if (e.key === 'Home') target = tabs[0];
      else if (e.key === 'End') target = tabs[tabs.length - 1];
      if (target) { e.preventDefault(); select(target, { focus: true }); }
    });
  });

  // Normalise initial state from whichever tab is marked selected (default: first).
  select(tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0]);
}
