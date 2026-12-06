// Reviewed civil designators from FAA Order JO 7360.1K. A model family
// alone cannot establish an operator, payload or reason for a flight.
const families=new Map();
for(const [name,codes] of [
 ['Light piston aircraft','C150 C152 C172 C177 C180 C182 C185 C206 C210 DHC2 DHC3 P28A P28R PA34 DA40 DA42 SR20 SR22 RV10'],
 ['Light turboprops','C208 DH2T DH3T DHC6 PC12'],
 ['Business jet models','C25A C25B C525 C56X CL35 GLF4 GLF5 GLF6 E50P LJ45'],
 ['Helicopters','AS50 B06 B407 EC35 EC45 R22 R44 R66'],
])for(const code of codes.split(' '))families.set(code,name);

export function classify(code,directory={}){
 const key=String(code??'').trim().toUpperCase();
 if(!key||['UNKNOWN','UNKN','ZZZZ','N/A'].includes(key))return 'Unknown type';
 if(Object.hasOwn(directory,key))return 'Airliner models in the guide';
 return families.get(key)||'Other reported codes';
}

export function breakdown(counts,directory){
 const groups=new Map();
 let total=0;
 for(const [code,n] of counts){
  const name=classify(code,directory);
  if(!groups.has(name))groups.set(name,{name,n:0,codes:[]});
  const group=groups.get(name);group.n+=n;total+=n;
  group.codes.push((code||'unspecified')+' × '+n);
 }
 const rows=[...groups.values()].sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name));
 return {total,rows};
}

const el=(tag,value)=>Object.assign(document.createElement(tag),{textContent:value});
const get=id=>document.getElementById(id);
const number=new Intl.NumberFormat('en-CA',{maximumFractionDigits:1});
function draw(box,counts,directory){
 const {total,rows}=breakdown(counts,directory);
 box.replaceChildren();
 if(!total){box.append(el('p','No matching observations to count.'));return}
 const top=rows[0],ties=rows.filter(r=>r.n===top.n);
 const lead=ties.length>1?ties.length+' categories tie at '+top.n+' each among '+total+' shown.':
  top.name+' · '+top.n+' of '+total+' shown'+(total===1?'.':top.n>total/2?' (more than half).':' (largest group, '+(2*top.n===total?'exactly':'under')+' half).');
 box.append(el('strong',lead));
 const target=rows.find(r=>r.name==='Airliner models in the guide')?.n||0;
 box.append(el('p',Object.keys(directory||{}).length?
  'Airliner guide matches · '+target+' of '+total+'. Other models can also fly commercially.':
  'The airliner guide is unavailable. Its codes may appear under other reported codes.'));
 const bars=el('ul','');bars.className='mix-bars';
 for(const row of rows){
  const li=el('li',''),share=row.n/total*100;
  li.append(el('span',row.name),el('b',row.n+' · '+number.format(share)+'%'),el('small',row.codes.sort().join(', ')));
  li.style.setProperty('--share',share+'%');bars.append(li);
 }
 if(rows.length>4){
  const details=el('details','');details.open=box.dataset.expanded==='yes';
  details.append(el('summary','See all '+rows.length+' categories, counts and codes'),bars);
  details.ontoggle=()=>{box.dataset.expanded=details.open?'yes':'no'};
  box.append(details);
 }else box.append(bars);
}
export function showMix(codes,directory,caption){
 const counts=new Map();
 for(const value of codes){
  const code=String(value??'').trim().toUpperCase();
  counts.set(code,(counts.get(code)||0)+1);
 }
 get('mix-caption').textContent=caption;
 draw(get('mix-live'),counts,directory);
}

export function examples(directory){
 const panel=get('mix-example');
 async function read(){
  if(!panel.open||panel.dataset.loaded)return;
  panel.dataset.loaded='yes';
  const box=get('mix-saved');
  try{
   const response=await fetch('./type-example.json');
   if(!response.ok)throw Error();
   const data=await response.json();
   box.replaceChildren(el('p',data.method));
   for(const sample of data.samples){
    const group=el('div','');
    const stamp=(sample.observed||sample.generated).slice(0,19).replace('T',' ');
    box.append(el('h4',sample.place+' · '+stamp+' UTC'),group);
    draw(group,Object.entries(sample.counts),directory());
   }
   box.append(el('p',data.credit));
  }catch{delete panel.dataset.loaded;box.textContent='Could not load the saved counts. Reopen to retry.'}
 }
 panel.addEventListener('toggle',read);
 function openExample(){if(location.hash==='#type-mix')panel.open=true}
 window.addEventListener('hashchange',openExample);openExample();
 read();
}
