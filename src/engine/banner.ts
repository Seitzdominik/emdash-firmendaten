/**
 * Infobanner: Markup aus escapten Teilen, festes Skript, eigenes CSS (Port von UNDT_Blocks::banner_*).
 *
 * Cachefest: Der Server gibt das Banner aus, solange der Zeitraum nicht vorbei ist; liegt der Beginn
 * noch in der Zukunft, kommt es mit `hidden`. Das Skript prüft den Zeitraum im Browser in der Zeitzone
 * der Website nach und blendet ein oder aus. So stimmt es auch mit einer älteren Seite aus dem Cache.
 *
 * Das Skript enthält keine Angaben, es liest alles aus data-Attributen (escapt). Die Kennung ist hex.
 */
import type { BannerSnapshot } from "./content";
import { esc } from "./html";

export type BannerPhase = "active" | "before" | "ended";

export function bannerPhase(b: BannerSnapshot, today: string): BannerPhase {
	if (b.to && today > b.to) return "ended";
	if (b.from && today < b.from) return "before";
	return "active";
}

function paragraphs(text: string): string {
	return text
		.trim()
		.split(/\n\s*\n/)
		.map((p) => p.trim())
		.filter(Boolean)
		.map((p) => `<p>${p.split("\n").map(esc).join("<br>")}</p>`)
		.join("");
}

const SAFE_HREF = /^(https?:\/\/|\/(?!\/))/i;

/** Markup des Banners; leer, wenn der Zeitraum vorbei ist. */
export function bannerHtml(b: BannerSnapshot, opts: { today: string; timeZone: string; preview?: boolean }): string {
	const phase = bannerPhase(b, opts.today);
	if (phase === "ended" && !opts.preview) return "";
	const key = b.key.replace(/[^a-f0-9]/g, "");
	const attrs = [
		`class="undt-banner undt-banner--${b.type}"`,
		`role="region"`,
		`aria-label="Hinweis"`,
		`data-undt-banner="${key}"`,
		`data-tz="${esc(opts.timeZone)}"`,
		b.from ? `data-from="${esc(b.from)}"` : "",
		b.to ? `data-to="${esc(b.to)}"` : "",
		phase === "before" && !opts.preview ? "hidden" : "",
	]
		.filter(Boolean)
		.join(" ");
	let html = `<div ${attrs}><div class="undt-banner__inner"><div class="undt-banner__text">${paragraphs(b.text)}</div>`;
	if (b.linkUrl && SAFE_HREF.test(b.linkUrl)) html += `<a class="undt-banner__link" href="${esc(b.linkUrl)}">${esc(b.linkText)}</a>`;
	if (b.dismissible) html += `<button type="button" class="undt-banner__close" data-undt-banner-close aria-label="Hinweis schließen">&times;</button>`;
	return `${html}</div></div>`;
}

/** Strukturelles CSS mit den drei Arten; Farben über --undt-banner-* anpassbar. Kein Rot, kein Grün. */
export const BANNER_CSS =
	".undt-banner{--undt-bg:var(--undt-banner-neutral-bg,#f2f2f1);--undt-fg:var(--undt-banner-neutral-fg,#1d2327);--undt-accent:var(--undt-banner-neutral-accent,#8e8e98);" +
	"background:var(--undt-bg);color:var(--undt-fg);border-left:4px solid var(--undt-accent);font-size:var(--undt-banner-font-size,.875em);line-height:1.5}" +
	".undt-banner[hidden]{display:none!important}" +
	".undt-banner--info{--undt-bg:var(--undt-banner-info-bg,#eaf2fa);--undt-fg:var(--undt-banner-info-fg,#12395c);--undt-accent:var(--undt-banner-info-accent,#2271b1)}" +
	".undt-banner--warning{--undt-bg:var(--undt-banner-warning-bg,#fdf3e7);--undt-fg:var(--undt-banner-warning-fg,#5c3108);--undt-accent:var(--undt-banner-warning-accent,#e0923a)}" +
	".undt-banner__inner{display:flex;flex-wrap:wrap;align-items:center;gap:.5em 1em;max-width:var(--undt-banner-width,72em);margin:0 auto;padding:.75em 1em}" +
	".undt-banner__text{flex:1 1 16em}.undt-banner__text>p{margin:0}.undt-banner__text>p+p{margin-top:.5em}" +
	".undt-banner__link{color:inherit;font-weight:bolder}" +
	".undt-banner__close{flex:0 0 auto;padding:0 .4em;border:0;border-radius:.15em;background:none;color:inherit;font:inherit;font-size:1.4em;line-height:1;cursor:pointer}" +
	".undt-banner__close:hover,.undt-banner__close:focus-visible{box-shadow:inset 0 0 0 1px currentColor}";

/**
 * Prüft Zeitraum und „weggeklickt“, bindet den Schließen-Knopf und setzt danach den Fokus auf das
 * nächste bedienbare Element. Mehrfach eingebunden schadet es nicht (undtInit).
 */
export const BANNER_SCRIPT =
	"(function(){var L=document.querySelectorAll('[data-undt-banner]'),i;for(i=0;i<L.length;i++)(function(e){" +
	"if(e.undtInit)return;e.undtInit=1;var k=(e.getAttribute('data-undt-banner')||'').replace(/[^a-f0-9]/g,''),s='undt-banner-'+k,c=false,t='';" +
	"try{c=!!localStorage.getItem(s)}catch(x){}" +
	"try{t=new Intl.DateTimeFormat('en-CA',{timeZone:e.getAttribute('data-tz')||'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}catch(x){}" +
	"var f=e.getAttribute('data-from')||'',u=e.getAttribute('data-to')||'';" +
	"if(c||(t&&((f&&t<f)||(u&&t>u)))){e.hidden=true;return}e.hidden=false;" +
	"var b=e.querySelector('[data-undt-banner-close]');if(!b)return;" +
	"b.addEventListener('click',function(){var a=document.querySelectorAll('[data-undt-banner=\"'+k+'\"]'),j,n;for(j=0;j<a.length;j++)a[j].hidden=true;" +
	"try{localStorage.setItem(s,'1')}catch(x){}" +
	"n=document.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]:not([tabindex=\"-1\"])');" +
	"for(j=0;j<n.length;j++){if(e.contains(n[j])||!(e.compareDocumentPosition(n[j])&4)||n[j].disabled||!n[j].getClientRects().length)continue;n[j].focus();if(document.activeElement===n[j])return}});" +
	"})(L[i]);})();";
