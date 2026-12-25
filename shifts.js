// Shift scheduling for the evaluation workspace.
const originalRender=render;
let shiftPageIndex=0;
nav.splice(2,0,'Shift schedule');
function shiftList(){return Array.isArray(db.shifts)?db.shifts:[];}
function shiftDateTime(day,clock){return new Date(day+'T'+clock+':00');}
function shiftBounds(s){
 const start=shiftDateTime(s.day,s.start),end=shiftDateTime(s.day,s.end);
 if(end<=start)end.setDate(end.getDate()+1);
 return [start,end];
}
function shiftDays(first,last,repeat){
 const a=new Date(first+'T12:00:00'),b=new Date(last+'T12:00:00'),out=[];
 if(!Number.isFinite(+a)||!Number.isFinite(+b)||b<a||(+b-+a)>367*86400000)return out;
 for(let d=new Date(a);d<=b;d.setDate(d.getDate()+1)){
  const elapsed=Math.round((+d-+a)/86400000);
  if(elapsed===0||(repeat==='Daily')||(repeat==='Weekly'&&elapsed%7===0)||(repeat==='Monthly'&&d.getDate()===a.getDate()))out.push(today(d));
  if(repeat==='Once')break;
 }
 return out;
}
function shiftsOverlap(a,b){
 const [as,ae]=shiftBounds(a),[bs,be]=shiftBounds(b);
 return a.staffId===b.staffId&&as<be&&bs<ae;
}
function shiftConflicts(added,existing){
 const groups=new Map();
 for(const [items,isNew] of [[existing,false],[added,true]])for(const s of items){
  if(!groups.has(s.staffId))groups.set(s.staffId,[]);
  const [start,end]=shiftBounds(s);
  groups.get(s.staffId).push({start:+start,end:+end,isNew});
 }
 for(const items of groups.values()){
  items.sort((a,b)=>a.start-b.start);let anyEnd=-Infinity,newEnd=-Infinity;
  for(const s of items){
   if((s.isNew&&s.start<anyEnd)||s.start<newEnd)return true;
   anyEnd=Math.max(anyEnd,s.end);if(s.isNew)newEnd=Math.max(newEnd,s.end);
  }
 }
 return false;
}
function shiftSchedulePage(){
 const all=[...shiftList()].sort((a,b)=>a.day.localeCompare(b.day)||a.start.localeCompare(b.start));
 const pages=Math.max(1,Math.ceil(all.length/100));shiftPageIndex=Math.min(shiftPageIndex,pages-1);
 const items=all.slice(shiftPageIndex*100,(shiftPageIndex+1)*100);
 shell('<section class="panel"><div class="panelhead"><h2>Assigned shifts</h2><button class="primary" id="newShift">+ Assign shifts</button></div><div class="notice">Overnight shifts belong to their starting date. Assignments can repeat daily, weekly or monthly.</div>'+
 (items.length?'<div class="tablewrap"><table><thead><tr><th>Staff</th><th>Start date</th><th>Time</th><th>Workplace</th><th>Action</th></tr></thead><tbody>'+items.map(s=>'<tr><td>'+esc(staffOf(s.staffId)?.name||s.staffId)+'</td><td>'+esc(s.day)+'</td><td>'+esc(s.start)+' – '+esc(s.end)+(s.end<=s.start?' (+1 day)':'')+'</td><td>'+esc(s.site)+'</td><td><button data-remove-shift="'+esc(s.id)+'">Remove</button></td></tr>').join('')+'</tbody></table></div>':'<div class="empty">No shifts assigned yet.</div>')+
 (pages>1?'<div class="actions sectiongap"><button id="prevShift" '+(shiftPageIndex===0?'disabled':'')+'>Previous</button><span>Page '+(shiftPageIndex+1)+' of '+pages+'</span><button id="nextShift" '+(shiftPageIndex===pages-1?'disabled':'')+'>Next</button></div>':'')+'</section>','Plan staff assignments across workplaces.');
 root.querySelector('#newShift').onclick=assignShift;
 if(pages>1){root.querySelector('#prevShift').onclick=()=>{shiftPageIndex=Math.max(0,shiftPageIndex-1);render();};root.querySelector('#nextShift').onclick=()=>{shiftPageIndex=Math.min(pages-1,shiftPageIndex+1);render();};}
 root.querySelectorAll('[data-remove-shift]').forEach(b=>b.onclick=()=>{
  const id=b.dataset.removeShift;
  if(db.records.some(r=>r.shiftId===id)){toast('This shift has attendance records and cannot be removed.');return;}
  confirmAction('Remove shift','Remove this assignment?',()=>{db.shifts=shiftList().filter(s=>s.id!==id);audit('Removed shift',id);save();render();toast('Shift removed.');});
 });
}
function assignShift(){
 const active=db.staff.filter(s=>s.active);
 if(!active.length){toast('Add active staff first.');return;}
 dialog('Assign shifts','<div class="formgrid"><label class="field full">Staff *<select name="staff" multiple required size="5">'+active.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+' · '+esc(s.id)+'</option>').join('')+'</select></label><label class="field">First date *<input name="first" type="date" value="'+today()+'" required></label><label class="field">Last date *<input name="last" type="date" value="'+today()+'" required></label><label class="field">Repeat<select name="repeat"><option>Once</option><option>Daily</option><option>Weekly</option><option>Monthly</option></select></label><label class="field">Workplace *<input name="site" list="sites" required><datalist id="sites">'+[...new Set([...db.locations.map(l=>l.name),...active.map(s=>s.duty)])].map(x=>'<option value="'+esc(x)+'"></option>').join('')+'</datalist></label><label class="field">Start time *<input name="start" type="time" required></label><label class="field">End time *<input name="end" type="time" required></label></div><p class="hint">An end time at or before the start time means the shift ends the next day. Equal times mean a 24-hour shift.</p>',f=>{
  const ids=f.getAll('staff'),first=String(f.get('first')),last=String(f.get('last')),repeat=String(f.get('repeat')),site=String(f.get('site')).trim(),start=String(f.get('start')),end=String(f.get('end'));
  const days=shiftDays(first,last,repeat);
  if(!ids.length||!days.length||!site||!start||!end){toast('Choose staff, a valid date range, workplace and times.');return;}
  const added=days.flatMap(day=>ids.map(staffId=>({id:uid(),staffId,day,start,end,site})));
  if(shiftConflicts(added,shiftList())){toast('A staff member already has an overlapping shift.');return;}
  db.shifts=[...shiftList(),...added];audit('Assigned shifts',String(added.length),site);save();render();toast(added.length+' shift assignments saved.');
 },'Save assignments');
 const types=Array.isArray(db.shiftTypes)?db.shiftTypes:[];
 modal.querySelector('.formgrid').insertAdjacentHTML('afterbegin','<div class="field full"><label for="shiftPreset">Shift preset</label><div class="toolbar"><select id="shiftPreset"><option value="">Custom time</option>'+types.map((s,i)=>'<option value="'+i+'">'+esc(s.name)+' ('+esc(s.start)+' – '+esc(s.end)+')</option>').join('')+'</select><button type="button" id="addShiftPreset">+ Add custom preset</button></div><div id="newShiftPreset" class="formgrid sectiongap" hidden><label class="field">Preset name *<input id="presetName" maxlength="60" placeholder="e.g. Evening"></label><label class="field">Start time *<input id="presetStart" type="time"></label><label class="field">End time *<input id="presetEnd" type="time"></label><div class="field"><button type="button" class="primary" id="saveShiftPreset">Save preset</button></div></div></div>');
 const preset=modal.querySelector('#shiftPreset'),custom=modal.querySelector('#newShiftPreset');
 preset.onchange=e=>{if(e.target.value!==''){const s=(db.shiftTypes||[])[Number(e.target.value)];if(s){modal.querySelector('[name=start]').value=s.start;modal.querySelector('[name=end]').value=s.end;}}};
 modal.querySelector('#addShiftPreset').onclick=()=>{custom.hidden=!custom.hidden;};
 modal.querySelector('#saveShiftPreset').onclick=()=>{
  const name=modal.querySelector('#presetName').value.trim(),start=modal.querySelector('#presetStart').value,end=modal.querySelector('#presetEnd').value;
  if(!name||!start||!end){toast('Enter a preset name and start and end times.');return;}
  db.shiftTypes=Array.isArray(db.shiftTypes)?db.shiftTypes:[];
  if(db.shiftTypes.some(s=>s.name.trim().toLowerCase()===name.toLowerCase())){toast('That preset name already exists.');return;}
  const item={name,start,end};db.shiftTypes.push(item);audit('Added shift preset',name,start+' – '+end);save();
  const option=document.createElement('option');option.value=String(db.shiftTypes.length-1);option.textContent=name+' ('+start+' – '+end+')';preset.appendChild(option);preset.value=option.value;
  modal.querySelector('[name=start]').value=start;modal.querySelector('[name=end]').value=end;custom.hidden=true;toast('Shift preset saved.');
 };
 for(const site of db.sites||[]){const option=document.createElement('option');option.value=site.name;modal.querySelector('#sites').appendChild(option);}
}
function shiftPortal(){
 const active=db.staff.filter(s=>s.active);if(!active.some(s=>s.id===selected))selected=active[0]?.id||'';
 const now=Date.now(),assigned=shiftList().filter(s=>s.staffId===selected).filter(s=>{
  const [a,b]=shiftBounds(s);return now>=+a-4*3600000&&now<=+b+24*3600000;
 });
 const rows=assigned.map(s=>{
  const rs=db.records.filter(r=>r.shiftId===s.id),check=rs.find(r=>r.type==='Check-in'&&r.status!=='Rejected'),out=rs.find(r=>r.type==='Check-out'&&r.status!=='Rejected');
  return {s,check,out};
 });
 shell('<div class="notice">Evaluation workspace. Use sample data only. Location is sent to the shared workspace when attendance is submitted.</div><section class="panel"><h2>Attendance terminal</h2><div class="toolbar sectiongap"><select id="person">'+active.map(s=>'<option value="'+esc(s.id)+'" '+(s.id===selected?'selected':'')+'>'+esc(s.name)+' · '+esc(s.id)+'</option>').join('')+'</select></div>'+
 (rows.length?rows.map(({s,check,out})=>'<div class="panel sectiongap"><strong>'+esc(s.day)+' · '+esc(s.site)+'</strong><p class="sub">'+esc(s.start)+' – '+esc(s.end)+(s.end<=s.start?' (+1 day)':'')+'</p><div class="actions"><button class="primary" data-shift-in="'+esc(s.id)+'" '+(check?'disabled':'')+'>Check in</button><button data-shift-out="'+esc(s.id)+'" '+(!check||out?'disabled':'')+'>Check out</button></div></div>').join(''):'<div class="empty">No assigned shifts near the current time. Assign a shift first.</div>')+'</section><section class="panel"><h2>My attendance history</h2>'+recordTable(db.records.filter(r=>r.staffId===selected).sort((a,b)=>b.at.localeCompare(a.at)))+'</section>','Submit attendance for an assigned shift.');
 root.querySelector('#person').onchange=e=>{selected=e.target.value;render();};
 root.querySelectorAll('[data-shift-in]').forEach(b=>b.onclick=()=>captureShift(b.dataset.shiftIn,'Check-in'));
 root.querySelectorAll('[data-shift-out]').forEach(b=>b.onclick=()=>captureShift(b.dataset.shiftOut,'Check-out'));
}
function captureShift(id,type){
 const s=shiftList().find(x=>x.id===id&&x.staffId===selected);if(!s)return;
 const existing=()=>db.records.filter(r=>r.shiftId===id&&r.status!=='Rejected');
 if(existing().some(r=>r.type===type)){toast('This shift already has that attendance record.');return;}
 if(type==='Check-out'&&!existing().some(r=>r.type==='Check-in')){toast('Check in first.');return;}
 if(!navigator.geolocation){toast('Location is unavailable.');return;}
 toast('Getting location…');
 navigator.geolocation.getCurrentPosition(pos=>{
  if(existing().some(r=>r.type===type)){toast('This attendance already exists.');return;}
  const {latitude:lat,longitude:lng,accuracy}=pos.coords,loc=db.locations.find(l=>l.name===s.site);
  const outside=loc?distance(lat,lng,loc.lat,loc.lng)>loc.radius:false;
  db.records.push({id:uid(),staffId:s.staffId,shiftId:s.id,shiftSite:s.site,type,at:new Date().toISOString(),day:s.day,lat,lng,accuracy,outside,status:'Pending',reason:'',reviewAt:null,reviewer:'',sample:false});
  save();render();toast(outside?'Outside the permitted attendance location. Submitted for review.':type+' submitted for approval.');
 },()=>toast('Location permission is required. Please enable it and try again.'),{enableHighAccuracy:true,timeout:15000,maximumAge:0});
}
portal=shiftPortal;
render=function(){
 if(page==='Shift schedule'){shiftSchedulePage();wireRecords();}
 else originalRender();
};
