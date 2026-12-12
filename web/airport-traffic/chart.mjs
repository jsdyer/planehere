import {value,format,monthLabel,shortName} from './model.mjs';

function shape(parent, name, props, text) {
  const item = document.createElementNS('http://www.w3.org/2000/svg',name);
  for (const [key,val] of Object.entries(props)) item.setAttribute(key,val);
  if (text != null) item.textContent = text;
  parent.append(item);
  return item;
}

// The keyboard-accessible range input overlays the plotting region.
// Its endpoints coincide with the first and last months on this scale.
export function chart(svg, months, pair, metric, selected) {
  const width = Math.max(170,svg.clientWidth), height = svg.clientHeight;
  const left=54, right=width-12, top=13, bottom=height-28;
  svg.replaceChildren();
  svg.setAttribute('viewBox',[0,0,width,height].join(' '));
  const series=pair.map(airport=>months.map((_,i)=>value(airport,i,metric)));
  const max=Math.max(1,...series.flat().filter(n=>n!=null));
  const step=10**Math.max(0,Math.floor(Math.log10(max/4)));
  const upper=metric==='share' ? 100 : Math.ceil(max/(4*step))*4*step;
  const x=i=>left+(right-left)*i/Math.max(1,months.length-1);
  const y=n=>bottom-(bottom-top)*n/upper;
  for(let j=0;j<=4;j++){
    const n=j*upper/4;
    shape(svg,'line',{x1:left,x2:right,y1:y(n),y2:y(n),stroke:'#d7e3ec'});
    shape(svg,'text',{x:left-6,y:y(n)+4,fill:'#3d5369','text-anchor':'end'},metric==='share'?n+'%':format(n,metric));
  }
  const ticks=Math.min(months.length, Math.max(2,Math.floor((right-left)/79)));
  for(let t=0;t<ticks;t++){
    const approx=Math.round(t*(months.length-1)/Math.max(1,ticks-1));
    const i= t>0 && t<ticks-1 ? Math.min(months.length-1,12*Math.round(approx/12)) : approx;
    shape(svg,'text',{x:x(i),y:height-5,fill:'#3d5369','text-anchor':!t?'start':t===ticks-1?'end':'middle'},t>0 && t<ticks-1 ? months[i].slice(0,4):monthLabel(months[i]));
  }
  shape(svg,'line',{x1:x(selected),x2:x(selected),y1:top,y2:bottom,stroke:'#4e5b68','stroke-dasharray':'3 4'});
  series.forEach((values,k)=>{
    const colour=k?'var(--b)':'var(--a)';
    const line=values.map((n,i)=>{
      if(n==null) return '';
      if(values[i-1]==null && values[i+1]==null) shape(svg,'circle',{cx:x(i),cy:y(n),r:2.5,fill:colour});
      return (values[i-1]==null?'M':'L')+x(i).toFixed(1)+' '+y(n).toFixed(1);
    }).join(' ');
    if(line.trim()) shape(svg,'path',{d:line,fill:'none',stroke:colour,'stroke-width':2.4,'stroke-linejoin':'round','stroke-dasharray':k?'7 3':'none'});
    if(values[selected] != null) shape(svg,'circle',{cx:x(selected),cy:y(values[selected]),r:5,fill:colour,stroke:'white','stroke-width':2});
  });
  svg.setAttribute('aria-label',monthLabel(months[selected])+'. '+pair.map((airport,k)=>
    shortName(airport)+' '+format(series[k][selected],metric)).join('. '));
}
