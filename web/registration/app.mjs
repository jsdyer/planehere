import {lookup} from "./lookup.mjs";
const input=document.querySelector("#mark"),state=document.querySelector("#receipt");
let data;
document.querySelector("#register-form").addEventListener("submit",async event=>{
  event.preventDefault();state.textContent="Loading the register…";
  try {
    if(!data){
      const r=await fetch("./data/marks.json.gz");
      if(!r.ok) throw Error();
      data=await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).json();
    }
    state.textContent=lookup(data,input.value);
  } catch {state.textContent="The register could not be loaded. Retry or open Transport Canada’s register below.";}
});
const mark=new URLSearchParams(location.hash.slice(1)).get("mark");
if(mark){input.value=mark;document.querySelector("#register-form").requestSubmit();}
