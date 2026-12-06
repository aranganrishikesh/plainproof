# Components (Plainproof)

All values come from tokens.css. Icons are hand-drawn 24px stroke SVGs in app/js/icons.js (original).

Button        variants primary, secondary, ghost, danger, icon | sizes sm 30px, md 36px | states default, hover, active, focus-visible (2px accent ring), disabled, loading (label kept, aria-busy) | real <button>
Nav rail      64px, icon + tooltip label, active = accent-soft pill | keyboard: Tab through, Enter activates | S01 S02 S11
Doc card      title (2 lines max, ellipsis), snippet (3 lines), updated time, issue count dot | hover reveals rename/delete; trashed variant shows restore/delete-forever | S01
Underline     2px bottom border in cat colour, 35% tint on active | rendered in mirror layer behind textarea | S02 S11
Suggestion card  header: cat dot + rule title + muted original | body: original struck in cat colour -> replacement bold; or info text | actions: Accept (primary, or click the card), Dismiss (icon), Add to dictionary (spelling), Learn more (expand), Fix with AI (info-only cards) | states collapsed, expanded, leaving (fade+collapse) | role=listitem, Enter accepts, Delete dismisses
Category tabs All / Correctness / Clarity / Engagement / Delivery with counts; zero shows a check | role=tablist
Score ring    56px ring, number centre, "Score" label; under 30 words shows "—" with tooltip | S02 S06
Segmented     radio group styled as pills | S05
Dialog        centred, 560px max, scrim, Esc closes, focus trapped and restored | S05 S06 S09
Popover       anchored under the underline, flips above near the bottom edge, Esc closes | S04 S07
Stat tile     label (xs, muted) + value (lg/600) + optional hint | S06
Meter         8px bar, accent fill, value label | S06 S07
Prompt chip   pill, icon + label | S08
Toggle        switch role=switch | S09
Toast         bottom-centre, 4s, optional Undo | all
Empty state   original line art + one sentence + one action | S01 S03 S10 S11
