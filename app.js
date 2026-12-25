const root=document.querySelector('#app'), modal=document.querySelector('#modal');
const key='workday-attendance-v1';
const today=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const time=t=>t?new Date(t).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'—';
const date=t=>t?new Date(t).toLocaleDateString():'—';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random();
const names=['Aye Chan','May Thiri','Htet Naing','Su Wai','Min Khant','Nandar Lin','Kyaw Zin','Thazin Oo','Zaw Win','Ei Mon','Han Hlaing','Moe Myint'];
const depts=['Operations','Administration','Finance','Facilities'];
function sample(){
 const staff=names.map((name,i)=>({id:i===11?'TEMP-012':'ST-'+String(i+1).padStart(3,'0'),name,dept:depts[i%4],position:['Officer','Coordinator','Assistant'][i%3],duty:['Main Office','North Site','Reception'][i%3],phone:'',supervisor:'Duty Supervisor',active:true,sample:true}));
 const records=[];
 for(let day=6;day>=0;day--)staff.forEach((s,i)=>{
  if((i+day)%7===0)return;
  const d=new Date();d.setDate(d.getDate()-day);d.setHours(8,5+i*3,0,0);
  const add=(type,dt,status)=>records.push({id:uid(),staffId:s.id,type,at:dt.toISOString(),day:today(dt),lat:null,lng:null,status,reason:status==='Rejected'?'Location could not be confirmed.':'',reviewAt:status==='Pending'?null:dt.toISOString(),reviewer:status==='Pending'?'':'Duty Supervisor',sample:true});
  add('Check-in',d,day===0&&i===3?'Pending':day===0&&i===6?'Rejected':'Approved');
  if(day>0){const out=new Date(d);out.setHours(17,0,0,0);add('Check-out',out,'Approved');}
 });
 return {version:1,staff,records,locations:[],audit:[],visibility:false};
}
let db;
try{const raw=localStorage.getItem(key);db=raw?JSON.parse(raw):sample();if(!Array.isArray(db.staff)||!Array.isArray(db.records))throw Error();}catch(e){db=sample(); }
function save(){try{localStorage.setItem(key,JSON.stringify(db));return true;}catch(e){toast('Could not save. Check browser storage space.');return false;}}
save();
let page='Dashboard', mode='Supervisor', selected=db.staff[0]?.id||'', query='',filter='All',period='Daily',reportDate=today(),staffFilter='All',sound=false;
let timer;
let notificationAudio;
function toast(msg){const el=document.querySelector('#toast');el.textContent=msg;el.style.display='block';clearTimeout(timer);timer=setTimeout(()=>el.style.display='none',3800);if(sound){try{if(!notificationAudio)notificationAudio=new Audio('./gentle-notification.mp3');notificationAudio.currentTime=0;notificationAudio.play().catch(()=>{});}catch(e){}}}
function audit(action,record='',remarks=''){db.audit.unshift({user:'Supervisor',action,at:new Date().toISOString(),record,remarks});}
const iconPaths={
 Dashboard:'<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
 Staff:'<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 4 5"/>',
 Approvals:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="m8 13 3 3 5-6"/>',
 Records:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4m8-4v4m-9 7h4"/>',
 Reports:'<path d="M3 20h18M6 17v-5m6 5V5m6 12V9"/>',
 Settings:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
 'Staff portal':'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 Clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
 Check:'<path d="m4 12 5 5 11-11"/>',
 Alert:'<path d="M12 3 2 21h20L12 3zM12 9v5m0 3v1"/>'
};
function ico(n){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(iconPaths[n]||iconPaths.Clock)+'</svg>';}
const nav=['Dashboard','Staff','Approvals','Records','Reports','Settings','Staff portal'];
function go(p){page=p;query='';filter='All';render();}
function staffOf(id){return db.staff.find(s=>s.id===id);}
function badge(s){return '<span class="badge '+esc(s.toLowerCase())+'">'+esc(s)+'</span>';}
function rowsForDay(d){return db.records.filter(r=>r.day===d);}
function stats(d){const rs=rowsForDay(d),active=db.staff.filter(s=>s.active),present=new Set(rs.filter(r=>r.type==='Check-in'&&r.status==='Approved').map(r=>r.staffId)).size;return {rs,active,present,absent:Math.max(0,active.length-present),pending:rs.filter(r=>r.status==='Pending').length};}
function card(label,value,icon,desc){return '<div class="card"><div class="metric-top">'+label+'<span class="iconbox">'+ico(icon)+'</span></div><div class="metric">'+value+'</div><div class="hint">'+desc+'</div></div>';}
function shell(content,subtitle){
 const titles={'Staff portal':'Staff portal'};
 root.innerHTML='<div class="shell"><aside class="sidebar"><div class="brand"><span class="logo">W</span><div>Workday<small>Attendance workspace</small></div></div><div class="navlabel">WORKSPACE</div>'+nav.map(n=>'<button class="nav '+(page===n?'active':'')+'" data-go="'+n+'">'+ico(n)+n+'</button>').join('')+'<div class="sidefoot">Evaluation workspace<br>Shared workspace sync</div></aside><main class="main"><header class="top"><div><div class="eyebrow">'+(page==='Staff portal'?'Staff workspace':'Supervisor workspace')+'</div><h1>'+esc(titles[page]||page)+'</h1><p class="sub">'+subtitle+'</p></div><div class="datechip">'+date(new Date())+'</div></header>'+content+'</main></div>';
 root.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
}
function trend(d){
 const end=new Date(d+'T12:00:00'), days=Array.from({length:7},(_,i)=>{let x=new Date(end);x.setDate(x.getDate()-6+i);return {day:today(x),label:x.toLocaleDateString('en',{weekday:'short'}),count:stats(today(x)).present};});
 const max=Math.max(1,db.staff.filter(s=>s.active).length);
 return '<div class="chart">'+days.map(x=>'<div class="barcol" title="'+x.day+': '+x.count+' approved"><span class="smalltext">'+x.count+'</span><div class="bar" style="height:'+Math.max(1,75*x.count/max)+'%"></div></div>').join('')+'</div><div class="axis">'+days.map(x=>'<span>'+x.label+'</span>').join('')+'</div>';
}
function donut(s){
 const pct=s.active.length?Math.min(100,Math.round(100*s.present/s.active.length)):0;
 return '<div class="donutwrap"><div class="donut" style="background:conic-gradient(#3977e9 0 '+pct+'%,#e3e9f1 '+pct+'% 100%)"><div class="donutinner">'+pct+'%<small>Attendance</small></div></div><div class="legend"><div><i class="dot" style="background:#3977e9"></i>Present · '+s.present+'</div><div><i class="dot" style="background:#d8e1ec"></i>Absent · '+s.absent+'</div></div></div>';
}
function dashboard(){
 const s=stats(today()), ci=s.rs.filter(r=>r.type==='Check-in').length, co=s.rs.filter(r=>r.type==='Check-out').length;
 shell('<section class="hero"><div><h2>Daily attendance overview</h2><p>Monitor staff activity and review requests for today.</p></div><button data-go="Approvals">Review approvals · '+db.records.filter(r=>r.status==='Pending').length+'</button></section>'+
 '<div class="cards">'+card('Total staff',db.staff.length,'Staff',s.active.length+' active staff')+card('Today’s check-ins',ci,'Clock','All submitted check-ins')+card('Today’s check-outs',co,'Check','All submitted check-outs')+card('Pending today',s.pending,'Alert','Awaiting review')+'</div>'+
 '<div class="grid2"><section class="panel"><div class="panelhead"><h2>Attendance trend</h2><span class="hint">Last 7 days</span></div>'+trend(today())+'</section><section class="panel"><div class="panelhead"><h2>Present vs absent</h2></div>'+donut(s)+'</section></div>'+
 '<div class="cards">'+card('Approved present',s.present,'Check','Official check-ins')+card('Absent',s.absent,'Staff','Active staff without approved check-in')+card('Rejected',s.rs.filter(r=>r.status==='Rejected').length,'Alert','Check-ins and check-outs')+card('Attendance',s.active.length?Math.round(s.present/s.active.length*100)+'%':'0%','Reports','Approved / active staff')+'</div>'+
 '<section class="panel"><div class="panelhead"><h2>Recent activity</h2><button data-go="Records">All records</button></div>'+recordTable([...db.records].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,6))+'</section>','Your attendance workspace at a glance.');
}
function recordTable(rs,actions=false){
 if(!rs.length)return '<div class="empty">No attendance records found.</div>';
 return '<div class="tablewrap"><table><thead><tr><th>Staff</th><th>Type</th><th>Date & time</th><th>Status</th><th>Details</th></tr></thead><tbody>'+rs.map(r=>{const s=staffOf(r.staffId);return '<tr><td><div class="person">'+esc(s?.name||r.staffId)+'</div><div class="hint">'+esc(r.staffId)+' · '+esc(s?.dept||'')+'</div></td><td class="'+(r.type==='Check-in'?'checkin':'checkout')+'">'+esc(r.type)+'</td><td>'+date(r.at)+'<div class="hint">'+time(r.at)+'</div></td><td>'+badge(r.status)+'</td><td><div class="actions"><button data-detail="'+esc(r.id)+'">View</button>'+(actions&&r.status==='Pending'?'<button class="primary" data-approve="'+esc(r.id)+'">Approve</button><button class="danger" data-reject="'+esc(r.id)+'">Reject</button>':'')+'</div></td></tr>';}).join('')+'</tbody></table></div>';
}
function dialog(title,body,submit,caption='Confirm'){
 modal.innerHTML='<form id="dialogForm"><h2>'+esc(title)+'</h2>'+body+'<div class="formfoot"><button type="button" id="cancel">Cancel</button><button class="primary" type="submit">'+esc(caption)+'</button></div></form>';
 modal.querySelector('#cancel').onclick=()=>modal.close();
 modal.querySelector('form').onsubmit=e=>{e.preventDefault();const data=new FormData(e.target);modal.close();submit(data);};
 modal.showModal();
}
function confirmAction(title,msg,fn){dialog(title,'<p class="sub">'+esc(msg)+'</p>',fn);}
function detail(id){
 const r=db.records.find(x=>x.id===id);if(!r)return;const s=staffOf(r.staffId);
 dialog('Attendance details','<div class="recorddetail">'+esc(['Staff: '+(s?.name||r.staffId),'ID: '+r.staffId,'Department: '+(s?.dept||'—'),'Duty: '+(s?.duty||'—'),'Type: '+r.type,'Recorded: '+date(r.at)+' '+time(r.at),'Status: '+r.status,'GPS: '+(r.lat==null?'Unavailable / sample':r.lat+', '+r.lng),'Review: '+(r.reviewAt?date(r.reviewAt)+' '+time(r.reviewAt):'—'),'Reviewer: '+(r.reviewer||'—'),'Reason: '+(r.reason||'—')].join('\n'))+'</div>',()=>{},'Close');
}
function review(id,status){
 const r=db.records.find(x=>x.id===id);if(!r||r.status!=='Pending')return;
 dialog(status==='Approved'?'Approve attendance':'Reject attendance',status==='Rejected'?'<label class="field">Rejection reason *<textarea name="reason" required maxlength="500"></textarea></label>':'<p class="sub">Include this record in official attendance statistics?</p>',f=>{
 const reason=String(f.get('reason')||'').trim();if(status==='Rejected'&&!reason){toast('A rejection reason is required.');return;}
 r.status=status;r.reason=reason;r.reviewAt=new Date().toISOString();r.reviewer='Supervisor';audit(status,r.id,reason);save();render();toast('Attendance '+status.toLowerCase()+'.');
 },status==='Approved'?'Approve':'Reject');
}
function wireRecords(){
 root.querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>detail(b.dataset.detail));
 root.querySelectorAll('[data-approve]').forEach(b=>b.onclick=()=>review(b.dataset.approve,'Approved'));
 root.querySelectorAll('[data-reject]').forEach(b=>b.onclick=()=>review(b.dataset.reject,'Rejected'));
}
function match(s,q){return [s?.id,s?.name,s?.dept,s?.position,s?.duty].join(' ').toLowerCase().includes(q.toLowerCase());}
function recordPage(approvals=false){
 const base=db.records.filter(r=>(!approvals||r.status==='Pending')&&(filter==='All'||r.status===filter)&&(match(staffOf(r.staffId),query)||r.day.includes(query))).sort((a,b)=>b.at.localeCompare(a.at));
 shell('<section class="panel"><div class="toolbar"><input id="search" placeholder="Search staff, department or date" value="'+esc(query)+'">'+(!approvals?'<select id="filter">'+['All','Pending','Approved','Rejected'].map(x=>'<option '+(filter===x?'selected':'')+'>'+x+'</option>').join('')+'</select>':'')+'</div>'+recordTable(base,approvals)+'</section>',approvals?'Review submitted check-ins and check-outs.':'Browse attendance submissions and review details.');
 wireSearch(()=>recordPage(approvals));
}
function wireSearch(fn){
 const s=root.querySelector('#search');if(s)s.oninput=()=>{const pos=s.selectionStart;query=s.value;fn();const n=root.querySelector('#search');n.focus();n.setSelectionRange(pos,pos);};
 const f=root.querySelector('#filter');if(f)f.onchange=()=>{filter=f.value;fn();};
}
function staffPage(){
 const list=db.staff.filter(s=>match(s,query)&&(filter==='All'||(filter==='Active')===s.active));
 shell('<section class="panel"><div class="panelhead"><h2>Staff directory</h2><button class="primary" id="add">+ Add staff</button></div><div class="toolbar"><input id="search" placeholder="Search staff directory" value="'+esc(query)+'"><select id="filter">'+['All','Active','Inactive'].map(x=>'<option '+(filter===x?'selected':'')+'>'+x+'</option>').join('')+'</select></div>'+
 (list.length?'<div class="tablewrap"><table><thead><tr><th>Staff</th><th>Department</th><th>Position</th><th>Duty</th><th>Status</th><th>Action</th></tr></thead><tbody>'+list.map(s=>'<tr><td class="person">'+esc(s.name)+'<div class="hint">'+esc(s.id)+(s.id.startsWith('TEMP-')?' · Temporary':'')+'</div></td><td>'+esc(s.dept)+'</td><td>'+esc(s.position)+'</td><td>'+esc(s.duty)+'</td><td>'+badge(s.active?'Active':'Inactive')+'</td><td><button data-edit="'+esc(s.id)+'">Edit</button></td></tr>').join('')+'</tbody></table></div>':'<div class="empty">No staff found.</div>')+'</section>','Manage staff profiles and duty assignments.');
 root.querySelector('#add').onclick=()=>staffForm();
 root.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>staffForm(b.dataset.edit));wireSearch(staffPage);
}
function staffForm(id){
 const old=staffOf(id),fields=[['id','Staff ID'],['name','Full name'],['dept','Department'],['position','Position'],['duty','Assigned duty location'],['phone','Phone number'],['supervisor','Supervisor / officer']];
 const html='<div class="formgrid">'+fields.map(([k,label])=>'<label class="field '+(k==='name'?'':'')+'">'+label+(k!=='phone'&&k!=='id'?' *':'')+'<input name="'+k+'" value="'+esc(old?.[k]||'')+'" '+(k!=='phone'&&k!=='id'?'required':'')+' maxlength="100" '+(k==='id'&&old?'readonly':'')+'></label>').join('')+'<label class="field">Status<select name="active"><option value="true">Active</option><option value="false" '+(old&&!old.active?'selected':'')+'>Inactive</option></select></label></div><p class="hint">Leave Staff ID blank to create a temporary ID. Set inactive to retain historical records.</p>';
 dialog(old?'Edit staff':'Add staff',html,f=>{
  const obj=Object.fromEntries(fields.map(([k])=>[k,String(f.get(k)||'').trim()]));
  if(!obj.id)obj.id='TEMP-'+Date.now();
  if(fields.some(([k])=>k!=='phone'&&!obj[k])){toast('Complete all required fields.');return;}
  if(db.staff.some(s=>s.id.toLowerCase()===obj.id.toLowerCase()&&s!==old)){toast('This Staff ID already exists.');return;}
  obj.active=f.get('active')==='true';obj.sample=old?.sample||false;
  if(old)Object.assign(old,obj);else db.staff.push(obj);
  audit(old?'Updated staff':'Added staff',obj.id);save();render();toast('Staff profile saved.');
 },'Save staff');
 if(old){const select=modal.querySelector('[name=active]');select.value=String(old.active);}
}
function portal(){
 const active=db.staff.filter(s=>s.active);if(!active.some(s=>s.id===selected))selected=active[0]?.id||'';
 const rs=db.records.filter(r=>r.staffId===selected).sort((a,b)=>b.at.localeCompare(a.at));
 shell('<div class="notice">Evaluation workspace. Staff selection does not verify identity. Do not use this workspace for confidential personnel data.</div><section class="panel"><h2>Attendance terminal</h2><p class="sub">Select a staff profile, then record your current location.</p><div class="toolbar sectiongap"><select id="person">'+active.map(s=>'<option value="'+esc(s.id)+'" '+(s.id===selected?'selected':'')+'>'+esc(s.name)+' · '+esc(s.id)+'</option>').join('')+'</select></div><div class="actions"><button class="primary" id="in" '+(!selected?'disabled':'')+'>Check in</button><button id="out" '+(!selected?'disabled':'')+'>Check out</button></div></section><section class="panel"><h2>My attendance history</h2>'+recordTable(rs)+'</section>','Submit attendance and view your review status.');
 root.querySelector('#person').onchange=e=>{selected=e.target.value;portal();};
 root.querySelector('#in').onclick=()=>capture('Check-in');root.querySelector('#out').onclick=()=>capture('Check-out');
}
function distance(a,b,c,d){const rad=x=>x*Math.PI/180;const h=Math.sin(rad(c-a)/2)**2+Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(rad(d-b)/2)**2;return 6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));}
function capture(type){
 const id=selected,day=today();
 if(!staffOf(id)?.active){toast('Select an active staff profile.');return;}
 if(db.records.some(r=>r.staffId===id&&r.day===day&&r.type===type)){toast('A '+type.toLowerCase()+' already exists today.');return;}
 if(type==='Check-out'&&!db.records.some(r=>r.staffId===id&&r.day===day&&r.type==='Check-in')){toast('Check in before checking out.');return;}
 if(!navigator.geolocation){toast('Location is unavailable in this browser.');return;}
 const b=root.querySelector(type==='Check-in'?'#in':'#out');b.disabled=true;b.textContent='Getting location…';
 navigator.geolocation.getCurrentPosition(pos=>{
  const at=new Date(),recordDay=today(at);
  if(db.records.some(r=>r.staffId===id&&r.day===recordDay&&r.type===type)){portal();toast('This attendance was already recorded.');return;}
  const {latitude:lat,longitude:lng,accuracy}=pos.coords;
  const loc=db.locations.find(l=>l.name===staffOf(id)?.duty);
  const outside=loc?distance(lat,lng,loc.lat,loc.lng)>loc.radius:false;
  db.records.push({id:uid(),staffId:id,type,at:at.toISOString(),day:recordDay,lat,lng,accuracy,outside,status:'Pending',reason:'',reviewAt:null,reviewer:'',sample:false});
  save();portal();toast(outside?'Outside the permitted attendance location. Submitted for review.':type+' submitted for approval.');
 },()=>{portal();toast('Location permission is required. Enable location access in your browser and try again.');},{enableHighAccuracy:true,timeout:15000,maximumAge:0});
}
function reportPage(){
 const end=new Date(reportDate+'T12:00:00'),start=new Date(end);
 if(period==='Weekly')start.setDate(start.getDate()-6);
 if(period==='Monthly')start.setDate(1);
 const rs=db.records.filter(r=>r.day>=today(start)&&r.day<=reportDate&&(staffFilter==='All'||staffOf(r.staffId)?.dept===staffFilter));
 const present=new Set(rs.filter(r=>r.type==='Check-in'&&r.status==='Approved').map(r=>r.staffId)).size;
 const deptCounts=depts.map(d=>[d,rs.filter(r=>r.type==='Check-in'&&r.status==='Approved'&&staffOf(r.staffId)?.dept===d).length]);
 const max=Math.max(1,...deptCounts.map(x=>x[1]));
 shell('<section class="panel"><div class="toolbar"><select id="period">'+['Daily','Weekly','Monthly'].map(p=>'<option '+(p===period?'selected':'')+'>'+p+'</option>').join('')+'</select><input type="date" id="reportDate" value="'+reportDate+'"><select id="deptFilter">'+['All',...new Set(db.staff.map(s=>s.dept))].map(d=>'<option '+(d===staffFilter?'selected':'')+'>'+esc(d)+'</option>').join('')+'</select><button id="csvReport">Export CSV</button></div><div class="cards">'+card('Approved staff',present,'Check','Unique approved check-ins')+card('Pending',rs.filter(r=>r.status==='Pending').length,'Clock','Submissions')+card('Rejected',rs.filter(r=>r.status==='Rejected').length,'Alert','Submissions')+card('Check-outs',rs.filter(r=>r.type==='Check-out'&&r.status==='Approved').length,'Check','Approved only')+'</div></section>'+
 '<div class="grid2"><section class="panel"><h2>Department attendance</h2>'+deptCounts.map(([d,n])=>'<div class="sectiongap"><div class="panelhead"><span>'+esc(d)+'</span><strong>'+n+'</strong></div><div style="background:#e6edf7;border-radius:9px;height:10px"><div style="height:10px;border-radius:9px;background:#5385ef;width:'+n/max*100+'%"></div></div></div>').join('')+'</section><section class="panel"><h2>Review outcomes</h2>'+['Approved','Pending','Rejected'].map((s,i)=>'<div class="sectiongap">'+badge(s)+' · '+rs.filter(r=>r.status===s).length+'</div>').join('')+'</section></div><section class="panel"><h2>Recent daily trend</h2>'+trend(reportDate)+'</section><section class="panel"><h2>Report records</h2>'+recordTable(rs)+'</section>','Review attendance by date, period and department.');
 root.querySelector('#period').onchange=e=>{period=e.target.value;reportPage();wireRecords();};
 root.querySelector('#reportDate').onchange=e=>{if(e.target.value){reportDate=e.target.value;reportPage();wireRecords();}};
 root.querySelector('#deptFilter').onchange=e=>{staffFilter=e.target.value;reportPage();wireRecords();};
 root.querySelector('#csvReport').onclick=()=>exportCsv(rs);
}
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function exportCsv(rs,staffOnly=false){
 const head=staffOnly?['Staff ID','Name','Department','Position','Duty','Phone','Supervisor','Status']:['Staff ID','Name','Department','Position','Duty','Date','Time','Type','Latitude','Longitude','Status','Review time','Reviewer','Reason'];
 const rows=staffOnly?db.staff.map(s=>[s.id,s.name,s.dept,s.position,s.duty,s.phone,s.supervisor,s.active?'Active':'Inactive']):rs.map(r=>{const s=staffOf(r.staffId);return [r.staffId,s?.name,s?.dept,s?.position,s?.duty,r.day,time(r.at),r.type,r.lat,r.lng,r.status,r.reviewAt,r.reviewer,r.reason];});
 const quote=x=>{let v=String(x??'');if(/^[=+@-]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"';};
 download(staffOnly?'staff.csv':'attendance-'+today()+'.csv','\ufeff'+[head,...rows].map(r=>r.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8');toast('CSV exported.');
}
function settings(){
 shell('<section class="panel"><h2>Data and exports</h2><p class="sub">Backups include staff profiles, attendance, workplace locations and activity history.</p><div class="actions sectiongap"><button id="backup" class="primary">Download backup</button><button id="restore">Restore backup</button><button id="csv">Export attendance CSV</button><button id="staffCsv">Export staff CSV</button></div><input type="file" id="file" accept=".json,application/json" hidden></section>'+
 '<section class="panel"><h2>Workplace locations</h2><p class="sub">Set a location and permitted radius for an assigned duty name.</p><div class="actions sectiongap"><button id="addLoc">+ Add location</button></div>'+(db.locations.length?db.locations.map((l,i)=>'<div class="panelhead sectiongap"><span>'+esc(l.name)+' · '+l.lat+', '+l.lng+' · '+l.radius+' m</span><button data-loc="'+i+'">Remove</button></div>').join(''):'<div class="empty">No workplace locations configured.</div>')+'</section>'+
 '<section class="panel"><h2>Preferences</h2><label class="field sectiongap"><span><input type="checkbox" id="sound" '+(sound?'checked':'')+'> Notification sound</span></label></section>'+
 '<section class="panel"><h2>Sample data</h2><p class="sub">Remove only records and profiles created as samples. Real submissions are retained.</p><button class="danger" id="clear">Clear sample data</button></section>'+
 '<section class="panel"><h2>Activity log</h2>'+(db.audit.length?'<div class="tablewrap"><table><thead><tr><th>Action</th><th>Time</th><th>Record</th><th>Remarks</th></tr></thead><tbody>'+db.audit.slice(0,100).map(a=>'<tr><td>'+esc(a.action)+'</td><td>'+date(a.at)+' '+time(a.at)+'</td><td>'+esc(a.record)+'</td><td>'+esc(a.remarks)+'</td></tr>').join('')+'</tbody></table></div>':'<div class="empty">No activity recorded yet.</div>')+'</section>','Manage local data and workspace preferences.');
 root.querySelector('#backup').onclick=()=>confirmAction('Download backup','Download a copy of this workspace?',()=>{download('attendance-backup-'+today()+'.json',JSON.stringify(db,null,2),'application/json');toast('Backup downloaded.');});
 root.querySelector('#restore').onclick=()=>root.querySelector('#file').click();
 root.querySelector('#file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{const data=JSON.parse(await file.text());
   if(data.version!==1||!Array.isArray(data.staff)||!Array.isArray(data.records)||!Array.isArray(data.locations)||!Array.isArray(data.audit)||data.staff.some(s=>!s.id||!s.name||typeof s.active!=='boolean')||new Set(data.staff.map(s=>s.id)).size!==data.staff.length||data.records.some(r=>!data.staff.some(s=>s.id===r.staffId)||!['Check-in','Check-out'].includes(r.type)||!['Pending','Approved','Rejected'].includes(r.status)||!Number.isFinite(Date.parse(r.at))||!r.id||!r.day))throw Error();
   confirmAction('Restore backup','This replaces the current local workspace. Download a backup first if needed. Continue?',()=>{db=data;audit('Restored backup');save();render();toast('Backup restored.');});
  }catch(err){toast('Invalid backup. Select a valid Workday backup file.');}
  e.target.value='';
 };
 root.querySelector('#csv').onclick=()=>exportCsv(db.records);root.querySelector('#staffCsv').onclick=()=>exportCsv([],true);
 root.querySelector('#sound').onchange=e=>{sound=e.target.checked;toast('Preference updated.');};
 root.querySelector('#clear').onclick=()=>confirmAction('Clear sample data','Remove sample attendance and unused sample profiles? Profiles with real submissions will remain.',()=>{
  db.records=db.records.filter(r=>!r.sample);db.staff=db.staff.filter(s=>!s.sample||db.records.some(r=>r.staffId===s.id));audit('Cleared sample data');save();render();toast('Sample data cleared.');
 });
 root.querySelector('#addLoc').onclick=()=>dialog('Add workplace location','<div class="formgrid"><label class="field full">Duty location name *<input name="name" required></label><label class="field">Latitude *<input name="lat" type="number" step="any" min="-90" max="90" required></label><label class="field">Longitude *<input name="lng" type="number" step="any" min="-180" max="180" required></label><label class="field full">Radius in metres *<input name="radius" type="number" min="1" max="100000" value="100" required></label></div>',f=>{
  const l={name:String(f.get('name')).trim(),lat:Number(f.get('lat')),lng:Number(f.get('lng')),radius:Number(f.get('radius'))};
  if(!l.name||db.locations.some(x=>x.name===l.name)){toast('Enter a unique location name.');return;}
  db.locations.push(l);audit('Added location',l.name);save();render();toast('Location added.');
 },'Save location');
 root.querySelectorAll('[data-loc]').forEach(b=>b.onclick=()=>confirmAction('Remove location','Remove this workplace location?',()=>{const l=db.locations.splice(Number(b.dataset.loc),1)[0];audit('Removed location',l.name);save();render();toast('Location removed.');}));
}
function render(){
 if(page==='Dashboard')dashboard();
 else if(page==='Staff')staffPage();
 else if(page==='Approvals')recordPage(true);
 else if(page==='Records')recordPage();
 else if(page==='Reports')reportPage();
 else if(page==='Settings')settings();
 else if(page==='Staff portal')portal();
 wireRecords();
}
render();
