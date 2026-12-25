// Schedule-based reporting for the company pilot.
let companyPeriod='Daily',companyDate=today(),companySite='All';
function companySummary(first,last,site='All'){
 const shifts=shiftList().filter(s=>s.day>=first&&s.day<=last&&(site==='All'||s.site===site));
 const summary=AttendanceRules.summarize(shifts,db.records);
 const shiftIds=new Set(shifts.map(s=>s.id));
 summary.approvedCheckouts=db.records.filter(r=>r.type==='Check-out'&&r.status==='Approved'&&shiftIds.has(r.shiftId)).length;
 return summary;
}
function companyCards(s){
 return '<div class="cards">'+card('Scheduled shifts',s.scheduled,'Clock','Assigned shifts')+
 card('Approved shifts',s.approved,'Check','Approved check-in')+
 card('Approved check-outs',s.approvedCheckouts,'Check','Approved check-outs')+
 card('Pending review',s.pending,'Clock','Awaiting approval')+
 card('Absent shifts',s.absent,'Staff','Ended without an approved or pending check-in')+'</div>';
}
function companyRows(rows){
 if(!rows.length)return '<div class="empty">No scheduled shifts in this period. Add assignments in Shift schedule.</div>';
 return '<div class="tablewrap"><table><thead><tr><th>Staff</th><th>Shift date</th><th>Time</th><th>Workplace</th><th>Status</th></tr></thead><tbody>'+rows.slice(0,200).map(r=>{
  const s=r.shift;return '<tr><td>'+esc(staffOf(s.staffId)?.name||s.staffId)+'</td><td>'+esc(s.day)+'</td><td>'+esc(s.start)+' – '+esc(s.end)+(s.end<=s.start?' (+1 day)':'')+'</td><td>'+esc(s.site)+'</td><td>'+badge(r.status)+'</td></tr>';
 }).join('')+'</tbody></table></div>'+(rows.length>200?'<p class="hint">Showing the first 200 of '+rows.length+' shifts. Export CSV for all rows.</p>':'');
}
dashboard=function(){
 const s=companySummary(today(),today()),pending=db.records.filter(r=>r.status==='Pending').length;
 shell('<section class="hero"><div><h2>Scheduled attendance overview</h2><p>Attendance is counted against assigned shifts.</p></div><button data-go="Approvals">Review approvals · '+pending+'</button></section>'+
 companyCards(s)+'<section class="panel"><h2>Today’s shifts</h2>'+companyRows(s.rows)+'</section>'+
 '<section class="panel"><h2>Recent submissions</h2>'+recordTable([...db.records].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,6))+'</section>',
 'Company pilot · Schedule-based attendance.');
};
reportPage=function(){
 const start=new Date(companyDate+'T12:00:00');
 if(companyPeriod==='Weekly')start.setDate(start.getDate()-6);
 if(companyPeriod==='Monthly')start.setDate(1);
 const s=companySummary(today(start),companyDate,companySite);
 const sites=[...new Set(shiftList().map(x=>x.site))].sort();
 const counts=sites.filter(x=>companySite==='All'||x===companySite).map(site=>{
  const rows=s.rows.filter(r=>r.shift.site===site);
  return [site,rows.filter(r=>r.approved).length,rows.length];
 });
 shell('<section class="panel"><div class="toolbar"><select id="companyPeriod">'+['Daily','Weekly','Monthly'].map(p=>'<option '+(p===companyPeriod?'selected':'')+'>'+p+'</option>').join('')+'</select><input type="date" id="companyDate" value="'+companyDate+'"><select id="companySite">'+['All',...sites].map(x=>'<option '+(x===companySite?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select><button id="companyCsv">Export shift CSV</button></div>'+
 companyCards(s)+'<p class="hint">Approved / scheduled: '+(s.scheduled?Math.round(100*s.approved/s.scheduled):0)+'%</p></section>'+
 '<section class="panel"><h2>Workplace summary</h2>'+counts.map(([site,approved,total])=>'<div class="panelhead sectiongap"><span>'+esc(site)+'</span><strong>'+approved+' / '+total+' approved</strong></div>').join('')+'</section>'+
 '<section class="panel"><h2>Shift details</h2>'+companyRows(s.rows)+'</section>','Daily, weekly and monthly shift attendance.');
 root.querySelector('#companyPeriod').onchange=e=>{companyPeriod=e.target.value;render();};
 root.querySelector('#companyDate').onchange=e=>{if(e.target.value){companyDate=e.target.value;render();}};
 root.querySelector('#companySite').onchange=e=>{companySite=e.target.value;render();};
 root.querySelector('#companyCsv').onclick=()=>{
  const quote=x=>{let v=String(x??'');if(/^[=+@-]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"';};
  const rows=[['Staff ID','Name','Shift date','Start','End','Workplace','Status'],...s.rows.map(r=>[r.shift.staffId,staffOf(r.shift.staffId)?.name,r.shift.day,r.shift.start,r.shift.end,r.shift.site,r.status])];
  download('shift-report-'+companyDate+'.csv','\ufeff'+rows.map(r=>r.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8');toast('Shift report exported.');
 };
};
render();
