import type {Question,Course,Domain} from "./seed";
export const HEADERS=["Question ID","Domain","Question","Option A","Option B","Option C","Option D","Option E","Option F","Correct Answer","Explanation","Difficulty"] as const;
export type ImportColumn=typeof HEADERS[number];
export type ImportRow={row:number;cells:Record<ImportColumn,string>};
export type CheckedRow=ImportRow&{errors:string[];duplicate:boolean;question?:Question};
const key=(s:string)=>s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
const textKey=(s:string)=>key(s).replace(/[\p{P}\p{S}]+/gu,"").replace(/\s+/g," ");
const decode=new TextDecoder();
export function csvRows(text:string):string[][] {
 text=text.replace(/^\uFEFF/,"");
 const out:string[][]=[];let row:string[]=[],val="",quoted=false,closed=false;
 const endCell=()=>{row.push(val);val="";closed=false};
 const endRow=()=>{endCell();out.push(row);row=[]};
 for(let i=0;i<text.length;i++){const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){val+='"';i++}else{quoted=false;closed=true}}else val+=c;continue}
  if(c==='"'){if(val||closed)throw Error("Invalid CSV quoting. Export your spreadsheet as UTF-8 CSV.");quoted=true}
  else if(c===",")endCell();
  else if(c==="\r"||c==="\n"){if(c==="\r"&&text[i+1]==="\n")i++;endRow()}
  else if(closed){if(c!==" "&&c!=="\t")throw Error("Unexpected text after a quoted CSV cell.")}
  else val+=c;
 }
 if(quoted)throw Error("Unclosed quoted CSV cell. Re-export your spreadsheet as CSV.");
 if(row.length||val||closed)endRow();return out;
}
async function unzip(buffer:ArrayBuffer):Promise<Record<string,string>>{
 const a=new Uint8Array(buffer),v=new DataView(buffer),out:Record<string,string>={};let end=-1,total=0;
 for(let i=a.length-22;i>=Math.max(0,a.length-65557);i--){if(v.getUint32(i,true)===0x06054b50){end=i;break}}
 if(end<0)throw Error("Invalid Excel workbook. Save as .xlsx.");
 let pos=v.getUint32(end+16,true),n=v.getUint16(end+10,true);
 for(let i=0;i<n;i++){
  if(pos+46>a.length||v.getUint32(pos,true)!==0x02014b50)throw Error("Invalid workbook ZIP directory.");
  const method=v.getUint16(pos+10,true),size=v.getUint32(pos+20,true),expanded=v.getUint32(pos+24,true),nameLen=v.getUint16(pos+28,true),extra=v.getUint16(pos+30,true),comment=v.getUint16(pos+32,true),offset=v.getUint32(pos+42,true);
  const name=decode.decode(a.slice(pos+46,pos+46+nameLen));pos+=46+nameLen+extra+comment;
  if(!(/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name)))continue;
  total+=expanded;if(total>50000000)throw Error("Workbook expands beyond 50 MB. Split it into smaller batches.");
  if(offset+30>a.length||v.getUint32(offset,true)!==0x04034b50)throw Error("Invalid workbook entry.");
  const start=offset+30+v.getUint16(offset+26,true)+v.getUint16(offset+28,true),bytes=a.slice(start,start+size);
  if(method===0)out[name]=decode.decode(bytes);else if(method===8)out[name]=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();else throw Error("Unsupported workbook compression.");
 }return out;
}
const xml=(s:string)=>{const doc=new DOMParser().parseFromString(s,"application/xml");if(doc.querySelector("parsererror"))throw Error("Unable to read workbook XML.");return doc};
const tags=(node:Document|Element,name:string)=>Array.from(node.getElementsByTagNameNS("*",name));
const stringText=(el:Element)=>tags(el,"t").map(t=>t.textContent||"").join("");
export async function extractFile(file:File):Promise<string[][]>{
 if(file.size>15*1024*1024)throw Error("Maximum upload is 15 MB. Split the spreadsheet into smaller batches.");
 const ext=file.name.toLowerCase().split(".").pop();
 if(ext==="csv")return csvRows(await file.text());
 if(ext!=="xlsx")throw Error("Only Excel (.xlsx) and CSV (.csv) are supported. Convert raw documents externally first.");
 const z=await unzip(await file.arrayBuffer());
 const workbook=xml(z["xl/workbook.xml"]||"");const sheets=tags(workbook,"sheet");
 const sheet=sheets.find(s=>key(s.getAttribute("name")||"")==="questions")||sheets[0];
 if(!sheet)throw Error("Workbook has no worksheet.");
 const relationId=sheet.getAttribute("r:id")||sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id");
 const rel=tags(xml(z["xl/_rels/workbook.xml.rels"]||""),"Relationship").find(r=>r.getAttribute("Id")===relationId);
 let target=rel?.getAttribute("Target")||"";target=target.startsWith("/")?target.slice(1):"xl/"+target.replace(/^\.\//,"");
 if(!z[target])throw Error("Questions worksheet could not be read.");
 const ss=z["xl/sharedStrings.xml"]?tags(xml(z["xl/sharedStrings.xml"]),"si").map(stringText):[];
 const result:string[][]=[];
 for(const row of tags(xml(z[target]),"row")){
  const n=Number(row.getAttribute("r")||result.length+1);if(n>20002)throw Error("Workbook exceeds 20,000 rows. Split it into batches.");
  while(result.length<n-1)result.push([]);
  const cells:string[]=[];
  for(const c of tags(row,"c")){
   const ref=c.getAttribute("r")||"A";let col=0;for(const l of ref.match(/^[A-Z]+/)?.[0]||"A")col=col*26+l.charCodeAt(0)-64;
   if(col>100)throw Error("Unexpected columns in spreadsheet.");const value=tags(c,"v")[0]?.textContent||"";
   if(tags(c,"f").length)throw Error("Formulas are not supported. Paste values into the template before uploading.");
   cells[col-1]=c.getAttribute("t")==="s"?ss[Number(value)]||"":c.getAttribute("t")==="inlineStr"?stringText(c):value;
  }result.push(Array.from({length:cells.length},(_,i)=>cells[i]||""));
 }return result;
}
export function structuredRows(rows:string[][]):ImportRow[]{
 const first=rows.findIndex(r=>r.some(x=>x.trim()));
 if(first<0)throw Error("The spreadsheet is empty.");
 const header=rows[first].map(key),required=["Question","Option A","Option B","Correct Answer"];
 const known=new Set([...HEADERS.map(key),"validation errors","row number"]);
 const unknown=header.filter(x=>x&&!known.has(x));if(unknown.length)throw Error("Unexpected column(s): "+unknown.join(", ")+". Use the template headers.");
 if(new Set(header.filter(Boolean)).size!==header.filter(Boolean).length)throw Error("Duplicate column headers are not allowed.");
 const missing=required.filter(h=>!header.includes(key(h)));if(missing.length)throw Error("Missing required column(s): "+missing.join(", ")+".");
 const out:ImportRow[]=[];
 for(let i=first+1;i<rows.length;i++){const r=rows[i];if(!r.some(x=>x.trim()))continue;
  if(r.some((x,j)=>x.trim()&&!header[j]))throw Error("Row "+(i+1)+" contains data in a column without a header.");
  const cells=Object.fromEntries(HEADERS.map(h=>[h,(r[header.indexOf(key(h))]||"").trim()])) as ImportRow["cells"];
  if(HEADERS.some(h=>cells[h]))out.push({row:i+1,cells});
 }
 if(!out.length)throw Error("No question rows found. Add one question per row.");
 if(out.length>20000)throw Error("Maximum 20,000 questions per batch.");return out;
}
export function validateRows(rows:ImportRow[],course:Course,existing:Question[],fallback:string,createDomains:boolean):{results:CheckedRow[];newDomains:Domain[]}{
 const domains=course.domains,added=new Map<string,Domain>(),used=new Set<string>();
 const texts=new Set(existing.filter(q=>q.course===course.id).map(q=>textKey(q.text))),ids=new Set(existing.filter(q=>q.course===course.id&&q.sourceId).map(q=>key(q.sourceId!)));
 const results=rows.map(r=>{
  const c=r.cells,errors:string[]=[],opts=["A","B","C","D","E","F"].map(l=>c[("Option "+l) as ImportColumn]);
  let last=opts.length-1;while(last>=0&&!opts[last])last--;const options=opts.slice(0,last+1),answer=c["Correct Answer"].toUpperCase(),correct="ABCDEF".indexOf(answer);
  if(!c.Question)errors.push("Question is required.");
  if(!opts[0]||!opts[1])errors.push("Options A and B are required.");
  if(options.some(x=>!x))errors.push("Options must be consecutive, without gaps.");
  if(new Set(options.filter(Boolean).map(key)).size!==options.filter(Boolean).length)errors.push("Answer options must be distinct.");
  if(!/^[A-F]$/.test(answer)||correct>=options.length||!options[correct])errors.push("Correct Answer must be a letter A–F pointing to a populated option.");
  const difficulty=c.Difficulty?["Easy","Medium","Hard"].find(d=>key(d)===key(c.Difficulty)):"Medium";
  if(!difficulty)errors.push("Difficulty must be Easy, Medium or Hard.");
  let domain=fallback;const d=key(c.Domain);
  if(d){const match=domains.find((x,i)=>key(x.name)===d||key(x.id)===d||d===String(i+1)||d==="domain "+(i+1));
   if(match)domain=match.id;else if(createDomains){const name=/^\d+$/.test(c.Domain)?"Domain "+c.Domain:c.Domain;const k=key(name);let a=added.get(k);if(!a){a={id:"import-domain-"+crypto.randomUUID(),name,weight:0};added.set(k,a)}domain=a.id}
   else errors.push("Unknown domain: "+c.Domain+". Select Create missing domains or correct the value.");
  }
  const t=textKey(c.Question),id=key(c["Question ID"]);const duplicate=!!((t&&texts.has(t))||(id&&ids.has(id)));
  if(duplicate)errors.push("Duplicate question text or Question ID in this course or batch.");
  let question:Question|undefined;
  if(!errors.length){texts.add(t);if(id)ids.add(id);used.add(domain);question={id:crypto.randomUUID(),sourceId:c["Question ID"]||undefined,course:course.id,domain,text:c.Question,options,correct,explanation:c.Explanation,difficulty:difficulty||"Medium",status:"pending"}}
  return {...r,errors,duplicate,question};
 });return{results,newDomains:[...added.values()].filter(d=>used.has(d.id))};
}
export function exportCSV(rows:CheckedRow[]):string{
 const cell=(s:string)=>'"'+s.replace(/"/g,'""')+'"';
 return "\uFEFF"+[["Row Number",...HEADERS,"Validation Errors"].map(cell).join(","),...rows.map(r=>[String(r.row),...HEADERS.map(h=>r.cells[h]),r.errors.join("; ")].map(cell).join(","))].join("\r\n");
}
