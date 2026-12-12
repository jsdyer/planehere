const radians=Math.PI/180;
const fold=text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
const regions=new Intl.DisplayNames(['en'],{type:'region'});
export function directory(data){
  return data.airports.map(row=>{
    const item=Object.fromEntries(data.columns.map((column,i)=>[column,row[i]]));
    const nation=regions.of(item.country), city=item.served_city||item.municipality;
    const index=fold([...row.slice(0,7),nation,item.country==='GB'?'UK Britain':''].join(' '));
    return {...item,nation,city,index};
  });
}
export function matches(records,query,exclude){
  const term=fold(query);
  const parts=term.split(/\s+/);
  function score(item){
    if(item.iata===term.toUpperCase()||item.icao===term.toUpperCase())return 0;
    if(fold(item.city)===term||item.country===term.toUpperCase()||(term==='uk'&&item.country==='GB'))return 1;
    if(fold(item.name).startsWith(term))return 2;
    return 3;
  }
  return records.filter(a=>a.iata!==exclude&&parts.every(t=>a.index.includes(t)))
    .sort((a,b)=>score(a)-score(b)||a.name.localeCompare(b.name));
}
export function distance(a,b){
  const lat1=a.latitude*radians,lat2=b.latitude*radians;
  const h=Math.sin((lat1-lat2)/2)**2 + Math.cos(lat1)*Math.cos(lat2)*Math.sin((a.longitude-b.longitude)*radians/2)**2;
  return 2*6371.0088*Math.asin(Math.sqrt(Math.min(h,1)));
}
export function nearest(record,records,except){
  let best=null, km=Infinity;
  for(const entry of records){
    if(entry===record||entry===except)continue;
    const d=distance(entry,record);
    if(d<km){km=d;best=entry;}
  }
  return {best,km};
}
export function project({latitude,longitude}){
  return [(longitude+180)*2,(90-latitude)*2];
}
// Rotate a unit vector along the great circle. Break the line at the date line.
export function arc(a,b){
  function vector(p){
    const x=p.longitude*radians,y=p.latitude*radians;
    return [Math.cos(y)*Math.cos(x),Math.cos(y)*Math.sin(x),Math.sin(y)];
  }
  const start=vector(a),end=vector(b),angle=distance(a,b)/6371.0088;
  const tangent=end.map((n,i)=>n-start[i]*Math.cos(angle));
  const size=Math.hypot(...tangent);
  const axis=size>1e-10?tangent.map(n=>n/size):[-Math.sin(a.longitude*radians),Math.cos(a.longitude*radians),0];
  let path='',previous;
  for(let i=0;i<=240;i++){
    const t=i/240*angle;
    const [x,y,z]=start.map((n,j)=>n*Math.cos(t)+axis[j]*Math.sin(t));
    const [u,v]=project({longitude:Math.atan2(y,x)/radians,latitude:Math.atan2(z,Math.hypot(x,y))/radians});
    path+=(i===0||Math.abs(previous-u)>360?'M':'L')+u.toFixed(2)+','+v.toFixed(2);
    previous=u;
  }
  return path;
}
export function strips(data,code){
  if(data.airport?.iata!==code||!Array.isArray(data.airport.runways))return [];
  return data.airport.runways.filter(r=>Number.isFinite(r.lengthM)&&r.lengthM>0).sort((a,b)=>b.lengthM-a.lengthM);
}
