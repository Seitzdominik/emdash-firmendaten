/**
 * Stile des Admin-Bereichs. Nutzt die Kumo-Variablen des EmDash-Admins (hell/dunkel),
 * mit neutralen Rückfallwerten. Alle Klassen tragen das Präfix „fd-“.
 * Übernommen aus dem Design-System-Plugin (Präfix dsa- → fd-), ergänzt um die Bausteine der Firmendaten.
 */
export const ADMIN_CSS = `
.fd{--fd-bg:var(--color-kumo-base,#fff);--fd-elev:var(--color-kumo-elevated,#fafafa);--fd-line:var(--color-kumo-line,#e5e5e5);
--fd-text:var(--text-color-kumo-default,#171717);--fd-sub:var(--text-color-kumo-subtle,#6b6b6b);--fd-brand:var(--color-kumo-brand,#2563eb);
--fd-danger:var(--text-color-kumo-danger,#dc2626);--fd-warn:var(--color-kumo-warning,#d97706);--fd-ok:var(--color-kumo-success,#16a34a);
--fd-fill:var(--color-kumo-fill,#f4f4f5);--fd-tint:color-mix(in srgb,var(--fd-brand) 9%,transparent);--fd-r:8px;
color:var(--fd-text);font-size:14px;line-height:1.45;container:fd/inline-size}
.fd *{box-sizing:border-box}
.fd h2{font-size:22px;font-weight:700;margin:0;letter-spacing:-.01em}
.fd h3{font-size:15px;font-weight:600;margin:0}
.fd h4{font-size:13px;font-weight:600;margin:0;color:var(--fd-sub);text-transform:uppercase;letter-spacing:.04em}
.fd code{font-family:ui-monospace,Menlo,Consolas,monospace}

/* Kopfzeile */
/* EmDash-Scrollbereich hat 24px Innenabstand (p-6): Kopfzeile darüber ziehen, damit beim Scrollen nichts durchblitzt */
.fd-head{position:sticky;top:-24px;z-index:5;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;
margin:-24px -24px 16px;padding:36px 24px 14px;background:var(--fd-elev);border-bottom:1px solid var(--fd-line)}
.fd-head p{margin:2px 0 0;color:var(--fd-sub);font-size:13px}
.fd-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.fd-status{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--fd-sub)}
.fd-status::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--fd-ok)}
.fd-status--dirty{color:var(--fd-text);font-weight:500}
.fd-status--dirty::before{background:var(--fd-warn)}

/* Knöpfe */
.fd-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:6px 14px;border-radius:var(--fd-r);border:1px solid var(--fd-line);
background:var(--fd-bg);color:var(--fd-text);font:inherit;font-weight:500;cursor:pointer;white-space:nowrap}
.fd-btn:hover:not(:disabled){background:var(--fd-fill)}
.fd-btn:disabled{opacity:.45;cursor:not-allowed}
.fd-btn--primary{background:var(--fd-brand);border-color:var(--fd-brand);color:#fff;min-width:110px}
.fd-btn--primary:hover:not(:disabled){background:var(--fd-brand);filter:brightness(1.08)}
.fd-btn--danger{color:var(--fd-danger)}
.fd-btn--ghost{border-color:transparent;background:transparent;color:var(--fd-sub)}
.fd-btn--ghost:hover:not(:disabled){color:var(--fd-text)}
.fd-btn--sm{min-height:30px;padding:3px 10px;font-size:13px}
.fd-btn--icon{min-height:30px;width:30px;padding:0}
.fd-btn.is-on{background:var(--fd-fill)}
.fd-badge{display:inline-block;min-width:18px;padding:0 5px;border-radius:9px;font-size:11px;font-weight:600;line-height:18px;text-align:center;background:var(--fd-warn);color:#fff}

/* Raster: Navigation · Editor · Vorschau */
.fd-shell{display:grid;grid-template-columns:180px minmax(0,1fr);gap:24px;align-items:start}
.fd-shell--preview{grid-template-columns:180px minmax(0,1fr) minmax(330px,32%)}
.fd-nav{position:sticky;top:88px;display:flex;flex-direction:column;gap:2px}
.fd-nav__sep{height:1px;background:var(--fd-line);margin:10px 4px}
.fd-nav button{display:flex;align-items:center;gap:10px;width:100%;padding:9px 12px;border:0;border-radius:9px;background:none;
font:inherit;color:var(--fd-sub);cursor:pointer;text-align:left}
.fd-nav button:hover{color:var(--fd-text);background:var(--fd-fill)}
.fd-nav button[aria-current=page]{color:var(--fd-text);background:var(--fd-fill);font-weight:600}
.fd-nav svg{width:18px;height:18px;flex:none}
.fd-nav .fd-badge{margin-left:auto}
.fd-main{display:flex;flex-direction:column;gap:16px;min-width:0;container:fdmain/inline-size}
.fd-pagehead{margin:2px 0 2px}
.fd-pagehead h2{font-size:20px}
.fd-pagehead p{margin:4px 0 0;color:var(--fd-sub)}

/* Karten */
.fd-card{border:1px solid var(--fd-line);border-radius:12px;background:var(--fd-bg);padding:20px}
.fd-card--flush{padding:0;overflow:hidden}
.fd-card--flush>.fd-card__head{padding:16px 20px 12px;margin:0}
.fd-card__head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:16px}
.fd-intro{margin:3px 0 0;color:var(--fd-sub);font-size:13px;max-width:70ch}
.fd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px 16px}
.fd-grid--2{grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}
.fd-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.fd-field--wide{grid-column:1/-1}
.fd-label{font-size:13px;font-weight:500;color:var(--fd-sub)}
.fd-help{margin:0;font-size:12px;color:var(--fd-sub);display:block;line-height:1.4}
.fd-error{margin:0;font-size:12px;color:var(--fd-danger)}
.fd-stack{display:flex;flex-direction:column;gap:14px}

/* Eingaben */
.fd-input{height:36px;padding:0 10px;border:1px solid var(--fd-line);border-radius:var(--fd-r);background:var(--fd-bg);color:var(--fd-text);font:inherit;min-width:0;width:100%}
.fd-input:hover{border-color:color-mix(in srgb,var(--fd-text) 25%,var(--fd-line))}
.fd-input:focus{outline:2px solid var(--fd-brand);outline-offset:-1px;border-color:transparent}
.fd-input.is-invalid,.fd-field--error .fd-input{border-color:var(--fd-danger)}
.fd-select{padding-right:6px;cursor:pointer}
.fd-mono{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px}
.fd-num{position:relative;display:inline-flex;align-items:center;width:100%}
.fd-num .fd-input{width:100%;padding-right:62px;font-variant-numeric:tabular-nums}
.fd-unit{position:absolute;right:34px;font-size:12px;color:var(--fd-sub);pointer-events:none}
.fd-stepper{position:absolute;right:4px;top:4px;bottom:4px;display:flex;flex-direction:column;width:22px;border-radius:5px;overflow:hidden;background:var(--fd-fill)}
.fd-stepper button{flex:1;border:0;background:none;color:var(--fd-sub);font-size:12px;line-height:1;padding:0;cursor:pointer}
.fd-stepper button:hover{background:var(--fd-tint);color:var(--fd-text)}
.fd-color{display:flex;gap:8px;align-items:center;width:100%}
.fd-swatchpick{position:relative;display:inline-block;flex:none;border-radius:var(--fd-r);box-shadow:inset 0 0 0 1px rgb(0 0 0/.14),0 0 0 1px var(--fd-line);cursor:pointer}
.fd-swatchpick--md{width:56px;height:36px}
.fd-swatchpick--sm{width:36px;height:36px}
.fd-swatchpick input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;border:0;padding:0}
.fd-swatchpick:focus-within{outline:2px solid var(--fd-brand);outline-offset:2px}
.fd-colortext{width:118px;flex:none}

/* Schalter */
.fd-toggle{display:flex;gap:12px;align-items:flex-start}
.fd-toggle label{display:flex;flex-direction:column;gap:2px;cursor:pointer}
.fd-toggle__title{font-weight:600}
.fd-toggle--boxed{padding:14px 16px;border:1px solid var(--fd-line);border-radius:10px;background:var(--fd-elev)}
.fd-switch{appearance:none;-webkit-appearance:none;flex:none;width:38px;height:22px;margin:0;border-radius:11px;background:color-mix(in srgb,var(--fd-text) 22%,transparent);
position:relative;cursor:pointer;transition:background .15s}
.fd-switch::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgb(0 0 0/.25);transition:transform .15s}
.fd-switch:checked{background:var(--fd-brand)}
.fd-switch:checked::after{transform:translateX(16px)}
.fd-switch:focus-visible{outline:2px solid var(--fd-brand);outline-offset:2px}

/* Segmente */
.fd-seg{display:inline-flex;gap:2px;padding:3px;border-radius:10px;background:var(--fd-fill);max-width:100%;flex-wrap:wrap}
.fd-seg--full{display:flex}
.fd-seg--full button{flex:1}
.fd-seg button{border:0;border-radius:7px;background:none;color:var(--fd-sub);padding:5px 12px;min-height:30px;font:inherit;font-size:13px;cursor:pointer;white-space:nowrap}
.fd-seg button:hover{color:var(--fd-text)}
.fd-seg button.is-active{background:var(--fd-bg);color:var(--fd-text);font-weight:600;box-shadow:0 1px 2px rgb(0 0 0/.1),0 0 0 1px rgb(0 0 0/.04)}

/* Weitere Einstellungen */
.fd-more{border-top:1px solid var(--fd-line);margin-top:16px;padding-top:12px}
.fd-more summary{cursor:pointer;font-size:13px;font-weight:500;color:var(--fd-sub);list-style:none;display:flex;align-items:center;gap:6px}
.fd-more summary::-webkit-details-marker{display:none}
.fd-more summary::before{content:"›";display:inline-block;transition:transform .15s;font-size:16px;line-height:1}
.fd-more[open] summary::before{transform:rotate(90deg)}
.fd-more summary:hover{color:var(--fd-text)}
.fd-more__body{padding-top:14px}

/* Meldungen */
.fd-msg{border-radius:10px;padding:10px 14px;font-size:13px;border:1px solid}
.fd-msg ul{margin:6px 0 0;padding-left:18px}
.fd-msg--error{border-color:color-mix(in srgb,var(--fd-danger) 40%,transparent);background:color-mix(in srgb,var(--fd-danger) 7%,transparent)}
.fd-msg--warn{border-color:color-mix(in srgb,var(--fd-warn) 45%,transparent);background:color-mix(in srgb,var(--fd-warn) 8%,transparent)}
.fd-msg--ok{border-color:color-mix(in srgb,var(--fd-ok) 40%,transparent);background:color-mix(in srgb,var(--fd-ok) 7%,transparent)}


/* Firmendaten: Rechtsform-Karte */
.fd-legal__title{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}
.fd-legal__title strong{font-size:17px}
.fd-legal__sum{color:var(--fd-sub);font-size:13px;margin-top:2px}
.fd-questions{display:flex;flex-direction:column;gap:14px;margin-top:16px;padding-top:16px;border-top:1px solid var(--fd-line)}
.fd-q--nested{margin-left:50px}
.fd-basis{font-size:11px;color:var(--fd-sub);font-family:ui-monospace,Menlo,monospace}

/* Registerkarten */
.fd-tabs{display:flex;gap:4px;flex-wrap:wrap;border-bottom:1px solid var(--fd-line)}
.fd-tabs button{display:inline-flex;align-items:center;gap:6px;border:0;border-bottom:2px solid transparent;background:none;padding:9px 12px 8px;margin-bottom:-1px;font:inherit;color:var(--fd-sub);cursor:pointer}
.fd-tabs button:hover{color:var(--fd-text)}
.fd-tabs button[aria-selected=true]{color:var(--fd-text);border-bottom-color:var(--fd-brand);font-weight:600}

/* Feldzeilen */
.fd-rows{display:flex;flex-direction:column}
.fd-frow{display:grid;grid-template-columns:minmax(150px,220px) minmax(0,1fr);gap:8px 20px;padding:12px 0;border-top:1px solid color-mix(in srgb,var(--fd-line) 60%,transparent)}
.fd-frow:first-child{border-top:0;padding-top:0}
@container fdmain (max-width:640px){.fd-frow{grid-template-columns:1fr}}
.fd-frow__label{display:flex;flex-direction:column;gap:3px;padding-top:7px}
.fd-frow__title{font-weight:500}
.fd-frow__optional{font-size:12px;color:var(--fd-sub);font-weight:400}
.fd-frow__inputs{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;min-width:0}
.fd-frow__inputs--pair-locality{grid-template-columns:minmax(90px,130px) minmax(0,1fr)}
.fd-frow__inputs--pair-bankids{grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr))}
.fd-frow__input{display:flex;flex-direction:column;gap:5px;min-width:0}
.fd-frow__sub{font-size:12px;color:var(--fd-sub)}
.fd-frow.is-missing{box-shadow:inset 3px 0 0 var(--fd-warn);padding-left:14px}
.fd-missing{margin:0;font-size:12px;color:var(--fd-text)}
.fd-missing::before{content:"⚠ ";color:var(--fd-warn)}
.fd-tag{display:inline-flex;align-items:center;gap:4px;border:0;background:var(--fd-fill);border-radius:6px;padding:1px 6px;font:12px ui-monospace,Menlo,monospace;color:var(--fd-sub);cursor:pointer;width:max-content;max-width:100%}
.fd-tag:hover{color:var(--fd-text);background:var(--fd-tint)}
.fd-suggest{align-self:flex-start;border:1px dashed var(--fd-brand);background:var(--fd-tint);color:var(--fd-text);border-radius:7px;padding:4px 10px;font:inherit;font-size:13px;cursor:pointer;text-align:left}
textarea.fd-input{height:auto;min-height:76px;padding:8px 10px;resize:vertical;line-height:1.45}
.fd-input[readonly]{background:var(--fd-fill);color:var(--fd-sub)}
.fd-details{border-top:1px solid color-mix(in srgb,var(--fd-line) 60%,transparent);padding:10px 0 0}
.fd-details>summary{cursor:pointer;list-style:none;display:flex;gap:6px;align-items:center;font-weight:500;color:var(--fd-sub)}
.fd-details>summary::-webkit-details-marker{display:none}
.fd-details>summary::before{content:"›";display:inline-block;transition:transform .15s;font-size:16px;line-height:1}
.fd-details[open]>summary::before{transform:rotate(90deg)}
.fd-details>summary small{font-weight:400}

/* Übersicht */
.fd-issues{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.fd-issue{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:12px;align-items:start;padding:12px 0;border-top:1px solid color-mix(in srgb,var(--fd-line) 60%,transparent)}
.fd-issue:first-child{border-top:0;padding-top:0}
.fd-issue p{margin:3px 0 0;color:var(--fd-sub);font-size:13px}
.fd-level{font-size:11px;font-weight:700;letter-spacing:.03em;text-transform:uppercase;padding:2px 7px;border-radius:6px;white-space:nowrap}
.fd-level--error{background:color-mix(in srgb,var(--fd-danger) 12%,transparent);color:var(--fd-danger)}
.fd-level--warning{background:color-mix(in srgb,var(--fd-warn) 15%,transparent);color:var(--fd-text)}
.fd-level--notice{background:var(--fd-fill);color:var(--fd-sub)}
.fd-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
.fd-stat{border:1px solid var(--fd-line);border-radius:12px;padding:14px 16px;background:var(--fd-bg)}
.fd-stat b{display:block;font-size:24px;line-height:1.1}
.fd-stat span{color:var(--fd-sub);font-size:13px}

/* Einbinden */
.fd-table{width:100%;border-collapse:collapse;font-size:13px}
.fd-table th{text-align:left;font-weight:600;color:var(--fd-sub);padding:6px 8px;border-bottom:1px solid var(--fd-line)}
.fd-table td{padding:7px 8px;border-bottom:1px solid color-mix(in srgb,var(--fd-line) 60%,transparent);vertical-align:top}
.fd-table td:last-child{color:var(--fd-sub);word-break:break-word}
.fd-blocks{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
.fd-blockcard{border:1px solid var(--fd-line);border-radius:10px;padding:12px 14px}
.fd-blockcard--link{background:var(--fd-bg);color:inherit;font:inherit;text-align:left;cursor:pointer}
.fd-blockcard--link:hover{border-color:color-mix(in srgb,var(--fd-text) 25%,var(--fd-line));background:var(--fd-elev)}
.fd-badge--error{background:var(--fd-danger)}
.fd-blockcard p{margin:4px 0 0;color:var(--fd-sub);font-size:13px}
.fd-preview{border:1px solid var(--fd-line);border-radius:10px;padding:16px 18px;background:var(--fd-elev);font-size:14px}
.fd-preview h2,.fd-preview h3{font-size:15px;font-weight:600;margin:16px 0 6px;text-transform:none;letter-spacing:0;color:var(--fd-text)}
.fd-preview h2:first-child,.fd-preview h3:first-child{margin-top:0}
.fd-preview address{font-style:normal;margin:0 0 8px}
.fd-preview p{margin:0 0 8px}
.fd-preview dl{margin:0 0 8px}
.fd-preview .undt-dl__row{display:grid;grid-template-columns:minmax(9em,max-content) 1fr;gap:0 1.5em}
.fd-preview dt{font-weight:600}
.fd-preview dd{margin:0}
.fd-preview a{color:var(--fd-brand)}
/* Bereiche: Editor mit Vorschau daneben */
.fd-mgrid{display:grid;grid-template-columns:minmax(0,1fr) minmax(260px,34%);gap:16px;align-items:start}
@container fdmain (max-width:860px){.fd-mgrid{grid-template-columns:minmax(0,1fr)}}
.fd-side{position:sticky;top:100px}
@container fdmain (max-width:860px){.fd-side{position:static}}
.fd-card__foot{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px}
.fd-linkbtn{border:0;background:none;color:var(--fd-brand);font:inherit;font-size:13px;cursor:pointer;padding:4px 6px;border-radius:6px}
.fd-linkbtn:hover{background:var(--fd-tint)}
.fd-today{display:flex;gap:12px;align-items:center;padding:14px 18px}
.fd-today strong{display:block}
.fd-dot{width:10px;height:10px;border-radius:50%;flex:none;background:color-mix(in srgb,var(--fd-text) 30%,transparent)}
.fd-dot--open{background:var(--fd-ok)}
.fd-chip{font-size:11px;padding:1px 7px;border-radius:6px;background:var(--fd-fill);color:var(--fd-sub);white-space:nowrap}
.fd-empty{margin:0;color:var(--fd-sub);font-size:13px}
.fd-time{width:auto;min-width:96px;font-variant-numeric:tabular-nums}
.fd-date{width:auto;min-width:150px;font-variant-numeric:tabular-nums}
.fd-btn--icon{font-size:15px;line-height:1}

/* Woche */
.fd-days{display:flex;flex-direction:column}
.fd-day{display:grid;grid-template-columns:38px 108px minmax(0,1fr);gap:6px 12px;align-items:center;padding:10px 0;border-top:1px solid color-mix(in srgb,var(--fd-line) 60%,transparent)}
.fd-day:first-child{border-top:0;padding-top:0}
.fd-day__name{display:block;font-weight:600}
.fd-day__state{display:block;font-size:12px;color:var(--fd-sub)}
.fd-day:not(.is-open) .fd-day__name{color:var(--fd-sub)}
.fd-day__slots{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;min-height:36px}
.fd-day__error{flex-basis:100%}
.fd-slot{display:inline-flex;align-items:center;gap:6px}
.fd-and{font-size:12px;color:var(--fd-sub)}
@container fdmain (max-width:520px){.fd-day{grid-template-columns:38px minmax(0,1fr)}.fd-day__slots{grid-column:2}}

/* Listen */
.fd-rep{display:flex;flex-direction:column;gap:8px}
.fd-rep__row{display:grid;gap:8px;align-items:center;padding:10px;border:1px solid var(--fd-line);border-radius:10px;background:var(--fd-elev)}
.fd-rep__row.is-past{opacity:.62}
.fd-rep__tools{display:flex;gap:2px;align-items:center;justify-content:flex-end}
.fd-rep__error{grid-column:1/-1}
.fd-special{grid-template-columns:auto 140px auto minmax(140px,1fr) auto}
.fd-price{grid-template-columns:minmax(0,.8fr) minmax(0,1.4fr) minmax(0,.8fr) auto}
.fd-price__note{grid-column:1/4}
.fd-social{grid-template-columns:20px minmax(0,1.6fr) 150px minmax(0,1fr) auto}
.fd-social__icon{width:20px;height:20px;color:var(--fd-sub)}
.fd-faq{grid-template-columns:minmax(0,1fr)}
.fd-faq__head{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,.8fr) auto;gap:8px;align-items:center}
@container fdmain (max-width:700px){.fd-social{grid-template-columns:20px minmax(0,1fr) minmax(0,1fr)}.fd-social>:nth-child(4){grid-column:2}.fd-special,.fd-price,.fd-faq__head{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.fd-price__note{grid-column:1/-1}}

/* Vorschauen */
.fd-preview h4{font-size:12px}
.fd-pv-hours,.fd-pv-prices{margin:0;display:flex;flex-direction:column;gap:4px}
.fd-pv-hours>div,.fd-pv-prices>div{display:grid;grid-template-columns:minmax(6em,max-content) 1fr;gap:0 1.25em}
.fd-pv-prices>div{grid-template-columns:1fr auto}
.fd-pv-hours dt,.fd-pv-prices dt{font-weight:600}
.fd-pv-hours dd,.fd-pv-prices dd{margin:0;font-variant-numeric:tabular-nums}
.fd-pv-prices dt{font-weight:400}
.fd-pv-note{margin:12px 0 0!important;font-size:13px;color:var(--fd-sub)}
.fd-pv-social{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:4px}
.fd-pv-social--row{flex-direction:row;flex-wrap:wrap;gap:6px 16px}
.fd-pv-social a{display:inline-flex;align-items:center;gap:.4em}
.fd-pv-social__icon{width:1.25em;height:1.25em;flex:none}
.fd-pv-faq details{border-bottom:1px solid var(--fd-line);padding:6px 0}
.fd-pv-faq summary{cursor:pointer;font-weight:600}
.fd-pv-faq details p{margin:6px 0 2px}
.fd-pv-faq dt{font-weight:600;margin-top:8px}
.fd-pv-faq dd{margin:2px 0 0}
.fd-pv-site{border:1px solid var(--fd-line);border-radius:10px;overflow:hidden;background:#fff;color:#1d2327}
.fd-pv-site__page{height:56px;background:repeating-linear-gradient(180deg,transparent 0 14px,#eee 14px 20px);margin:16px;opacity:.7}
.fd-json{margin:0;max-height:520px;overflow:auto;padding:12px;border-radius:8px;background:var(--fd-fill);font:12px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap;word-break:break-word}
.fd-profession{display:flex;flex-direction:column;gap:6px}
.fd-csuggest{display:flex;flex-direction:column;gap:8px;margin:0 0 16px;padding:14px 16px;border-radius:10px;background:var(--fd-fill)}
.fd-csuggest__title{font-size:13px}
.fd-csuggest__text{margin:0;font-size:13px;color:var(--fd-text)}
.fd-csuggest__rules{margin:0;padding-left:18px;font-size:13px}
.fd-csuggest__check{color:var(--fd-warn);font-size:12px}
.fd-csuggest__actions{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.fd-amber{margin:0;font-size:13px;padding-left:14px;position:relative}
.fd-amber::before{content:"";position:absolute;left:0;top:.45em;width:7px;height:7px;border-radius:50%;background:var(--fd-warn)}
.fd-legal-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.fd-legal-row{display:flex;gap:16px;justify-content:space-between;align-items:center;padding:12px 0;border-top:1px solid var(--fd-line)}
.fd-legal-row:first-child{border-top:0}
.fd-legal-row>div:first-child{display:flex;flex-direction:column;gap:2px;min-width:0}
.fd-legal-row__path{font:12px ui-monospace,Menlo,monospace;color:var(--fd-sub);word-break:break-all}
.fd-legal-row__state{display:inline-flex;align-items:center;gap:6px;font-size:13px}
.fd-legal-row__state .fd-dot{width:8px;height:8px}
.fd-legal-row__state--ok .fd-dot{background:var(--fd-ok)}
.fd-legal-row__state--warn .fd-dot{background:var(--fd-warn)}
.fd-legal-row__finding{font-size:12px;color:var(--fd-warn)}
.fd-legal-row__actions{display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:flex-end}
@container fdmain (max-width:560px){.fd-legal-row{flex-direction:column;align-items:flex-start}.fd-legal-row__actions{justify-content:flex-start}}
.fd-onb{border-color:color-mix(in srgb,var(--fd-brand) 35%,var(--fd-line))}
.fd-onb__bar{height:6px;border-radius:3px;background:var(--fd-fill);overflow:hidden;margin:0 0 14px}
.fd-onb__bar span{display:block;height:100%;background:var(--fd-brand);transition:width .3s}
.fd-onb__steps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px}
.fd-onb__step{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:12px;align-items:center;padding:10px 0}
.fd-onb__step p{margin:2px 0 0;font-size:13px;color:var(--fd-sub)}
.fd-onb__num{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:600;border:1.5px solid var(--fd-line);color:var(--fd-sub)}
.fd-onb__step--current .fd-onb__num{border-color:var(--fd-brand);color:var(--fd-brand)}
.fd-onb__step--done .fd-onb__num{background:var(--fd-ok);border-color:var(--fd-ok);color:#fff}
.fd-onb__step--done strong{color:var(--fd-sub);font-weight:500}
.fd-onb__step--open{opacity:.75}
.fd-steps3{list-style:none;counter-reset:fdstep;margin:0;padding:0;display:flex;flex-direction:column;gap:18px}
.fd-steps3>li{counter-increment:fdstep;position:relative;padding-left:38px;display:flex;flex-direction:column;gap:8px}
.fd-steps3>li::before{content:counter(fdstep);position:absolute;left:0;top:-2px;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:600;border:1.5px solid var(--fd-line);color:var(--fd-sub)}
.fd-steps3>li[aria-disabled="true"]{opacity:.6}
.fd-file{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:6px}.fd-file label{cursor:pointer}.fd-file label:focus-within{outline:2px solid var(--fd-brand);outline-offset:2px}.fd-file .is-disabled{opacity:.5;pointer-events:none}
.fd-areas{list-style:none;margin:0;padding:0;border:1px solid var(--fd-line);border-radius:10px}
.fd-area{padding:10px 14px;border-top:1px solid var(--fd-line)}
.fd-area:first-child{border-top:0}
.fd-area label{display:flex;gap:10px;align-items:flex-start;cursor:pointer}
.fd-area label>span{display:flex;flex-direction:column;gap:1px}
.fd-area__sum{font-size:13px;color:var(--fd-sub)}
.fd-area--invalid .fd-area__sum{color:var(--fd-danger)}
.fd-area--missing,.fd-area--invalid{opacity:.75}
.fd-area__diff{margin:6px 0 0 26px;padding:0;list-style:none;font-size:12px;color:var(--fd-sub)}
.fd-area__diff s{opacity:.7}
.fd-area__dropped{margin:6px 0 0 26px;font-size:12px;color:var(--fd-warn)}
.fd-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
/* Schmale Ansicht: am Ende, damit die Grundregeln (.fd-nav, .fd-side) sie nicht überschreiben */
@container fd (max-width:1180px){.fd-shell--preview{grid-template-columns:minmax(0,1fr) minmax(320px,38%)}.fd-shell--preview .fd-nav{grid-column:1/-1;position:static;flex-direction:row;flex-wrap:wrap}.fd-shell--preview .fd-nav button{width:auto}.fd-shell--preview .fd-nav__sep{display:none}}
@container fd (max-width:820px){.fd-shell,.fd-shell--preview{grid-template-columns:minmax(0,1fr)}.fd-nav{position:static;flex-direction:row;flex-wrap:wrap}.fd-nav button{width:auto}.fd-nav__sep{display:none}.fd-side{position:static;max-height:none}}
`;
