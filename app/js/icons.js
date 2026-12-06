/* Plainproof icons: hand-drawn 24px stroke paths (original). */
(function (FR) {
  var P = {
    docs: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 16h6"/>',
    quick: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>',
    download: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 16v4h16v-4"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    restore: '<path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v4h4"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    book: '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h10"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    paste: '<rect x="6" y="5" width="12" height="16" rx="2"/><path d="M9 5V3h6v2"/>',
    retry: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4h-4"/>',
    shorter: '<path d="M4 8h16M4 12h10M4 16h6"/>',
    longer: '<path d="M4 6h16M4 10h16M4 14h16M4 18h10"/>',
    simple: '<circle cx="12" cy="12" r="8"/><path d="M8 12h8"/>',
    formal: '<path d="M7 4h10l2 6-7 10-7-10z"/>',
    smile: '<circle cx="12" cy="12" r="8"/><path d="M9 14c1.5 1.5 4.5 1.5 6 0M9.5 9.5h0M14.5 9.5h0"/>',
    bolt: '<path d="M4 20 20 4M14 4h6v6"/>',
    swap: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
    pen: '<path d="M4 20l4-1L19 8l-3-3L5 16z"/><path d="M14 7l3 3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3"/>'
  };
  FR.icon = function (name, cls) { return '<svg class="ic ' + (cls || "") + '" viewBox="0 0 24 24" aria-hidden="true">' + (P[name] || "") + "</svg>"; };
  FR.LOGO = '<svg class="logo" viewBox="0 0 64 64" aria-label="Plainproof"><rect x="2" y="2" width="60" height="60" rx="16" fill="var(--accent)"/>' +
    '<path d="M22 46V18h12a8 8 0 0 1 0 16H22" stroke="var(--on-accent)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<path d="M34 47c3-4 5 0 8-4s5 0 8-4" stroke="#F49A86" stroke-width="3.5" stroke-linecap="round" fill="none"/></svg>';
  FR.ART = {
    empty: '<svg class="art" viewBox="0 0 120 90"><rect x="30" y="10" width="52" height="68" rx="6"/><path d="M40 28h32M40 38h32M40 48h20"/><path d="M76 60l18-18 6 6-18 18-8 2z"/></svg>',
    clear: '<svg class="art" viewBox="0 0 120 90"><circle cx="60" cy="45" r="30"/><path d="M46 46l10 10 20-22"/><path d="M18 20l4 4M102 20l-4 4M14 60h6M100 60h6"/></svg>',
    trash: '<svg class="art" viewBox="0 0 120 90"><path d="M38 24h44M52 24v-8h16v8M42 24l4 54h28l4-54"/></svg>'
  };
})(window.FR = window.FR || {});
