const first = document.querySelector('#first-type');
const second = document.querySelector('#second-type');
const summary = document.querySelector('#comparison');
const share = document.querySelector('#share-types');

async function start() {
  const response = await fetch(new URL('./airliners.json', import.meta.url));
  if (!response.ok) return;
  const { types } = await response.json();
  const params = new URLSearchParams(location.search);
  const input = document.querySelector('#type-query');
  const rows = [...document.querySelectorAll('#lookup-types tbody tr')];
  function search() {
    const words = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let count = 0;
    for (const row of rows) {
      const value = (row.cells[0].textContent + ' ' + row.cells[1].textContent).toLowerCase();
      row.hidden = !words.every(word => value.includes(word));
      if (!row.hidden) count++;
    }
    document.querySelector('#type-count').textContent = `${count} matching ${count === 1 ? 'type' : 'types'}`;
  }
  input.addEventListener('input', search);
  document.querySelector('#search-types').hidden = false;
  search();
  for (const select of [first, second]) {
    for (const [code, model] of Object.entries(types)) select.add(new Option(`${code} · ${model.name}`, code));
  }
  first.value = Object.hasOwn(types, params.get('a')) ? params.get('a') : 'DH8D';
  second.value = Object.hasOwn(types, params.get('b')) ? params.get('b') : 'E295';
  const metres = feet => (feet * 0.3048).toFixed(1);
  function render() {
    const a = types[first.value], b = types[second.value];
    const paragraph = document.createElement('p');
    const gap = Math.abs(a.lengthFt - b.lengthFt);
    paragraph.textContent = gap ? `${a.lengthFt > b.lengthFt ? a.name : b.name} is ${metres(gap)} m longer in the FAA reference data.` : 'Both selections have the same published length.';
    summary.replaceChildren(paragraph);
    for (const item of [a, b]) {
      const line = document.createElement('p');
      line.textContent = `${item.name} · ${metres(item.lengthFt)} m long · ${item.spanFt.map(metres).join('–')} m wingspan · ${item.engines} ${item.engine.toLowerCase()} engines`;
      summary.append(line);
    }
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set('a', first.value);
    url.searchParams.set('b', second.value);
    url.hash = 'compare';
    share.href = url;
  }
  first.addEventListener('change', render);
  second.addEventListener('change', render);
  render();
  document.querySelector('#compare').hidden = false;
}
start().catch(() => { /* The complete static comparison table remains available. */ });
