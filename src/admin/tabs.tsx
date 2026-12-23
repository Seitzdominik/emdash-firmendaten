/**
 * Tab-Leiste in einer Zeile, wie in den Einstellungen von Commerce: Wird es eng, scrollt sie waagerecht mit Verlauf
 * am Rand, der gewählte Tab bleibt sichtbar. Pfeiltasten, Pos1 und Ende wechseln den Tab. Vorläufig hier, bis die
 * gemeinsamen Bausteine eine Tab-Leiste haben.
 */
import * as React from "react";

export interface TabItem<T extends string> {
	id: T;
	label: string;
	/** Zähler hinter dem Namen, mit eigenem Text für Screenreader */
	badge?: number;
	badgeLabel?: string;
}

/** An welchen Seiten die Leiste abgeschnitten ist */
export function tabEdges(scrollLeft: number, barWidth: number, scrollWidth: number): { start: boolean; end: boolean } {
	return { start: scrollLeft > 1, end: scrollLeft + barWidth < scrollWidth - 1 };
}

/** Neue Scrollposition, damit der Tab mit etwas Rand ganz zu sehen ist */
export function tabScrollLeft(scrollLeft: number, barWidth: number, left: number, width: number, margin = 16): number {
	if (left - margin < scrollLeft) return Math.max(0, left - margin);
	if (left + width + margin > scrollLeft + barWidth) return left + width + margin - barWidth;
	return scrollLeft;
}

/** Ziel einer Taste in der Leiste, null für alle anderen Tasten */
export function tabKeyTarget(key: string, index: number, count: number): number | null {
	if (key === "ArrowRight") return (index + 1) % count;
	if (key === "ArrowLeft") return (index - 1 + count) % count;
	if (key === "Home") return 0;
	if (key === "End") return count - 1;
	return null;
}

export const tabId = (prefix: string, id: string) => `${prefix}-tab-${id}`;
export const panelId = (prefix: string) => `${prefix}-panel`;

export function TabBar<T extends string>(props: { prefix: string; label: string; tabs: TabItem<T>[]; active: T; onChange: (id: T) => void }) {
	const { prefix, tabs, active, onChange } = props;
	const bar = React.useRef<HTMLDivElement>(null);
	const [edges, setEdges] = React.useState({ start: false, end: false });
	const measure = React.useCallback(() => {
		const el = bar.current;
		if (!el) return;
		const next = tabEdges(el.scrollLeft, el.clientWidth, el.scrollWidth);
		setEdges((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
	}, []);
	/** Gewählten Tab ins Bild holen; verschiebt nur die Leiste, nie die Seite */
	const reveal = React.useCallback(() => {
		const el = bar.current;
		const tab = document.getElementById(tabId(prefix, active));
		if (el && tab) el.scrollLeft = tabScrollLeft(el.scrollLeft, el.clientWidth, tab.offsetLeft - el.offsetLeft, tab.offsetWidth);
		measure();
	}, [active, prefix, measure]);
	React.useLayoutEffect(reveal, [reveal, tabs.length]);
	React.useEffect(() => {
		if (!bar.current || typeof ResizeObserver === "undefined") return;
		const ro = new ResizeObserver(reveal);
		ro.observe(bar.current);
		return () => ro.disconnect();
	}, [reveal]);
	const onKeyDown = (e: React.KeyboardEvent, i: number) => {
		const next = tabKeyTarget(e.key, i, tabs.length);
		if (next === null) return;
		e.preventDefault();
		onChange(tabs[next]!.id);
		document.getElementById(tabId(prefix, tabs[next]!.id))?.focus({ preventScroll: true });
	};
	return (
		<div ref={bar} className={["fd-tabs", edges.start ? "is-cut-start" : "", edges.end ? "is-cut-end" : ""].filter(Boolean).join(" ")} role="tablist" aria-label={props.label} onScroll={measure}>
			{tabs.map((t, i) => (
				<button key={t.id} type="button" role="tab" id={tabId(prefix, t.id)} aria-selected={t.id === active} aria-controls={panelId(prefix)} tabIndex={t.id === active ? 0 : -1} className={t.id === active ? "is-active" : undefined} onClick={() => onChange(t.id)} onKeyDown={(e) => onKeyDown(e, i)}>
					{t.label}
					{t.badge ? (
						<span className="fd-badge">
							<span aria-hidden="true">{t.badge}</span>
							<span className="eda-sr">, {t.badgeLabel ?? t.badge}</span>
						</span>
					) : null}
				</button>
			))}
		</div>
	);
}
