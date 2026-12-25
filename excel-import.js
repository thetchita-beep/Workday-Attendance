// Read the Sites, Staff and Shifts sheets from a standard .xlsx workbook.
function xmlText(s){
 return String(s??'').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(_,v)=>{
  const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
  if(v[0]==='#')return String.fromCodePoint(v[1].toLowerCase()==='x'?parseInt(v.slice(2),16):Number(v.slice(1)));
  return named[v.toLowerCase()];
 });
}
function xmlAttrs(s){
 return Object.fromEntries([...s.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(m=>[m[1],xmlText(m[2]??m[3])]));
}
function xmlElements(s,name){
 const re=new RegExp('<(?:[\\w.-]+:)?'+name+'\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?'+name+'\\s*>)','g');
 return [...s.matchAll(re)].map(m=>({attrs:xmlAttrs(m[1]),body:m[2]||''}));
}
function xlsxStrings(s){return xmlElements(s,'t').map(x=>xmlText(x.body)).join('');}
async function unzipWorkbook(buffer){
 const bytes=new Uint8Array(buffer),v=new DataView(buffer),decoder=new TextDecoder(),files=new Map();
 let end=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(v.getUint32(i,true)===0x06054b50){end=i;break;}
 if(end<0)throw Error('This is not a supported .xlsx file.');
 const count=v.getUint16(end+10,true);let p=v.getUint32(end+16,true),total=0;
 if(count>2000)throw Error('The workbook contains too many parts.');
 for(let i=0;i<count;i++){
  if(p+46>bytes.length||v.getUint32(p,true)!==0x02014b50)throw Error('The workbook could not be read.');
  const method=v.getUint16(p+10,true),size=v.getUint32(p+20,true),expanded=v.getUint32(p+24,true),nl=v.getUint16(p+28,true),extra=v.getUint16(p+30,true),comment=v.getUint16(p+32,true),offset=v.getUint32(p+42,true);
  const name=decoder.decode(bytes.subarray(p+46,p+46+nl));p+=46+nl+extra+comment;
  if(!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name))continue;
  total+=expanded;if(expanded>20_000_000||total>50_000_000)throw Error('The workbook is too large.');
  if(offset+30>bytes.length||v.getUint32(offset,true)!==0x04034b50)throw Error('The workbook could not be read.');
  const start=offset+30+v.getUint16(offset+26,true)+v.getUint16(offset+28,true),part=bytes.slice(start,start+size);
  let data;
  if(method===0)data=part;
  else if(method===8){
   if(typeof DecompressionStream==='undefined')throw Error('This browser cannot read Excel files. Try a current Chrome or Edge.');
   const stream=new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
   data=new Uint8Array(await new Response(stream).arrayBuffer());
  }else throw Error('This workbook compression is unsupported.');
  if(data.length!==expanded)throw Error('The workbook could not be read.');
  files.set(name,decoder.decode(data));
 }
 return files;
}
async function readAttendanceWorkbook(buffer){
 const files=await unzipWorkbook(buffer),book=files.get('xl/workbook.xml'),rels=files.get('xl/_rels/workbook.xml.rels');
 if(!book||!rels)throw Error('Workbook sheets could not be found.');
 const shared=xmlElements(files.get('xl/sharedStrings.xml')||'','si').map(x=>xlsxStrings(x.body));
 const targets=new Map(xmlElements(rels,'Relationship').map(x=>[x.attrs.Id,x.attrs.Target]));
 const result={};
 for(const s of xmlElements(book,'sheet')){
  const name=s.attrs.name;if(!['sites','staff','shifts'].includes(String(name).toLowerCase()))continue;
  const target=targets.get(s.attrs['r:id']);if(!target)continue;
  const path=new URL(target.replace(/\\/g,'/'),'https://workbook.invalid/xl/workbook.xml').pathname.slice(1);
  const xml=files.get(path);if(!xml)continue;
  const rows=[];
  for(const c of xmlElements(xml,'c')){
   const ref=/^([A-Z]+)(\d+)$/.exec(c.attrs.r||'');if(!ref)continue;
   const row=Number(ref[2]);if(row>2000)throw Error('Use a workbook with at most 2,000 rows per sheet.');
   let col=0;for(const ch of ref[1])col=col*26+ch.charCodeAt(0)-64;
   if(col>100)continue;
   const raw=xmlElements(c.body,'v')[0]?.body;
   let value=c.attrs.t==='inlineStr'?xlsxStrings(c.body):c.attrs.t==='s'?shared[Number(raw)]:c.attrs.t==='str'?xmlText(raw||''):raw===undefined?'':Number(raw);
   if(!rows[row-1])rows[row-1]=[];rows[row-1][col-1]=value??'';
  }
  result[String(name).toLowerCase()]=rows;
 }
 return result;
}
function excelNorm(v){return String(v??'').trim().toLowerCase();}
function excelRows(rows,headers,name){
 if(!rows)throw Error('Missing sheet: '+name);
 const index=rows.findIndex(r=>r&&headers.every(h=>r.some(v=>excelNorm(v)===excelNorm(h))));
 if(index<0)throw Error(name+' is missing required column headings.');
 const cols=headers.map(h=>rows[index].findIndex(v=>excelNorm(v)===excelNorm(h)));
 return rows.slice(index+1).map((r,i)=>r?{row:index+i+2,...Object.fromEntries(headers.map((h,j)=>[h,r[cols[j]]??'']))}:null).filter(r=>r&&headers.some(h=>excelNorm(r[h])!==''));
}
function excelClock(v){
 if(typeof v==='number'&&v>=0&&v<1){const m=Math.round(v*1440)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
 const m=/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i.exec(String(v).trim());
 if(!m)return '';
 let h=Number(m[1]),min=Number(m[2]);if(min>59||h>23||(m[3]&&(h<1||h>12)))return '';
 if(m[3])h=h%12+(m[3].toUpperCase()==='PM'?12:0);
 return String(h).padStart(2,'0')+':'+String(min).padStart(2,'0');
}
function prepareExcel(data){
 const sites=excelRows(data.sites,['Site ID','Site Name','Shift'],'Sites');
 const staff=excelRows(data.staff,['Staff ID','Full Name','Department','Position','Supervisor','Status'],'Staff');
 const shifts=excelRows(data.shifts,['Shift','Start Time','End Time'],'Shifts');
 const errors=[];
 function unique(rows,key,sheet){const seen=new Set();for(const r of rows){const k=excelNorm(r[key]);if(!k)errors.push(sheet+' row '+r.row+' is missing '+key+'.');else if(seen.has(k))errors.push(sheet+' row '+r.row+' has a duplicate '+key+'.');seen.add(k);}}
 unique(sites,'Site ID','Sites');unique(staff,'Staff ID','Staff');unique(shifts,'Shift','Shifts');
 const shiftNames=new Set(shifts.map(r=>excelNorm(r.Shift)));
 for(const r of sites){
  if(!excelNorm(r['Site Name']))errors.push('Sites row '+r.row+' needs a Site Name.');
  if(!shiftNames.has(excelNorm(r.Shift)))errors.push('Sites row '+r.row+' refers to an unknown shift.');
 }
 const refs=new Map();
 for(const s of [...db.staff,...staff.map(r=>({id:r['Staff ID'],name:r['Full Name']}))]){
  for(const x of [s.id,s.name]){const k=excelNorm(x);if(k){if(!refs.has(k))refs.set(k,new Set());refs.get(k).add(String(s.id).trim());}}
 }
 const staffRows=staff.map(r=>{
  for(const key of ['Full Name','Department','Position'])if(!excelNorm(r[key]))errors.push('Staff row '+r.row+' needs '+key+'.');
  const status=excelNorm(r.Status);if(!['active','inactive'].includes(status))errors.push('Staff row '+r.row+' needs Active or Inactive.');
  const supervisor=excelNorm(r.Supervisor),matches=refs.get(supervisor);
  if(supervisor&&(!matches||matches.size!==1))errors.push('Staff row '+r.row+' has an unknown or ambiguous Supervisor.');
  if(!supervisor&&!excelNorm(r.Position).includes('supervisor'))errors.push('Staff row '+r.row+' needs a Supervisor.');
  const id=String(r['Staff ID']).trim(),old=db.staff.find(s=>excelNorm(s.id)===excelNorm(id));
  if(old&&!old.sample)errors.push('Staff row '+r.row+' matches a non-sample profile and cannot be replaced.');
  return {id,name:String(r['Full Name']).trim(),dept:String(r.Department).trim(),position:String(r.Position).trim(),supervisor:supervisor&&matches?.size===1?[...matches][0]:'',active:status==='active',sample:true};
 });
 const shiftRows=shifts.map(r=>{
  const start=excelClock(r['Start Time']),end=excelClock(r['End Time']);
  if(!start||!end)errors.push('Shifts row '+r.row+' needs valid start and end times. Equal times mean 24 hours.');
  return {name:String(r.Shift).trim(),start,end};
 });
 return {errors,staff:staffRows,sites:sites.map(r=>({id:String(r['Site ID']).trim(),name:String(r['Site Name']).trim(),shift:String(r.Shift).trim()})),shifts:shiftRows};
}
function mergeExcel(plan){
 const merge=(old,added,key)=>{const map=new Map(old.map(x=>[excelNorm(x[key]),x]));for(const x of added)map.set(excelNorm(x[key]),{...map.get(excelNorm(x[key])),...x});return [...map.values()];};
 db.staff=merge(db.staff,plan.staff,'id');
 db.sites=merge(db.sites||[],plan.sites,'id');
 db.shiftTypes=merge(db.shiftTypes||[],plan.shifts,'name');
 audit('Imported Excel',plan.staff.length+' staff, '+plan.sites.length+' sites, '+plan.shifts.length+' shifts');
 save();render();toast('Excel sample data imported.');
}
async function previewExcel(file){
 try{
  if(!file.name.toLowerCase().endsWith('.xlsx')||file.size>5_000_000)throw Error('Choose an .xlsx file smaller than 5 MB.');
  toast('Reading Excel…');
  const plan=prepareExcel(await readAttendanceWorkbook(await file.arrayBuffer()));
  if(plan.errors.length){
   dialog('Check Excel data','<p class="sub">Correct these rows in Excel and try again.</p><ul>'+plan.errors.slice(0,12).map(e=>'<li>'+esc(e)+'</li>').join('')+'</ul>',()=>{},'Close');return;
  }
  dialog('Preview Excel import','<p class="sub">Sample data only. Matching sample staff IDs will be updated. Existing attendance records are retained.</p><div class="sectiongap">Sites: '+plan.sites.length+'</div><div>Staff: '+plan.staff.length+'</div><div>Shift types: '+plan.shifts.length+'</div><p class="hint">Confirming saves these changes to the shared evaluation workspace.</p>',()=>mergeExcel(plan),'Import sample data');
 }catch(e){dialog('Could not read Excel','<p class="sub">'+esc(e.message)+'</p>',()=>{},'Close');}
}
const originalSettings=settings;
settings=function(){
 originalSettings();
 const panel=root.querySelector('.main .panel');
 panel.insertAdjacentHTML('beforebegin','<section class="panel"><h2>Import Excel</h2><p class="sub">Choose an Attendance-Setup.xlsx sample workbook with Sites, Staff and Shifts sheets.</p><button class="primary sectiongap" id="chooseExcel">Choose Excel file</button><input type="file" id="excelFile" accept=".xlsx" hidden></section>');
 root.querySelector('#chooseExcel').onclick=()=>root.querySelector('#excelFile').click();
 root.querySelector('#excelFile').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file)previewExcel(file);};
};
