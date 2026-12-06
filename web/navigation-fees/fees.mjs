import {quote} from './model.mjs';
const el = id => document.getElementById(id);
const rates = JSON.parse(el('rates').textContent);
const route = el('route'), weight = el('weight'), direction = el('direction');
const money = cents => '$' + (cents / 100).toLocaleString('en-CA', {minimumFractionDigits:2, maximumFractionDigits:2});
for (const r of rates.routes) route.add(new Option(`${r.from} – ${r.to} · ${r.model}`));

function line(parent, tag, text, cls) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  parent.append(node);
  return node;
}

function render() {
  const r = rates.routes[route.selectedIndex];
  el('legs').replaceChildren();
  el('distance').textContent = el('total').textContent = '';
  if (!weight.validity.valid) {
    el('trip').textContent = 'Enter 7.6 to 650 tonnes with at most one decimal place.';
    return;
  }
  const result = quote(rates,r,weight.valueAsNumber,direction.value);
  el('trip').textContent = `${result.legs.length === 2 ? 'Round trip' : 'One way'} · ${weight.valueAsNumber} t · CAD before tax`;
  el('total').textContent = money(result.total);
  const largest = Math.max(...result.legs.map(l => l.terminal + l.enroute));
  for (const leg of result.legs) {
    const card = line(el('legs'),'div','','leg');
    line(card,'strong',`${leg.from} → ${leg.to} · ${money(leg.terminal + leg.enroute)}`);
    const bar = line(card,'div','','bar');
    bar.setAttribute('aria-hidden','true');
    for (const key of ['terminal','enroute']) {
      line(bar,'span','',key).style.width = (100 * leg[key] / largest) + '%';
    }
    line(card,'div',leg.terminal ? 'Departure navigation ' + money(leg.terminal) : 'No Canadian departure charge','key terminal');
    line(card,'div','Enroute ' + money(leg.enroute),'key enroute');
  }
  el('distance').textContent = `${r.end ? 'Airport distance' : 'Canadian-controlled portion'} per leg · ${r.km} − ${r.start} − ${r.end} = ${result.km} billable km`;
}

function reset() {
  const r = rates.routes[route.selectedIndex];
  weight.value = r.weight;
  direction.options[1].text = r.from + ' → ' + r.to;
  direction.options[2].text = r.to + ' → ' + r.from;
  render();
}
route.onchange = el('reset').onclick = reset;
direction.onchange = weight.oninput = render;
reset();
el('calculator').hidden = false;
