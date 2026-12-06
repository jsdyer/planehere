import {lookup,registerKey,prefixMatches} from "./lookup.mjs";

const input=document.querySelector("#mark"),state=document.querySelector("#receipt");
const share=document.querySelector("#share-mark"), choices=document.querySelector("#matches");
let loading;
function register(){
  return loading ??= fetch("./data/marks.json.gz").then(async response=>{
    if(!response.ok)throw Error();
    const bytes=new Uint8Array(await response.arrayBuffer());
    // Some servers already decompress a gzip response during transfer.
    const stream=new Blob([bytes]).stream();
    return new Response(bytes[0]===31 && bytes[1]===139 ?
      stream.pipeThrough(new DecompressionStream("gzip")) : stream).json();
  }).catch(error=>{loading=null;throw error;});
}

let request=0;
function reset(){
  request++;
  choices.replaceChildren();
  state.textContent="";
  share.hidden=true;
}
async function search(){
  reset();
  const ticket=request,mark=input.value,key=registerKey(mark);
  state.textContent="Loading the register…";
  try {
    const data=await register();
    if(ticket!==request)return;
    if(key && data[key]){
      state.textContent=lookup(data,mark);
      share.href="#mark=C-"+key;
      share.hidden=false;
      return;
    }
    const found=prefixMatches(data,mark);
    if(!found.length){state.textContent=lookup(data,mark);return;}
    state.textContent=found.length.toLocaleString("en-CA")+" matching marks. "+
      (found.length>20?"Showing the first 20. Add a letter to narrow the list.":"Choose a mark.");
    for(const id of found.slice(0,20)){
      const li=document.createElement("li"),link=document.createElement("a");
      link.href="#mark=C-"+id;
      link.textContent="C-"+id+" · "+data[id].join(" · ");
      li.append(link);choices.append(li);
    }
  } catch {if(ticket===request)state.textContent="The register could not be loaded. Retry or open Transport Canada’s register below.";}
}
document.querySelector("#register-form").addEventListener("submit",event=>{
  event.preventDefault();search();
});
input.addEventListener("input",reset);
function follow(){
  input.value=new URLSearchParams(location.hash.slice(1)).get("mark")||"";
  if(input.value)search();else reset();
}
window.addEventListener("hashchange",follow);
document.addEventListener("click",event=>{
  const link=event.target.closest('a[href*="#mark="]');
  if(link && link.hash===location.hash)follow();
});
follow();
