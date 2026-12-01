// Accessible tabs (WAI-ARIA tabs pattern, automatic activation, roving tabindex).
// Markup: a [role="tablist"] containing [role="tab"][aria-controls], and matching [role="tabpanel"] elements.
// Dispatches a bubbling "tabchange" event ({ detail: { tab, panel } }) on the tablist when the selection changes.

export function initTabs(tablist) {
  if (!tablist) return;
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  const panelFor = (tab) => document.getElementById(tab.getAttribute('aria-controls'));

  let current = -1; // index of the selected tab; -1 until the initial state is set

  const select = (tab, { focus = false } = {}) => {
    const index = tabs.indexOf(tab);
    // Direction of travel decides which way the incoming panel slides (not set for the initial state or a re-click).
    const dir = current === -1 || index === current ? null : index > current ? 'forward' : 'back';
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = panelFor(t);
      if (!panel) return;
      if (on && dir) panel.dataset.dir = dir;
      panel.hidden = !on;
    });
    current = index;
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
