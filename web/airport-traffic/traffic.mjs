import {metrics, state, move, shortName, value, format, change, monthLabel, rank, filterRows, round, pairCsv, yearWindows} from './model.mjs';
import {chart} from './chart.mjs';
const $ = id => document.getElementById(id);
function el(tag,text) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  return node;
}
function button(text, action) {
  const node=el('button',text);
  node.type='button';
  node.addEventListener('click',action);
  return node;
}
function link(text,href) {
  const node=el('a',text);
  node.href=href;
  return node;
}
async function load(url) {
  const response=await fetch(url);
  if (!response.ok) throw Error('Unavailable');
  return response.json();
}
function init(data,config) {
  const {months,airports}=data;
  const byId=new Map(airports.map(a=>[a.id,a]));
  const selected=state(data,new URLSearchParams(location.search),config.examples[0]);
  const pair=()=>[byId.get(selected.a),byId.get(selected.b)];
  let target='a', ranked=[], timer=0, wins=0, attempts=0;
  function url(a,b,metric,i) {
    return './?'+new URLSearchParams({a,b,metric,month:months[i]});
  }
  const last=months.length-1;
  for(const key of ['a','b']){
    for(const airport of airports) $(key).add(new Option(airport.name,airport.id));
    $(key).onchange=()=>{stop();move(selected,key,$(key).value);render();};
    $('into-'+key).onclick=()=>selectTarget(key);
  }
  function selectTarget(key) {
    target=key;
    for(const id of ['a','b']) $('into-'+id).setAttribute('aria-pressed',String(id===key));
  }
  $('examples-small').onchange=()=>{
    const n=$('examples-small').value;
    if(n) $('examples').children[Number(n)]?.click();
    $('examples-small').value='';
  };
  for (const example of config.examples) {
    if (!byId.has(example.a)||!byId.has(example.b)) continue;
    $('examples-small').add(new Option(example.label,String($('examples').children.length)));
    $('examples').append(button(example.label,()=>{
      stop();
      Object.assign(selected,state(data,new URLSearchParams(),example),{i:selected.i});
      render();
    }));
  }
  for(const [key,[label]] of Object.entries(metrics)) $('metric').add(new Option(label,key));
  for(let i=last;i>=0;i--) $('month').add(new Option(monthLabel(months[i],true),String(i)));
  $('cursor').max=last;
  $('metric').onchange=()=>{stop();selected.metric=$('metric').value;render();};
  $('month').onchange=()=>go(Number($('month').value));
  $('older').onclick=()=>go(selected.i-1);
  $('newer').onclick=()=>go(selected.i+1);
  $('cursor').oninput=()=>go(Number($('cursor').value));
  $('filter').oninput=()=>{stop();$('ranking').scrollTop=0;board();};
  function go(i) {
    stop();
    if(selected.i===i)return;
    selected.i=Math.min(last,Math.max(0,i));
    render();
  }
  function stop() {clearInterval(timer);timer=0;$('play').textContent='Play history';}
  $('play').onclick=()=>{
    if(timer) return stop();
    if(selected.i===last){selected.i=0;render();}
    $('play').textContent='Pause';
    timer=setInterval(()=>{
      selected.i++;render();
      if(selected.i>=last)stop();
    },800);
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  window.addEventListener('pagehide',stop);
  function download(periods){
    const blob=new Blob([pairCsv(data,...pair(),periods?selected.i:null)],{type:'text/csv;charset=utf-8'});
    const a=link('Download',URL.createObjectURL(blob));
    a.download=(periods?'airport-through-'+months[selected.i].slice(-2)+'-':'airport-traffic-')+selected.a+'-'+selected.b+'.csv';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  }
  $('download').onclick=()=>download(false);
  // The history and monthly chart always use the same pair, measure and cutoff.
  const names = Array.from({length:12}, (_,j)=>new Date(Date.UTC(2000,j,1)).toLocaleDateString('en-CA',{month:'long',timeZone:'UTC'}));
  names.forEach((label,j)=>$('cutoff').add(new Option(label,String(j+1))));
  for(const [key,[label]] of Object.entries(metrics)) $('year-metric').add(new Option(label,key));
  $('cutoff').onchange=()=>{
    const suffix='-'+$('cutoff').value.padStart(2,'0');
    const index=months.indexOf(months[selected.i].slice(0,4)+suffix);
    go(index<0 ? months.findLastIndex(month=>month.endsWith(suffix)) : index);
  };
  $('year-metric').onchange=()=>{stop();selected.metric=$('year-metric').value;render();};
  $('year-download').onclick=()=>download(true);
  document.querySelector('a[href="#years"]').addEventListener('click',stop);
  const example=config.historyExample;
  if(example && byId.has(example.a) && byId.has(example.b) && months.includes(example.month)){
    const index=months.indexOf(example.month);
    const row=yearWindows(months,[byId.get(example.a),byId.get(example.b)],index).find(r=>r.end===index);
    const [a,b]=row.values;
    if(a.total!=null && b.total!=null){
      const gap=format(Math.abs(a.total-b.total),'total');
      const period=names[Number(example.month.slice(-2))-1]+' '+row.year;
      $('year-example').replaceChildren(link('Try '+example.label,url(example.a,example.b,'total',index)+'#years'),
        '. From January through '+period+', their totals were '+gap+' movements apart. Switch to local share to see how the mix differed.');
      $('year-example').hidden=false;
    }
  }
  function years(){
    const {i,a,b,metric}=selected;
    const [first,second]=pair();
    const cutoff=Number(months[i].slice(-2));
    const period=cutoff===1 ? 'January' : 'January through '+names[cutoff-1];
    $('cutoff').value=cutoff;
    $('year-metric').value=metric;
    $('name-a').textContent='A · '+shortName(first).replaceAll('/', '/ ');
    $('name-b').textContent='B · '+shortName(second).replaceAll('/', '/ ');
    $('year-link').href=url(a,b,metric,i)+'#years';
    $('year-caption').textContent=metrics[metric][0]+' · '+period+' each year · Data through '+monthLabel(months[last])+' · Checked '+data.checked_at.slice(0,10)+' UTC';
    const windows=yearWindows(months,pair(),i);
    const max=metric==='share'?100:Math.max(1,...windows.flatMap(row=>row.values.map(item=>item[metric]??0)));
    const rows=windows.map(({year,end,values})=>{
      const tr=el('tr'), head=el('th');
      head.scope='row';
      if(end===i){
        tr.className='selected';
        head.setAttribute('aria-current','true');
      }
      head.append(end==null?year:link(year,url(a,b,metric,end)+'#choices'));
      tr.append(head);
      values.forEach((item,j)=>{
        const n=item[metric];
        const cell=el('td'), group=el('span');
        cell.className=j?'tag-b':'tag-a';
        group.append(el('b',format(n,metric)));
        if(n!=null){
          const bar=el('i');
          bar.style.setProperty('--length',n/max*100+'%');
          bar.setAttribute('aria-hidden','true');
          group.append(bar);
        }
        cell.append(group);
        tr.append(cell);
      });
      return tr;
    });
    $('year-rows').replaceChildren(...rows);
    const current=windows.find(row=>row.end===i);
    const [x,y]=current.values.map(v=>v[metric]);
    let result='A figure is unavailable for at least one airport.';
    if(x!=null && y!=null){
      const diff=Math.abs(x-y);
      const gap=metric==='share'?(diff<.05?'less than 0.1':diff.toFixed(1))+' percentage points':
        format(diff,metric)+' more '+(metric==='total'?'':metric+' ')+'movement'+(diff===1?'':'s');
      result=x===y?'Both airports recorded the same value.':
        (metric==='share'?'Local share was '+gap+' higher at '+shortName(x>y?first:second):
          shortName(x>y?first:second)+' recorded '+gap+' than '+shortName(x>y?second:first))+'.';
    }
    $('year-finding').textContent=period+' '+current.year+' · '+result;
  }
  function board() {
    const rows=filterRows(ranked,$('filter').value);
    const max=ranked[0]?.n||1;
    $('result').textContent=rows.length===0?'No matching reports. Try another airport, measure or month.':
      rows.length+' of '+ranked.length+' airports with a reported value';
    $('ranking').replaceChildren(...rows.map(({airport,position,n})=>{
      const row=button(null,()=>{
        stop();
        const picked=target;
        move(selected,picked,airport.id);
        selectTarget(picked==='a'?'b':'a');
        render();
        if(matchMedia('(max-width:58rem)').matches) $('choices').scrollIntoView({block:'start'});
        else $('ranking').querySelector('[data-selected="'+picked+'"]')?.focus({preventScroll:true});
      });
      row.className='rank-row';
      const tag=airport.id===selected.a?'a':airport.id===selected.b?'b':'';
      row.dataset.selected=tag;
      row.style.setProperty('--size',n/max);
      row.append(el('span',position),el('span',(tag?tag.toUpperCase()+' · ':'')+airport.name),el('b',format(n,selected.metric)),el('i'));
      return row;
    }));
  }
  function redraw() {
    chart($('chart'),months,pair(),selected.metric,selected.i);
  }
  function render() {
    const {i,a,b,metric}=selected, [first,second]=pair();
    const when=monthLabel(months[i],true), label=metrics[metric][0];
    $('a').value=a;$('b').value=b;$('metric').value=metric;
    $('month').value=i;$('current').textContent=monthLabel(months[i]);
    $('older').disabled=i===0;$('newer').disabled=i===last;
    $('cursor').value=i;
    $('cursor').setAttribute('aria-valuetext',when);
    $('definition').textContent=metrics[metric][1];
    ranked=rank(airports,i,metric);
    const evidence=[];
    for (const [key,airport] of [['a',first],['b',second]]) {
      const n=value(airport,i,metric);
      const diff=change(n,value(airport,i-12,metric),metric);
      const series=key==='a'?'solid':'dashed';
      const subtitle=diff ? diff+' vs '+monthLabel(months[i-12]) : (n==null?'No report for this month':'No year-earlier comparison');
      $('summary-'+key).replaceChildren(el('span',key.toUpperCase()+' · '+shortName(airport)+' ('+series+')'),
        el('strong',format(n,metric)),el('small',subtitle));
      const row=el('tr'), head=el('th',airport.name);
      head.scope='row';row.append(head);
      for(const m of Object.keys(metrics)){
        const cell=el('td');
        cell.append(link(format(value(airport,i,m),m),url(a,b,m,i)));
        row.append(cell);
      }
      evidence.push(row);
    }
    const v1=value(first,i,metric), v2=value(second,i,metric);
    let note;
    if(v1==null || v2==null) note='This month is missing a figure. Select a different month or measure.';
    else if(v1===v2) note='The airports had the same reported value.';
    else {
      const higher=shortName(v1>v2?first:second);
      const delta=Math.abs(v1-v2);
      if(metric==='share') note='Local share was '+(delta<.05?'less than 0.1':delta.toFixed(1))+' percentage points higher at '+higher+'.';
      else note=higher+' recorded '+format(delta,metric)+' more '+({total:'',local:'local ',itinerant:'itinerant '})[metric]+'movement'+(delta===1?'':'s')+'.';
    }
    $('difference').textContent=when+' · '+note;
    const matched=pair().filter(item=>config.terminalPulse?.[item.id]);
    const passenger=new URLSearchParams({group:'Annual passenger movements'});
    matched.forEach((item,j)=>passenger.set(j?'against':'airport','annual-'+config.terminalPulse[item.id]));
    const title=matched.length?' at '+matched.map(shortName).join(' and '):' in Canada';
    $('passenger-link').replaceChildren(link('See annual passenger counts'+title+' in Terminal Pulse',
      'https://coolcode.ca/terminalpulse/?'+passenger+'#traffic'),'. It counts people boarding and leaving aircraft.');
    $('rank-caption').textContent=label+' · '+when;
    board();redraw();years();
    $('edition').textContent=when+' · Select a figure to chart that measure.';
    $('evidence-rows').replaceChildren(...evidence);
    $('references').textContent='Find the month in the source CSV using these series IDs in table order. '+
      pair().map((airport,k)=>(k?'B':'A')+' · '+airport.vectors.join(', ')).join('. ')+'.';
    $('share').href=url(a,b,metric,i);
    history.replaceState(null,'',$('share').getAttribute('href')+location.hash);
  }
  function ask() {
    const i=selected.i;
    const options=round(rank(airports,i,'total'));
    $('question').dataset.month=months[i];
    $('question').textContent='Which airport recorded more movements in '+monthLabel(months[i],true)+'?';
    $('outcome').textContent='';
    $('inspect').hidden=true;
    $('score').textContent=attempts?wins+' of '+attempts+' correct':'';
    if (!options.length) {
      $('question').textContent='Choose a different month for this game.';
      $('answers').replaceChildren();
      return;
    }
    $('answers').replaceChildren(...options.map(({airport,n},idx)=>button(airport.name,()=>{
      stop();
      const correct=n>options[1-idx].n;
      if(correct)wins++;
      attempts++;
      $('score').textContent=wins+' of '+attempts+' correct';
      const winner=options[0].n>options[1].n?0:1;
      Array.from($('answers').children).forEach((b,j)=>{
        b.disabled=true;b.dataset.winner=String(j===winner);
      });
      $('outcome').textContent=(correct?'Correct. ':'It was '+shortName(options[winner].airport)+'. ')+
        options.map(o=>shortName(o.airport)+' recorded '+format(o.n,'total')+' movements').join(' and ')+'.';
      $('inspect').href=url(options[0].airport.id,options[1].airport.id,'total',i);
      $('inspect').hidden=false;
    })));
  }
  $('another').onclick=()=>{stop();ask();};
  document.querySelector('a[href="#quiz"]').onclick=()=>{
    stop();
    if($('question').dataset.month!==months[selected.i])ask();
  };
  $('coverage').textContent=airports.length+' airports in the complete series, '+monthLabel(months[0])+' to '+monthLabel(months[last])+
    '. Statistics Canada publishes monthly figures. Checked '+data.checked_at.slice(0,10)+' UTC.';
  $('activity').hidden=false;
  render();ask();
  $('loading').hidden=true;
  new ResizeObserver(redraw).observe($('chart'));
  if(location.hash && ['#quiz','#choices','#evidence','#years'].includes(location.hash)) $(location.hash.slice(1)).scrollIntoView();
}
Promise.all([load('./data/traffic.json'),load('./config.json')]).then(args=>init(...args)).catch(()=>{
  $('activity').hidden=true;
  $('loading').hidden=false;
  $('loading').replaceChildren('The comparison could not load. ',button('Try again',()=>location.reload()),
    ' or ',link('open the original Statistics Canada table','https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=2310029601'),'.');
});
