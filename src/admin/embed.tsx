/** Seite „Einbinden“ (ohne die Rechtsseiten, siehe legal.tsx): Bausteine, Vorschau des Impressums, Platzhalter, Code für Vorlagen. */
import * as React from "react";
import { BLOCKS } from "../blocks";
import { COMPANY_TABS, FIELDS, tabOf, type FieldDef } from "../engine/register";
import type { FirmendatenData } from "../engine/schema";
import { buildSnapshot, type Block, type Line } from "../engine/snapshot";
import { Card, CopyButton, ListEmpty, ListGroup, ListGroupStack, ListRow, ListToolbar } from "./ui";

function PreviewLine({ line }: { line: Line }) {
	return (
		<>
			{line.map((i, n) =>
				typeof i === "string" ? (
					<React.Fragment key={n}>{i}</React.Fragment>
				) : (
					<a key={n} href={i.href} target="_blank" rel="noreferrer noopener">
						{i.text}
					</a>
				),
			)}
		</>
	);
}

function PreviewLines({ lines }: { lines: Line[] }) {
	return (
		<>
			{lines.map((l, n) => (
				<React.Fragment key={n}>
					{n > 0 ? <br /> : null}
					<PreviewLine line={l} />
				</React.Fragment>
			))}
		</>
	);
}

/** Vorschau der Blöcke ohne innerHTML: dieselbe Struktur wie auf der Website. */
function BlocksPreview({ blocks }: { blocks: Block[] }) {
	return (
		<div className="fd-preview">
			{blocks.map((b, n) => {
				if (b.t === "h") return <h3 key={n}>{b.text}</h3>;
				if (b.t === "ul")
					return (
						<ul key={n}>
							{b.items.map((i) => (
								<li key={i}>{i}</li>
							))}
						</ul>
					);
				if (b.t === "dl")
					return (
						<dl key={n}>
							{b.rows.map((r) => (
								<div className="undt-dl__row" key={r.label}>
									<dt>{r.label}</dt>
									<dd>
										<PreviewLines lines={r.lines} />
									</dd>
								</div>
							))}
						</dl>
					);
				if (b.t === "address")
					return (
						<address key={n}>
							<PreviewLines lines={b.lines} />
						</address>
					);
				return (
					<p key={n}>
						<PreviewLines lines={b.lines} />
					</p>
				);
			})}
		</div>
	);
}

/** Vorschau in der Seitenspalte: der Baustein „Impressum“ mit den aktuellen Angaben */
export function ImprintPreview(props: { data: FirmendatenData }) {
	const { imprint } = React.useMemo(() => buildSnapshot(props.data), [props.data]);
	return (
		<Card title="So sieht das Impressum aus" intro="Baustein „Impressum“, auch mit ungespeicherten Angaben.">
			{imprint.length ? <BlocksPreview blocks={imprint} /> : <p className="fd-help">Noch keine Angaben.</p>}
		</Card>
	);
}

const LABELS = FIELDS as Record<string, FieldDef>;
const EXTRA: Record<string, string> = { address: "Anschrift in einer Zeile", legal_form: "Rechtsform" };

interface Placeholder {
	key: string;
	label: string;
	value: string;
}

/** Platzhalter mit Bedeutung, gruppiert wie die Tabs der Seite „Firma“; `query` sucht in Name, Bedeutung und Wert. */
export function placeholderGroups(values: Record<string, string>, query: string): Array<{ title: string; items: Placeholder[] }> {
	const q = query.trim().toLowerCase();
	const groups = new Map<string, Placeholder[]>(Object.values(COMPANY_TABS).map((t) => [t.label, []]));
	for (const [key, value] of Object.entries(values)) {
		const base = !LABELS[key] && key.endsWith("_link") ? key.slice(0, -5) : key;
		const label = LABELS[key]?.label ?? EXTRA[key] ?? (LABELS[base] ? `${LABELS[base].label} (Link)` : key);
		if (q && !`${key} ${label} ${value}`.toLowerCase().includes(q)) continue;
		const def = LABELS[base];
		groups.get(COMPANY_TABS[def ? tabOf(def.section) : "address"].label)!.push({ key, label, value });
	}
	return [...groups].filter(([, items]) => items.length).map(([title, items]) => ({ title, items }));
}

