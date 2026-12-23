/**
 * Eigene Stile der Firmendaten (Präfix „fd-“), zusätzlich zu UI_CSS der gemeinsamen Bausteine. Farben und Maße kommen
 * aus deren Variablen (--eda-*), damit Hell und Dunkel aus einer Quelle stammen.
 */
export const ADMIN_CSS = `
/* Seite */
.fd-page{display:flex;flex-direction:column;gap:16px;min-width:0}
.fd-page:focus{outline:none}
.fd-start{align-self:flex-start}
.fd-listhead{margin:0;font-weight:600}
.fd-loading{color:var(--eda-sub)}
.fd-formline{display:flex;gap:8px;align-items:flex-start;justify-content:space-between;margin:-6px 0 0;font-size:13px;color:var(--eda-sub)}
.fd-formline strong{font-weight:600;color:var(--eda-text)}
.fd-areas-nav{display:flex;flex-direction:column;gap:10px}
.fd-areas-nav h3{margin:0;font-size:15px;font-weight:600}
.fd-onb{border-color:color-mix(in srgb,var(--eda-brand) 35%,var(--eda-line))}

.fd code{font-family:ui-monospace,Menlo,Consolas,monospace}

.fd-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}

/* Tab-Leiste wie in Commerce */
.fd-tabs{display:flex;flex-wrap:nowrap;column-gap:2px;overflow-x:auto;overflow-y:hidden;scrollbar-width:thin;box-shadow:inset 0 -1px 0 var(--eda-line);scroll-margin-top:calc(var(--eda-head-h,84px) + 12px)}
.fd-tabs.is-cut-start{-webkit-mask-image:linear-gradient(to right,transparent,#000 40px);mask-image:linear-gradient(to right,transparent,#000 40px)}
.fd-tabs.is-cut-end{-webkit-mask-image:linear-gradient(to right,#000 calc(100% - 40px),transparent);mask-image:linear-gradient(to right,#000 calc(100% - 40px),transparent)}
.fd-tabs.is-cut-start.is-cut-end{-webkit-mask-image:linear-gradient(to right,transparent,#000 40px,#000 calc(100% - 40px),transparent);mask-image:linear-gradient(to right,transparent,#000 40px,#000 calc(100% - 40px),transparent)}
.fd-tabs [role="tab"]{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;padding:8px 12px;border:0;border-bottom:2px solid transparent;background:none;color:var(--eda-sub);font:inherit;font-size:13px;font-weight:500;white-space:nowrap;cursor:pointer}
.fd-tabs [role="tab"]:hover{color:var(--eda-text)}
.fd-tabs [role="tab"].is-active{color:var(--eda-text);border-bottom-color:var(--eda-brand)}
.fd-tabs [role="tab"]:focus-visible{outline:2px solid var(--eda-brand);outline-offset:-2px;border-radius:4px}

/* Felder: Beschriftung oben, Breite nach Inhalt (ch = Breite einer Ziffer, dazu Innenabstand) */
.fd .eda-group--card{overflow:visible}
@container edamain (max-width:560px){.fd .eda-group--card .eda-group__headbtn{flex-wrap:wrap;row-gap:4px}.fd .eda-group--card .eda-group__name{flex:1 1 0;max-width:none;white-space:normal}.fd .eda-group--card .eda-group__summary{flex:0 1 100%;margin:0;padding:0;text-align:left}.fd .eda-group--card button .eda-group__summary{padding-left:24px}}
.fd-fields{display:flex;flex-direction:column;gap:18px;min-width:0}
.fd-pair{display:flex;flex-wrap:wrap;gap:18px 20px;align-items:flex-start}
.fd-pair>.eda-field{max-width:100%}
.fd-pair:has(.eda-info)>.eda-field>.eda-label-row{min-height:28px}
@container edamain (max-width:720px){.fd-pair:not(:has(>.fd-w--xs)){flex-direction:column}}
/* Info-Fenster an der Zeile der Beschriftung ausrichten, sonst läuft es schmal rechts aus dem Bild */
.fd :is(.eda-label-row,.eda-card__title){position:relative}
.fd :is(.eda-label-row,.eda-card__title) .eda-info{position:static}
.fd :is(.eda-label-row,.eda-card__title) .eda-info__pop{width:min(340px,calc(100cqw - 34px))}
@container edamain (max-width:460px){.fd .fd-toggle .eda-info__pop{left:-50px}}
.fd-field__row{display:flex;gap:6px;align-items:center;min-width:0}
.fd-field__row>.fd-input,.fd-field__row>.fd-profession{width:var(--fd-w);max-width:100%;flex:0 1 auto}
.fd-field__row>.eda-copy{flex:none}
.fd-field__row>textarea{align-self:stretch}
.fd-field__row>textarea+.eda-copy{align-self:flex-start;margin-top:5px}
.fd-w--xs{--fd-w:calc(9ch + 22px)}
.fd-w--s{--fd-w:calc(20ch + 22px)}
.fd-w--m{--fd-w:calc(34ch + 22px)}
.fd-w--l{--fd-w:calc(52ch + 22px)}
.fd-w--full{--fd-w:calc(70ch + 22px)}
.fd-optional{font-weight:400;font-size:12px;color:var(--eda-sub)}
.fd-missing{margin:0;font-size:12px;color:var(--eda-text)}
.fd-missing::before{content:"⚠ ";color:var(--eda-warn)}
.fd-input[aria-invalid=true]{border-color:var(--eda-danger)}
.fd-input[aria-invalid=true]:focus{outline-color:var(--eda-danger)}
.fd-details{border-top:1px solid var(--eda-line);padding-top:12px}
.fd-details>summary{cursor:pointer;list-style:none;display:flex;flex-wrap:wrap;gap:0 6px;align-items:center;width:fit-content;border-radius:6px;font-weight:500;color:var(--eda-sub)}
.fd-details>summary:hover{color:var(--eda-text)}
.fd-details>summary:focus-visible{outline:2px solid var(--eda-brand);outline-offset:3px}
.fd-details>summary::-webkit-details-marker{display:none}
.fd-details>summary::before{content:"";width:6px;height:6px;margin:0 5px 0 3px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(-45deg);transition:transform .15s}
.fd-details[open]>summary::before{transform:rotate(45deg)}
.fd-details>summary small{font-weight:400;font-size:12px}
.fd-details>.fd-fields{padding-top:14px}

/* Cards mit Zeilen: Info-Fenster und Menüs dürfen herausragen; Untertitel brechen um statt abzuschneiden */
.fd .fd-flush{overflow:visible}
.fd-flush>.eda-rows>li:last-child>.eda-row{border-radius:0 0 11px 11px}
.fd-flush__notes{display:flex;flex-direction:column;gap:10px;padding:14px 16px}
.fd-flush__notes+.eda-rows{border-top:1px solid var(--eda-line)}
.fd-sum{font-size:13px;color:var(--eda-sub)}
.fd .eda-row__sub{white-space:normal;overflow-wrap:anywhere}
.fd .eda-row--static .eda-row__edit{display:none}
.fd .eda-row--static{grid-template-columns:var(--eda-row-cols,auto minmax(0,1fr) auto)}
.fd .eda-row--static.eda-row--noicon{grid-template-columns:var(--eda-row-cols,minmax(0,1fr) auto)}
@container edamain (max-width:560px){.fd .eda-row--static .eda-row__badges:has(.fd-switch,.eda-copy){grid-column:auto;justify-content:flex-end}}

/* Schalter */
.fd-toggle{display:flex;gap:12px;align-items:flex-start}
.fd-toggle__text{display:flex;flex-direction:column;gap:2px;min-width:0}
.fd-toggle__title{font-weight:500;cursor:pointer}

.fd-badge{display:inline-block;min-width:18px;padding:0 5px;border-radius:9px;font-size:11px;font-weight:600;line-height:18px;text-align:center;background:var(--eda-warn);color:#fff}

.fd-help{margin:0;font-size:12px;color:var(--eda-sub);display:block;line-height:1.4}
.fd-error{margin:0;font-size:12px;color:var(--eda-danger)}
.fd-stack{display:flex;flex-direction:column;gap:14px}

/* Eingaben */
.fd-input{height:36px;padding:0 10px;border:1px solid var(--eda-line);border-radius:var(--eda-r);background:var(--eda-bg);color:var(--eda-text);font:inherit;min-width:0;width:100%}
.fd-input:hover{border-color:color-mix(in srgb,var(--eda-text) 25%,var(--eda-line))}
.fd-input:focus{outline:2px solid var(--eda-brand);outline-offset:-1px;border-color:transparent}
.fd-input.is-invalid{border-color:var(--eda-danger)}
.fd-select{padding-right:6px;cursor:pointer}
.fd-mono{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px}

.fd-switch{appearance:none;-webkit-appearance:none;flex:none;width:38px;height:22px;margin:0;border-radius:11px;background:color-mix(in srgb,var(--eda-text) 22%,transparent);
position:relative;cursor:pointer;transition:background .15s}
.fd-switch::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgb(0 0 0/.25);transition:transform .15s}
.fd-switch:checked{background:var(--eda-brand)}
.fd-switch:checked::after{transform:translateX(16px)}
.fd-switch:focus-visible{outline:2px solid var(--eda-brand);outline-offset:2px}

/* Meldungen */
.fd-msg{border-radius:10px;padding:10px 14px;font-size:13px;border:1px solid}
.fd-msg p{margin:0 0 8px}
.fd-msg a{color:inherit;font-weight:600;text-decoration:underline;text-underline-offset:2px}
.fd-msg ul{margin:6px 0 0;padding-left:18px}
.fd-msg--error{border-color:color-mix(in srgb,var(--eda-danger) 40%,transparent);background:color-mix(in srgb,var(--eda-danger) 7%,transparent)}
.fd-msg--warn{border-color:color-mix(in srgb,var(--eda-warn) 45%,transparent);background:color-mix(in srgb,var(--eda-warn) 8%,transparent)}
.fd-msg--ok{border-color:color-mix(in srgb,var(--eda-ok) 40%,transparent);background:color-mix(in srgb,var(--eda-ok) 7%,transparent)}

/* Firmendaten: Rechtsform-Karte */
.fd-questions{display:flex;flex-direction:column;gap:14px;padding-top:16px;border-top:1px solid var(--eda-line)}
.fd-q--nested{margin-left:50px}
.fd-basis{font-size:11px;color:var(--eda-sub);font-family:ui-monospace,Menlo,monospace}

/* Feldzeilen */
textarea.fd-input{height:auto;min-height:76px;padding:8px 10px;resize:vertical;line-height:1.45}
.fd-input[readonly]{background:var(--eda-fill);color:var(--eda-sub)}

.fd-preview{border:1px solid var(--eda-line);border-radius:10px;padding:16px 18px;background:var(--eda-elev);font-size:14px}
.fd-preview h2,.fd-preview h3{font-size:15px;font-weight:600;margin:16px 0 6px;text-transform:none;letter-spacing:0;color:var(--eda-text)}
.fd-preview h2:first-child,.fd-preview h3:first-child{margin-top:0}
.fd-preview address{font-style:normal;margin:0 0 8px}
.fd-preview p{margin:0 0 8px}
.fd-preview dl{margin:0 0 8px}
.fd-preview .undt-dl__row{display:grid;grid-template-columns:minmax(6em,max-content) minmax(0,1fr);gap:0 1.25em}
.fd-preview dt{font-weight:600}
.fd-preview dd{margin:0;overflow-wrap:anywhere}
.fd-preview a{color:var(--eda-brand)}
.fd-linkbtn{border:0;background:none;color:color-mix(in srgb,var(--eda-brand) 60%,var(--eda-text));font:inherit;font-size:13px;cursor:pointer;padding:4px 0;border-radius:6px}
.fd-linkbtn:hover{text-decoration:underline}

.fd-time{width:calc(7ch + 40px);font-variant-numeric:tabular-nums}
.fd-date{min-width:calc(13ch + 22px);font-variant-numeric:tabular-nums}

/* Woche */
.fd-days{display:flex;flex-direction:column}
.fd-day{display:grid;grid-template-columns:38px 108px minmax(0,1fr);gap:6px 12px;align-items:center;padding:10px 0;border-top:1px solid color-mix(in srgb,var(--eda-line) 60%,transparent)}
.fd-day:first-child{border-top:0;padding-top:0}
.fd-day__name{display:block;font-weight:600}
.fd-day__state{display:block;font-size:12px;color:var(--eda-sub)}
.fd-day:not(.is-open) .fd-day__name{color:var(--eda-sub)}
.fd-day__slots{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;min-height:36px}
.fd-day__error{flex-basis:100%}
.fd-slot{display:inline-flex;align-items:center;gap:6px}
.fd-and{font-size:12px;color:var(--eda-sub)}
@container edamain (max-width:520px){.fd-day{grid-template-columns:38px minmax(0,1fr)}.fd-day__slots{grid-column:2}}

/* Listen */
.fd-rep{display:flex;flex-direction:column;gap:8px}
.fd-rep__row{display:grid;gap:8px;align-items:center;padding:10px;border:1px solid var(--eda-line);border-radius:10px;background:var(--eda-elev)}
.fd-rep__row.is-past{opacity:.62}
.fd-rep__tools{display:flex;gap:2px;align-items:center;justify-content:flex-end}
.fd-rep__error{grid-column:1/-1}
.fd-special{grid-template-columns:auto calc(13ch + 32px) auto minmax(140px,1fr) auto}
.fd-price{grid-template-columns:minmax(0,1fr) minmax(0,1.6fr) calc(12ch + 22px) auto}
.fd-price__price{text-align:right;font-variant-numeric:tabular-nums}
.fd-price__note{grid-column:1/4}
.fd-price>.fd-rep__tools{grid-area:1/4}
/* Adresse oben über die ganze Breite, darunter Plattform und Bezeichnung */
.fd-social{grid-template-columns:20px minmax(0,1fr) minmax(0,1fr) auto}
.fd-social>:nth-child(2){grid-column:2/4}
.fd-social>:nth-child(3){grid-column:2}
.fd-social>.fd-rep__tools{grid-area:1/4}
.fd-social__icon{width:20px;height:20px;color:var(--eda-sub)}
.fd-faq{grid-template-columns:minmax(0,1fr)}
.fd-faq__head{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,.8fr) auto;gap:8px;align-items:center}
@container edamain (max-width:700px){.fd-special,.fd-faq__head{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
@container edamain (max-width:520px){.fd-price{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.fd-price__note{grid-column:1/-1}.fd-price>.fd-rep__tools{grid-area:auto;grid-column:1/-1}.fd-social{grid-template-columns:20px minmax(0,1fr)}.fd-social>:nth-child(n+2):not(.fd-rep__tools),.fd-social>.fd-rep__tools{grid-area:auto;grid-column:2}}

/* Vorschauen */
.fd-pv-today{margin:0 0 12px!important}
.fd-pv-today .fd-help{margin-top:2px}
.fd-preview h4{margin:14px 0 6px;font-size:12px}
.fd-preview>h4:first-child{margin-top:0}
.fd-pv-hours,.fd-pv-prices{margin:0;display:flex;flex-direction:column;gap:4px}
.fd-pv-hours>div,.fd-pv-prices>div{display:grid;grid-template-columns:minmax(6em,max-content) 1fr;gap:0 1.25em}
.fd-pv-prices>div{grid-template-columns:1fr auto}
.fd-pv-hours dt,.fd-pv-prices dt{font-weight:600}
.fd-pv-hours dd,.fd-pv-prices dd{margin:0;font-variant-numeric:tabular-nums}
.fd-pv-prices dt{font-weight:400}
.fd-pv-note{margin:12px 0 0!important;font-size:13px;color:var(--eda-sub)}
.fd-pv-social{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:4px}
.fd-pv-social--row{flex-direction:row;flex-wrap:wrap;gap:6px 16px}
.fd-pv-social a{display:inline-flex;align-items:center;gap:.4em}
.fd-pv-social__icon{width:1.25em;height:1.25em;flex:none}
.fd-pv-faq details{border-bottom:1px solid var(--eda-line);padding:6px 0}
.fd-pv-faq summary{cursor:pointer;font-weight:600}
.fd-pv-faq details p{margin:6px 0 2px}
.fd-pv-faq dt{font-weight:600;margin-top:8px}
.fd-pv-faq dd{margin:2px 0 0}
.fd-pv-site{border:1px solid var(--eda-line);border-radius:10px;overflow:hidden;background:#fff;color:#1d2327}
.fd-pv-site__page{height:56px;background:repeating-linear-gradient(180deg,transparent 0 14px,#eee 14px 20px);margin:16px;opacity:.7}
.fd-json{margin:0;max-height:520px;overflow:auto;padding:12px;border-radius:8px;background:var(--eda-fill);font:12px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap;word-break:break-word}
.fd-profession{display:flex;flex-direction:column;gap:6px}
.fd-csuggest{display:flex;flex-direction:column;gap:8px;margin:0;padding:14px 16px;border-radius:10px;background:var(--eda-fill)}
.fd-csuggest__title{font-size:13px}
.fd-csuggest__text{margin:0;font-size:13px;color:var(--eda-text)}
.fd-csuggest__rules{margin:0;padding-left:18px;list-style:disc;font-size:13px}
.fd-csuggest__check{color:var(--eda-warn);font-size:12px}
.fd-csuggest__actions{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.fd-amber{margin:0;font-size:13px;padding-left:14px;position:relative}
.fd-amber::before{content:"";position:absolute;left:0;top:.45em;width:7px;height:7px;border-radius:50%;background:var(--eda-warn)}

.fd-onb__steps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px}
.fd-onb__step{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:12px;align-items:center;padding:10px 0}
.fd-onb__step p{margin:2px 0 0;font-size:13px;color:var(--eda-sub)}
.fd-onb__num{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:600;border:1.5px solid var(--eda-line);color:var(--eda-sub)}
.fd-onb__step--current .fd-onb__num{border-color:var(--eda-brand);color:var(--eda-brand)}
.fd-onb__step--done .fd-onb__num{background:var(--eda-ok);border-color:var(--eda-ok);color:#fff}
.fd-onb__step--done strong{color:var(--eda-sub);font-weight:500}
.fd-onb__step--open{opacity:.75}
.fd-steps3{list-style:none;counter-reset:fdstep;margin:0;padding:0;display:flex;flex-direction:column;gap:18px}
.fd-steps3>li{counter-increment:fdstep;position:relative;padding-left:38px;display:flex;flex-direction:column;gap:8px}
.fd-steps3>li::before{content:counter(fdstep);position:absolute;left:0;top:-2px;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:600;border:1.5px solid var(--eda-line);color:var(--eda-sub)}
.fd-steps3>li[aria-disabled="true"]{opacity:.6}
.fd-file{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:6px}.fd-file label{cursor:pointer}.fd-file label:focus-within{outline:2px solid var(--eda-brand);outline-offset:2px}.fd-file .is-disabled{opacity:.5;pointer-events:none}
.fd-areas{list-style:none;margin:0;padding:0;border:1px solid var(--eda-line);border-radius:10px}
.fd-area{padding:10px 14px;border-top:1px solid var(--eda-line)}
.fd-area:first-child{border-top:0}
.fd-area label{display:flex;gap:10px;align-items:flex-start;cursor:pointer}
.fd-area label>span{display:flex;flex-direction:column;gap:1px}
.fd-area__sum{font-size:13px;color:var(--eda-sub)}
.fd-area--invalid .fd-area__sum{color:var(--eda-danger)}
.fd-area--missing,.fd-area--invalid{opacity:.75}
.fd-area__diff{margin:6px 0 0 26px;padding:0;list-style:none;font-size:12px;color:var(--eda-sub)}
.fd-area__diff s{opacity:.7}
.fd-area__dropped{margin:6px 0 0 26px;font-size:12px;color:var(--eda-warn)}
`;
