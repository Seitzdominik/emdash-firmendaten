/** Seite „Einbinden“ (ohne die Rechtsseiten, siehe legal.tsx): Bausteine, Vorschau, Platzhalter, Code für Vorlagen. */
import * as React from "react";
import { BLOCKS } from "../blocks";
import { FIELDS, type FieldDef } from "../engine/register";
import type { FirmendatenData } from "../engine/schema";
import { buildSnapshot, type Block, type Line } from "../engine/snapshot";
import { CopyTag, Section } from "./fields";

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

export function EmbedPage(props: { data: FirmendatenData }) {
	const snap = React.useMemo(() => buildSnapshot(props.data), [props.data]);
	const [filter, setFilter] = React.useState("");
	const labels = FIELDS as Record<string, FieldDef>;
	const extra: Record<string, string> = { address: "Anschrift in einer Zeile", legal_form: "Rechtsform" };
	const rowsList = Object.entries(snap.values)
		.map(([k, v]) => ({ key: k, label: labels[k]?.label ?? extra[k] ?? (k.endsWith("_link") ? `${labels[k.slice(0, -5)]?.label ?? k} (Link)` : k), value: v }))
		.filter((r) => !filter || `${r.key} ${r.label} ${r.value}`.toLowerCase().includes(filter.toLowerCase()));
	return (
		<>
			<Section title="Bausteine im Editor" intro="Im Seiteneditor „/“ tippen und den Namen eingeben. Die Bausteine übernehmen die Angaben automatisch und bleiben aktuell.">
				<div className="fd-blocks">
					{BLOCKS.map((b) => (
						<div key={b.type} className="fd-blockcard">
							<strong>/{b.label}</strong>
							<p>{b.description}</p>
						</div>
					))}
				</div>
			</Section>
			<Section title="Vorschau: Impressum" intro="So erscheint der Baustein „Impressum“ mit den aktuellen Angaben (auch ungespeicherte).">
				{snap.imprint.length ? <BlocksPreview blocks={snap.imprint} /> : <p className="fd-help">Noch keine Angaben.</p>}
			</Section>
			<Section
				title="Platzhalter"
				intro="In Seitentexten, Überschriften und SEO-Feldern. Bedingung am Absatzanfang: [wenn:fax] nur, wenn ein Telefax eingetragen ist."
				actions={<input className="fd-input" style={{ width: 200 }} placeholder="Suchen …" aria-label="Platzhalter suchen" value={filter} onChange={(e) => setFilter(e.target.value)} />}
			>
				<table className="fd-table">
					<thead>
						<tr>
							<th>Platzhalter</th>
							<th>Angabe</th>
							<th>Aktueller Wert</th>
						</tr>
					</thead>
					<tbody>
						{rowsList.map((r) => (
							<tr key={r.key}>
								<td>
									<CopyTag text={`{undt.${r.key}}`} label={r.label} />
								</td>
								<td>{r.label}</td>
								<td>{r.value || "—"}</td>
							</tr>
						))}
					</tbody>
				</table>
			</Section>
			<Section title="Für Entwickler" intro="Astro-Komponenten und Abfrage-API für Vorlagen.">
				<details className="fd-details">
					<summary>Code anzeigen</summary>
					<pre className="fd-vars" style={{ whiteSpace: "pre-wrap" }}>{`import { getFirmendaten, Impressum, FirmendatenFooter, Oeffnungszeiten, JetztGeoeffnet, Preise, FAQ, SocialMedia } from "../plugins/firmendaten/astro"; // später: "emdash-firmendaten/astro"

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
			</Section>
		</>
	);
}
