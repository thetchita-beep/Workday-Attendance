// Synchronize the local workspace with the evaluation server.
const syncKey='workday-sync-v1', localSave=save;
let syncMeta={revision:0,dirty:false},ready=false,busy=false,conflict=false,generation=0;
try{syncMeta={...syncMeta,...JSON.parse(localStorage.getItem(syncKey)||'{}')};}catch(e){}
const connection=document.querySelector('#connection');
function setConnection(message,action=false){
 connection.innerHTML='<span>'+esc(message)+'</span><span class="connection-actions"><button id="localBackup">Save local copy</button>'+(action?'<button id="resolveSync">Resolve conflict</button>':'')+'</span>';
 connection.querySelector('#localBackup').onclick=()=>download('workday-local-'+today()+'.json',JSON.stringify(db,null,2),'application/json');
 if(action)connection.querySelector('#resolveSync').onclick=resolveConflict;
}
function persistMeta(){try{localStorage.setItem(syncKey,JSON.stringify(syncMeta));}catch(e){}}
save=function(){
 const ok=localSave();if(!ok)return false;
 syncMeta.dirty=true;generation++;persistMeta();
 if(ready&&!conflict)push();
 return true;
};
async function getShared(){
 const response=await fetch('./api/workspace',{cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('Workspace unavailable');
 return response.json();
}
async function push(){
 if(busy||conflict||!ready||!syncMeta.dirty)return;
 busy=true;const sent=generation;
 setConnection('Saving changes… · Evaluation workspace');
 try{
  const response=await fetch('./api/workspace',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:syncMeta.revision,data:db})});
  if(response.status===409){conflict=true;setConnection('Changes conflict with the shared workspace. Your local copy is retained.',true);return;}
  if(!response.ok)throw Error();
  const result=await response.json();syncMeta.revision=result.revision;
  if(generation===sent)syncMeta.dirty=false;
  persistMeta();setConnection(syncMeta.dirty?'Changes waiting to sync.':'Connected · Evaluation workspace');
 }catch(e){setConnection('Offline or unavailable · Changes are saved in this browser.');}
 finally{busy=false;if(syncMeta.dirty&&!conflict&&generation!==sent)push();}
}
async function refresh(){
 if(busy||conflict)return;
 if(ready&&syncMeta.dirty){await push();return;}
 busy=true;
 try{
  const shared=await getShared();
  if(ready&&syncMeta.dirty){return;}
  if(syncMeta.dirty&&shared.revision!==syncMeta.revision){conflict=true;setConnection('Changes conflict with the shared workspace. Your local copy is retained.',true);return;}
  if(shared.data&&!syncMeta.dirty&&(!ready||shared.revision!==syncMeta.revision)){
   db=shared.data;localSave();syncMeta.revision=shared.revision;persistMeta();render();
  }
  if(!shared.data&&!syncMeta.dirty){syncMeta.revision=shared.revision;syncMeta.dirty=true;persistMeta();}
  ready=true;setConnection('Connected · Evaluation workspace');
 }catch(e){ready=true;setConnection('Offline or unavailable · Using this browser’s local copy.');}
 finally{busy=false;document.querySelector('#app').inert=false;if(ready&&syncMeta.dirty&&!conflict)push();}
 if(syncMeta.dirty&&!conflict)push();
}
function resolveConflict(){
 dialog('Resolve workspace conflict','<p class="sub">Download your local copy first. Loading the shared workspace will replace this browser’s pending changes.</p><label class="field"><span><input type="checkbox" name="confirmed" required> I understand the local changes will be replaced.</span></label>',async()=>{
  try{
   const shared=await getShared();if(!shared.data)throw Error();
   db=shared.data;localSave();syncMeta={revision:shared.revision,dirty:false};persistMeta();conflict=false;ready=true;render();setConnection('Connected · Evaluation workspace');
  }catch(e){toast('Could not load the shared workspace.');}
 },'Load shared workspace');
}
setConnection('Connecting to evaluation workspace…');
refresh();
setInterval(refresh,15000);
window.addEventListener('online',refresh);