export function EmbedPage(props: { data: FirmendatenData }) {
	const snap = React.useMemo(() => buildSnapshot(props.data), [props.data]);
	const [query, setQuery] = React.useState("");
	const [open, setOpen] = React.useState<ReadonlySet<string>>(new Set());
	const groups = placeholderGroups(snap.values, query);
	const toggle = (title: string) =>
		setOpen((o) => {
			const n = new Set(o);
			if (!n.delete(title)) n.add(title);
			return n;
		});
	return (
		<>
			<Card flush className="fd-flush" title="Bausteine im Editor" intro="Im Seiteneditor „/“ tippen und den Namen eingeben. Die Angaben bleiben von selbst aktuell.">
				<ul className="eda-rows">
					{BLOCKS.map((b) => (
						<ListRow key={b.type} title={`/${b.label}`} sub={b.description} badges={<CopyButton text={b.label} label={`Namen „${b.label}“ kopieren`} />} />
					))}
				</ul>
			</Card>
			<Card
				title="Platzhalter"
				intro="Für Seitentexte, Überschriften und SEO-Felder."
				info={
					<>
						<p>Der Platzhalter wird auf der Website durch die Angabe ersetzt.</p>
						<p>
							Bedingung am Absatzanfang: <code>[wenn:fax]</code> zeigt den Absatz nur, wenn ein Telefax eingetragen ist.
						</p>
					</>
				}
			>
				<ListToolbar search={{ value: query, onChange: setQuery, label: "Platzhalter suchen", placeholder: "Platzhalter suchen" }} />
				{groups.length ? (
					<ListGroupStack label="Platzhalter">
						{groups.map((g) => (
							<ListGroup key={g.title} variant="card" title={g.title} summary={`${g.items.length} Platzhalter`} open={!!query.trim() || open.has(g.title)} onToggle={query.trim() ? undefined : () => toggle(g.title)}>
								{g.items.map((r) => (
									<ListRow
										key={r.key}
										eyebrow={r.label}
										title={<code className="fd-mono">{`{undt.${r.key}}`}</code>}
										sub={r.value || "Noch leer"}
										badges={<CopyButton text={`{undt.${r.key}}`} label={`Platzhalter „${r.label}“ kopieren`} />}
									/>
								))}
							</ListGroup>
						))}
					</ListGroupStack>
				) : (
					<ListEmpty text="Kein Platzhalter passt zur Suche." action={{ label: "Suche zurücksetzen", onClick: () => setQuery("") }} />
				)}
			</Card>
			<Card title="Für Entwickler" intro="Astro-Komponenten und Abfragen für Vorlagen.">
				<details className="fd-details">
					<summary>Code anzeigen</summary>
					<pre className="fd-json">{`import { getFirmendaten, Impressum, FirmendatenFooter, Oeffnungszeiten, JetztGeoeffnet, Preise, FAQ, SocialMedia } from "emdash-firmendaten/astro";

const fd = await getFirmendaten(Astro);
fd.get("phone")                 // Wert, leer wenn nicht vorhanden
fd.has("vat_id")                // gilt und ist befüllt
fd.title(page.title)            // Platzhalter in Titeln
fd.query("hours_grouped")       // [{ short: "Mo – Fr", times: ["09:00 – 12:30 Uhr", …] }]
fd.query("hours_special", { limit: 3 })
fd.query("faq", { group: "Termine" })
fd.query("social")              // [{ platform, label, url }]
fd.isOpen()  fd.today()?.text   // beim Rendern; im Cache besser <JetztGeoeffnet />
<FirmendatenText value={page.content} />  // statt <PortableText>
<Impressum heading_level={2} />
<Oeffnungszeiten short={false} special={false} />
<JetztGeoeffnet open_text="Wir sind da" />
<Preise group="Massagen" />  <FAQ style="dl" />  <SocialMedia layout="row" />`}</pre>
				</details>
			</Card>
		</>
	);
}
