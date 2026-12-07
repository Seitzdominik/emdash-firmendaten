/**
 * „Heute geöffnet“ und „Jetzt geöffnet“ cachefest.
 *
 * Der Server gibt den Stand zum Zeitpunkt des Renderns aus. Steht die Seite länger im Cache, stimmt der
 * nicht mehr. Deshalb tragen die Elemente die Woche und die nächsten Sondertermine als data-Attribute,
 * und ein festes Skript rechnet im Browser in der Zeitzone der Website nach (dieselbe Logik wie
 * isOpenAt/dayFor in hours.ts). Das Skript enthält keine Angaben; Texte setzt es nur über textContent.
 * Es wird nur dort eingebunden, wo einer der beiden Bausteine steht.
 */
import type { HoursSnapshot } from "./content";
import { addDays, upcomingSpecial } from "./hours";

/** Kompakte Woche: { mon: [["09:00","12:30"],…], … }; geschlossen = leere Liste */
export type LiveWeek = Record<string, [string, string][]>;
/** Kompakter Sondertermin: [Datum, von, bis, Hinweis]; geschlossen = von und bis leer */
export type LiveSpecial = [string, string, string, string];

/** data-Attribute für ein Live-Element (Sondertermine ab gestern, für Fenster über Mitternacht). */
export function liveData(hours: HoursSnapshot, today: string): { week: string; special: string } {
	const week: LiveWeek = Object.fromEntries(Object.entries(hours.week).map(([d, slots]) => [d, slots.map((s) => [s.from, s.to] as [string, string])]));
	const special: LiveSpecial[] = upcomingSpecial(hours.special, addDays(today, -1))
		.slice(0, 60)
		.map((s) => [s.date, s.closed ? "" : s.from, s.closed ? "" : s.to, s.note]);
	return { week: JSON.stringify(week), special: JSON.stringify(special) };
}

export const LIVE_SCRIPT =
	"(function(){var D=['sun','mon','tue','wed','thu','fri','sat'];" +
	"function now(z){var p={},f;try{f=new Intl.DateTimeFormat('en-CA',{timeZone:z,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})}catch(x){return null}" +
	"var a=f.formatToParts(new Date()),i;for(i=0;i<a.length;i++)p[a[i].type]=a[i].value;return{d:p.year+'-'+p.month+'-'+p.day,t:p.hour+':'+p.minute}}" +
	"function add(d,n){var x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}" +
	"function day(w,s,d){for(var i=0;i<s.length;i++)if(s[i][0]===d)return{l:s[i][1]&&s[i][2]?[[s[i][1],s[i][2]]]:[],n:s[i][3]||'',s:1};" +
	"return{l:w[D[new Date(d+'T12:00:00Z').getUTCDay()]]||[],n:'',s:0}}" +
	"function open(w,s,d,t){var a=day(w,s,add(d,-1)).l,b=day(w,s,d).l,i,x;" +
	"for(i=0;i<a.length;i++){x=a[i];if(x[1]<x[0]&&t<x[1])return true}" +
	"for(i=0;i<b.length;i++){x=b[i];if(x[1]<x[0]){if(t>=x[0])return true;continue}if(t>=x[0]&&(t<x[1]||x[1]==='23:59'))return true}return false}" +
	"var L=document.querySelectorAll('[data-undt-live]'),i;for(i=0;i<L.length;i++)(function(e){" +
	"var g=function(k){return e.getAttribute('data-'+k)||''},w,s,n,r,u,p,m,t;" +
	"try{w=JSON.parse(g('week')||'{}');s=JSON.parse(g('special')||'[]')}catch(x){return}" +
	"n=now(g('tz')||'Europe/Berlin');if(!n)return;" +
	"if(g('undt-live')==='open'){r=open(w,s,n.d,n.t);e.textContent=r?g('open-text'):g('closed-text');" +
	"e.className='undt-open undt-open--'+(r?'yes':'no');return}" +
	"r=day(w,s,n.d);u=g('suffix');p=g('prefix');t=[];for(m=0;m<r.l.length;m++)t.push(r.l[m][0]+' \\u2013 '+r.l[m][1]+(u?' '+u:''));" +
	"e.textContent=(p?p+' ':'')+(t.length?t.join(', '):g('closed-text'));" +
	"e.className='undt-hours-today'+(t.length?'':' undt-hours-today--closed');" +
	"if(r.s&&r.n){m=document.createElement('span');m.className='undt-hours-today__note';m.textContent='('+r.n+')';" +
	"e.appendChild(document.createTextNode(' '));e.appendChild(m)}" +
	"})(L[i]);})();";
