/**
 * Liste der Bausteine für EmDash (componentsEntry im Descriptor). EmDash hängt sie in <PortableText> ein.
 *
 * Hier darf nichts „emdash/ui“ laden, auch nicht über eine der Komponenten: „emdash/ui“ lädt selbst diese Liste.
 * Im Kreis wäre sie leer, sobald eine Website etwas aus diesem Paket vor „emdash/ui“ lädt, und die Bausteine
 * fehlten ohne sichtbaren Fehler. Deshalb steht FirmendatenText nur in ./index.ts.
 */
import Address from "./Address.astro";
import Banner from "./Banner.astro";
import Faq from "./Faq.astro";
import Footer from "./Footer.astro";
import Hours from "./Hours.astro";
import HoursToday from "./HoursToday.astro";
import Impressum from "./Impressum.astro";
import LegalLinks from "./LegalLinks.astro";
import OpenNow from "./OpenNow.astro";
import Prices from "./Prices.astro";
import Privacy from "./Privacy.astro";
import Social from "./Social.astro";

export const blockComponents = {
	"undt-imprint": Impressum,
	"undt-address": Address,
	"undt-footer": Footer,
	"undt-legal-links": LegalLinks,
	"undt-privacy": Privacy,
	"undt-hours": Hours,
	"undt-hours-today": HoursToday,
	"undt-open-now": OpenNow,
	"undt-prices": Prices,
	"undt-faq": Faq,
	"undt-social": Social,
	"undt-banner": Banner,
};
