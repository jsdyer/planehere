import test from "node:test";
import assert from "node:assert/strict";
import {lookup,registerKey} from "../web/registration/lookup.mjs";
test("use only a reported Canadian registration",()=>{
  assert.equal(registerKey(" c-gabc "),"GABC");assert.equal(registerKey("CGABC"),"GABC");
  for(const raw of ["ACA123","GABC","N12345",null,"C-G12A"])assert.equal(registerKey(raw),null);
  assert.match(lookup({GABC:["Sample","Example"]},"C-GABC"),/Sample · Example/);
  assert.match(lookup({},"C-GABC"),/No matching mark/);
});
