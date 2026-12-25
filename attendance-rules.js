// Business reporting rules for scheduled shifts.
(function(root){
 function bounds(shift){
  const start=new Date(shift.day+'T'+shift.start+':00'),end=new Date(shift.day+'T'+shift.end+':00');
  if(end<=start)end.setDate(end.getDate()+1);
  return [start,end];
 }
 function summarize(shifts,records,now=new Date()){
  const byShift=new Map();
  for(const r of records){
   if(r.type!=='Check-in'||!r.shiftId)continue;
   if(!byShift.has(r.shiftId))byShift.set(r.shiftId,[]);
   byShift.get(r.shiftId).push(r);
  }
  const rows=shifts.map(s=>{
   const [start,end]=bounds(s),entries=byShift.get(s.id)||[];
   const approved=entries.some(r=>r.status==='Approved'),pending=!approved&&entries.some(r=>r.status==='Pending');
   const rejected=!approved&&!pending&&entries.some(r=>r.status==='Rejected');
   const absent=!approved&&!pending&&now>=end;
   const status=approved?'Approved':pending?'Pending':absent?'Absent':rejected?'Rejected':now<start?'Upcoming':'In progress';
   return {shift:s,status,approved,pending,rejected,absent};
  });
  return {rows,scheduled:rows.length,approved:rows.filter(r=>r.approved).length,pending:rows.filter(r=>r.pending).length,rejected:rows.filter(r=>r.rejected).length,absent:rows.filter(r=>r.absent).length};
 }
 const api={bounds,summarize};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.AttendanceRules=api;
})(globalThis);
