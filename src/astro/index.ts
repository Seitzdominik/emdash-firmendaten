/** Website-Komponenten. `blockComponents` wird von EmDash automatisch in <PortableText> eingehängt. */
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

export { Address, Impressum, Privacy as Datenschutz, LegalLinks as Rechtslinks, Footer as FirmendatenFooter };
export { Hours as Oeffnungszeiten, HoursToday as HeuteGeoeffnet, OpenNow as JetztGeoeffnet, Prices as Preise, Faq as FAQ, Social as SocialMedia, Banner as Infobanner };
export { default as FirmendatenText } from "./FirmendatenText.astro";
export { default as Blocks } from "./Blocks.astro";
export { getFirmendaten, type Firmendaten } from "./data";
/**
 * Text des Infobanner-Skripts, genau so, wie es als Fragment bzw. im Baustein ausgeliefert wird.
 * Für eine Content-Security-Policy mit Hash ('sha256-…'); der Text ist fest und enthält kein „</“.
 */
export { BANNER_SCRIPT } from "../engine/banner";
