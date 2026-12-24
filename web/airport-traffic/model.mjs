export const metrics = {
  total: ['All movements', 'Counts initial takeoffs, final landings and local activity such as touch-and-go training. A single flight can count more than once.'],
  itinerant: ['Itinerant', 'Initial takeoffs and final landings. Use this to compare airport activity without counting practice approaches.'],
  local: ['Local', 'Includes touch-and-go training and missed approaches. A local movement alone cannot tell us why an aircraft flew.'],
  share: ['Local share', 'The percentage of all movements that were local. A small airport may have a high local share even if it handles fewer movements.']
};
const columns = ['total', 'itinerant', 'local'];
export const shortName = a => a.name.slice(0, a.name.lastIndexOf(',') === -1 ? a.name.length : a.name.lastIndexOf(','));
export function value(airport, i, metric) {
  const entry = airport.values[i];
  if (!entry) return null;
  if (metric === 'share') return entry[0] > 0 && entry[2] != null ? 100 * entry[2] / entry[0] : null;
  return entry[columns.indexOf(metric)] ?? null;
}
export function format(n, metric) {
  if (n == null) return '—';
  return metric === 'share' ? n.toFixed(1) + '%' : n.toLocaleString('en-CA');
}
export function monthLabel(month, long=false) {
  return new Date(month+'-01T00:00:00Z').toLocaleDateString('en-CA',
      {month:long ? 'long':'short', year:'numeric',timeZone:'UTC'});
}
export function change(n, baseline, metric) {
  if (baseline == null || n == null) return null;
  const diff = n - baseline;
  if (diff === 0) return 'No change';
  if (metric === 'share' && Math.abs(diff) < .05) return 'Less than 0.1 point apart';
  const amount = metric === 'share' ? Math.abs(diff).toFixed(1) + ' percentage points' : format(Math.abs(diff), metric);
  return (diff > 0 ? '+' : '−') + amount;
}
export function rank(airports, i, metric) {
  const sorted = airports.map(airport => ({airport, n:value(airport,i,metric)}))
    .filter(r => r.n != null).sort((a,b) => b.n - a.n || a.airport.name.localeCompare(b.airport.name, 'en-CA'));
  let position = 0;
  return sorted.map(({airport, n}, index) => {
    if (index === 0 || sorted[index-1].n !== n) position = index + 1;
    return {airport,n,position};
  });
}
export function filterRows(rows, text) {
  const fold = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const words = fold(text).trim().split(/\s+/);
  return rows.filter(r => words.every(w => fold(r.airport.name).includes(w)));
}
export function state(data, params, initial) {
  const valid = id => data.airports.some(a => a.id === id);
  let a = [params.get('a'),initial.a,data.airports[0].id].find(valid);
  let b = [params.get('b'),initial.b].find(id => valid(id) && id !== a);
  b ??= data.airports.find(x => x.id !== a).id;
  const metric = [params.get('metric'),initial.metric, 'total'].find(x => Object.hasOwn(metrics,x));
  const selected = data.months.indexOf(params.get('month'));
  return {a,b,metric,i:selected >= 0 ? selected : data.months.length-1};
}
export function move(pair, letter, id) {
  const other = letter === 'a' ? 'b' : 'a';
  if (pair[other] === id) pair[other] = pair[letter];
  pair[letter] = id;
}
export function round(rows, random=Math.random) {
  const available = rows.filter(r => r.n != null);
  if (!available.length) return [];
  const left = available[Math.floor(random()*available.length)];
  const others = available.filter(row => row.n !== left.n);
  return others.length ? [left,others[Math.floor(random()*others.length)]] : [];
}
export function pairCsv(data,a,b,cutoffIndex=null) {
  const quote = cell => '"' + String(cell??'').replaceAll('"','""') + '"';
  const periods=cutoffIndex==null?null:yearWindows(data.months,[a,b],cutoffIndex);
  const rows = [['Airport',...(periods?['First month','Through month']:['Month']),
    'All movements','Itinerant','Local','Local share (%)',
    'Total vector','Itinerant vector','Local vector','Source','Table URL','Checked UTC']];
  [a,b].forEach((airport,k)=>{
    function add(months,counts,share){
      rows.push([airport.name,...months,...counts,share == null ? null : share.toFixed(1),...airport.vectors,
        'Adapted from Statistics Canada, Table 23-10-0296-01. This does not constitute an endorsement by Statistics Canada of this product.',
        data.source,data.checked_at]);
    }
    if(periods){
      for(const {year,values,end} of periods){
        if(end==null)continue;
        const {total,itinerant,local,share}=values[k];
        add([year+'-01',data.months[end]],[total,itinerant,local],share);
      }
    } else {
      data.months.forEach((month,i)=>add([month],airport.values[i],value(airport,i,'share')));
    }
  });
  return rows.map(row=> row.map(quote).join(',')).join('\r\n')+'\r\n';
}

// Hold the end month fixed. A missing or unreported observation invalidates
// that measure for the airport, never the other airport or an unrelated series.
export function yearWindows(months, pair, i) {
  const count = Number(months[i].slice(-2));
  const byMonth = new Map(months.map((month,j)=>[month,j]));
  const years = [...new Set(months.map(month=>month.slice(0,4)))].sort();
  return years.map(year=>{
    const ids = Array.from({length:count},(_,j)=>byMonth.get(year+'-'+String(j+1).padStart(2,'0')));
    const values = pair.map(airport=>{
      const sums = columns.map(metric=>{
        const ns = ids.map(index=>value(airport,index,metric));
        return ns.includes(null) ? null : ns.reduce((sum,n)=>sum+n,0);
      });
      const [total,itinerant,local] = sums;
      return {total,itinerant,local,share:total>0 && local!=null ? 100*local/total : null};
    });
    return {year, end:ids.at(-1), values};
  });
}
