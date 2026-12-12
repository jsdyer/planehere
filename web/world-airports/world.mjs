import {directory, matches, arc, project, distance, nearest, strips} from './model.mjs';
const $=id=>document.getElementById(id);
const format=x=>Math.round(x).toLocaleString('en-CA');
const length=m=>$('imperial').checked?format(m/.3048)+' ft':format(m)+' m';
const span=km=>$('imperial').checked?format(km/1.609344)+' mi':format(km)+' km';
const node=(tag,text)=>{
  const item=document.createElement(tag);
  if(text!=null)item.textContent=text;
  return item;
};
function button(text,doIt){
  const item=node('button',text);
  item.type='button';item.onclick=doIt;
  return item;
}
async function json(url){
  const response=await fetch(url,{signal:AbortSignal.timeout(15000),credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('Unavailable');
  return response.json();
}
function map(pair){
  const svg=$('globe');
  svg.replaceChildren();
  svg.setAttribute('aria-label','Great circle between '+pair.map(x=>x.name).join(' and '));
  function add(tag,attrs,text){
    const child=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))child.setAttribute(k,v);
    if(text)child.textContent=text;
    svg.append(child);
  }
  for(let x=60;x<720;x+=60)add('path',{d:'M'+x+',0v360',stroke:'#8db1c2',opacity:.3});
  for(let y=60;y<360;y+=60)add('path',{d:'M0,'+y+'h720',stroke:'#8db1c2',opacity:y===180?.8:.3});
  const d=arc(...pair);
  add('path',{d,fill:'none',stroke:'#fff','stroke-width':7});
  add('path',{d,fill:'none',stroke:'#113851','stroke-width':3});
  const coords=pair.map(project);
  const cramped=Math.abs(coords[0][0]-coords[1][0])<100&&Math.abs(coords[0][1]-coords[1][1])<64;
  pair.forEach((airport,i)=>{
    const [x,y]=coords[i], ink=i?'#9d3e0b':'#065489';
    const tx=Math.max(35,Math.min(685,x));
    const ty=cramped?Math.max(18,Math.min(342,coords[i][1]+(i?30:-30))):y<44?y+30:y-30;
    add('circle',{cx:x,cy:y,r:6,fill:ink,stroke:'white','stroke-width':2});
    add('rect',{x:tx-31,y:ty-14,width:62,height:28,rx:6,fill:ink});
    add('text',{x:tx,y:ty+7,'text-anchor':'middle',fill:'white','font-weight':750,'font-size':20},airport.iata);
  });
}
function init(data,config){
  const rows=directory(data), byCode=new Map(rows.map(a=>[a.iata,a]));
  const params=new URLSearchParams(location.search);
  const example=config.worldExamples[0];
  const pair=['a','b'].map((id,i)=>byCode.get(params.get(id)?.toUpperCase())||byCode.get(example[i]));
  if(pair[0]===pair[1])pair[1]=byCode.get(example.find(c=>c!==pair[0].iata));
  $('imperial').checked=params.get('units')==='mi';
  const runways=new Map();
  let request=0;
  function showRunways(){
    const items=pair.map(a=>runways.get(a.iata));
    const max=Math.max(1,...items.flatMap(records=>(records||[]).map(r=>r.lengthM)));
    const result=$('result');
    result.replaceChildren();
    pair.forEach((airport,i)=>{
      const records=items[i],list=node('ul'),section=node('section');
      section.append(node('h3',airport.iata+' · '+(!records?'Could not load runway data':records.length?'Runways by length':'No runway lengths listed')));
      for(const r of records||[]){
        const li=node('li',[r.ids,length(r.lengthM),r.surface].filter(Boolean).join(' · '));
        const bar=node('span');
        bar.className='bar';bar.style.width=(100*r.lengthM/max)+'%';
        li.append(bar);list.append(li);
      }
      section.append(list);result.append(section);
    });
    if(items.every(r=>r?.length)){
      const gap=items[0][0].lengthM-items[1][0].lengthM;
      result.prepend(node('p',gap?pair[gap>0?0:1].iata+' has the longest runway by '+length(Math.abs(gap))+'.':'Both longest runways measure the same length.'));
    }
  }
  $('runways').onclick=async()=>{
    const serial=++request;
    $('result').textContent='Loading runway lengths…';
    $('runways').disabled=true;
    await Promise.all(pair.map(async({iata})=>{
      if(runways.has(iata))return;
      try{
        const data=await json('https://airportmiles.com/api/v1/airports/'+iata.toLowerCase()+'.json');
        runways.set(iata,strips(data,iata));
      }catch{/* A failure on either side leaves the other side usable. */}
    }));
    if(serial!==request)return;
    $('runways').disabled=false;
    showRunways();
  };
  function choose(i,entry){
    if(pair[1-i]===entry)pair[1-i]=pair[i];
    pair[i]=entry;render();
  }
  function render(){
    request++;
    $('runways').disabled=false;
    $('result').replaceChildren();
    $('profiles').replaceChildren();
    const [a,b]=pair;
    const q=new URLSearchParams({a:a.iata,b:b.iata});
    if($('imperial').checked)q.set('units','mi');
    $('share').href='?'+q;history.replaceState(null,'',$('share').href);
    $('distance').textContent=a.iata+' ↔ '+b.iata+' · '+span(distance(a,b));
    map(pair);
    pair.forEach((item,i)=>{
      const side=i?'b':'a';
      $('options-'+side).replaceChildren();
      $(side).value=item.iata+' · '+item.city;
      const profile=node('article'),link=node('a',item.iata+' · '+item.name);
      link.href='https://airportmiles.com/airport/'+item.iata.toLowerCase();
      profile.append(node('h3'));profile.firstChild.append(link);
      const place=[...new Set([item.city,item.region,item.nation].filter(Boolean))].join(', ');
      profile.append(node('p',place),node('p',item.elevation_m==null?'Elevation unknown':'Elevation '+length(item.elevation_m)));
      const {best,km}=nearest(item,rows,pair[1-i]);
      if(best)profile.append(button('Try nearby '+best.iata+' · '+best.city+' ('+span(km)+')',()=>choose(i,best)));
      if(config.iata[item.iata]){
        const traffic=node('a','View monthly aircraft movements');
        const codes=[config.iata[item.iata],config.iata[pair[1-i].iata]];
        traffic.href='../airport-traffic/?a='+codes[0]+(codes[1]?'&b='+codes[1]:'');
        profile.append(node('p'));profile.lastChild.append(traffic);
      }
      $('profiles').append(profile);
    });
    const diff=a.elevation_m-b.elevation_m;
    $('gap').textContent=pair.some(r=>r.elevation_m==null)?'Both elevations are needed for a comparison.':
      diff?(diff>0?a:b).iata+' is '+length(Math.abs(diff))+' higher.':'The reported elevations match.';
    if(pair.every(p=>runways.has(p.iata)))showRunways();
  }
  for(const [i,side] of ['a','b'].entries()){
    const input=$(side),list=$('options-'+side);
    input.onfocus=()=>input.select();
    input.oninput=()=>{
      const found=matches(rows,input.value,pair[1-i].iata);
      list.replaceChildren(node('p',found.length?format(found.length)+' matches':'No matches. Try a city or code.'));
      let start=0;
      function more(){
        const page=found.slice(start,start+20);
        start+=page.length;
        for(const option of page)list.append(button(option.iata+' · '+option.name+' · '+option.nation,()=>{
          choose(i,option);input.focus();
        }));
        if(start<found.length)list.append(button('Show more',event=>{event.currentTarget.remove();more();}));
      }
      more();
    };
    input.onkeydown=e=>{
      if(e.key==='Enter'||e.key==='ArrowDown'){
        const first=list.querySelector('button');
        if(first){e.preventDefault();if(e.key==='Enter')first.click();else first.focus();}
      }
      if(e.key==='Escape'){list.replaceChildren();input.value=pair[i].iata+' · '+pair[i].city;}
    };
  }
  for(const codes of config.worldExamples){
    if(!codes.every(c=>byCode.has(c)))continue;
    $('suggestions').append(button(codes.map(code=>byCode.get(code).city).join(' ↔ '),()=>{
      [pair[0],pair[1]]=codes.map(c=>byCode.get(c));render();
    }));
  }
  $('random').onclick=()=>choose(1,rows[Math.floor(Math.random()*rows.length)]);
  $('swap').onclick=()=>{pair.reverse();render();};
  $('imperial').onchange=render;
  $('status').textContent=format(rows.length)+' airports · '+data.generated+' directory · Search by city, airport code, region or country.';
  $('activity').hidden=false;
  render();
}
Promise.all([json('./directory.json'),json('../airport-traffic/config.json')]).then(args=>init(...args)).catch(()=>{
  $('status').textContent='The saved airport directory could not load. Reload this page to try again.';
});
