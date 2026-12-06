export function registerKey(mark) {
  const value=String(mark || "").trim().toUpperCase().match(/^C-?([FGI][A-Z]{3})$/);
  return value ? value[1] : null;
}

export function lookup(records,mark) {
  const key=registerKey(mark);
  if(!key) return "Enter a Canadian registration mark such as C-FGEI. Flight numbers and callsigns cannot be resolved here.";
  const record=records[key];
  return record ? "C-"+key+" · "+record[0]+" · "+record[1] : "No matching mark in this register extract. Check the letters and the coverage below.";
}

export function prefixMatches(records,mark){
  const match=String(mark).trim().toUpperCase().match(/^C-?([FGI][A-Z]{1,2})$/);
  return match ? Object.keys(records).filter(key=>key.startsWith(match[1])).sort() : [];
}
