// The folders inside the photos folder (VC-ADR-050; readable names and their clean-up VC-ADR-104), on the GAS side of the bridge.
// The names are computed by the caller (domain/policies/PhotoLayout.js); this file only creates / moves / renames / shares.
//   organize({folderId?, path: [top, province, vehicle] | [top, request], files: [{ref, name, optional?}]}) → {folderId, path}
//     Idempotent: the folder is reused by id, else by name under its parent (never one in the trash). A folder found by id that
//     sits under another parent is MOVED (the province was corrected); a file already in place is only renamed. File ids stay.
//     Only a vehicle's folder (3 names) is shared by link; the folder of a waiting request keeps its name to the owner.
//   removeEmptyAbove(file)  the folders above a file that are empty now go to the Drive trash, up to (never) the top folder
// Two calls at once must not create one folder twice or remove a folder the other is about to use: both steps take one lock.
const LOCK_MS=15000,MAX_DEPTH=6;
const okName=s=>typeof s==='string'&&s.length>0&&s.length<=120&&!/[\\/]/.test(s);
export function createPhotoFolders({driveApp,folderId,lockService=null}){
 function exclusive(work){
  const lock=lockService?lockService.getScriptLock():null;
  if(lock&&!lock.tryLock(LOCK_MS))throw new Error('PHOTO_FOLDER_BUSY');
  try{return work();}finally{if(lock)lock.releaseLock();}
 }
 const first=it=>it.hasNext()?it.next():null;
 const parentOf=item=>typeof item.getParents==='function'?first(item.getParents()):null;
 function childFolder(parent,name){
  const it=parent.getFoldersByName(name);
  while(it.hasNext()){const f=it.next();if(!f.isTrashed())return f;}
  return parent.createFolder(name);
 }
 function anyKept(it){while(it.hasNext())if(!it.next().isTrashed())return true;return false;}
 // [folder, its parent, …] below the photos folder; null when the photos folder is not above it (then nothing is touched)
 function chainOf(folder){
  const chain=[];
  for(let f=folder;f&&chain.length<=MAX_DEPTH;f=parentOf(f)){if(f.getId()===folderId)return chain;chain.push(f);}
  return null;
 }
 function removeEmpty(folder){
  if(!folder||folder.getId()===folderId)return; // a file in the photos folder itself: the usual case, no lock
  if(!folder.isTrashed()&&anyKept(folder.getFiles()))return; // another photo is still there: no lock either
  exclusive(()=>{
   const chain=chainOf(folder);
   if(!chain)return;
   for(const f of chain.slice(0,-1)){ // the last one is a top folder (รถ / รอพิจารณา): always kept
    if(f.isTrashed())continue;
    if(anyKept(f.getFiles())||anyKept(f.getFolders()))return;
    f.setTrashed(true);
   }
  });
 }
 const removeEmptyAbove=file=>removeEmpty(parentOf(file));
 function organize(req){
  const r=req||{};
  if(!Array.isArray(r.path)||r.path.length<2||r.path.length>3||!r.path.every(okName)||!Array.isArray(r.files)||!r.files.length||r.files.length>20
   ||r.files.some(f=>!f||typeof f.ref!=='string'||!f.ref||f.ref.length>150||!okName(f.name)))throw new Error('INVALID_PHOTO_LAYOUT');
  const name=r.path[r.path.length-1],left=new Map();
  const leave=f=>{if(f)left.set(f.getId(),f);};
  const folder=exclusive(()=>{
   let found=null;
   if(typeof r.folderId==='string'&&r.folderId){try{found=driveApp.getFolderById(r.folderId);if(found.isTrashed())found=null;}catch(_){found=null;}}
   const parent=r.path.slice(0,-1).reduce(childFolder,driveApp.getFolderById(folderId));
   if(!found)return childFolder(parent,name);
   const now=parentOf(found);
   if(now&&now.getId()!==parent.getId()){found.moveTo(parent);leave(now);}
   if(found.getName()!==name)found.setName(name);
   return found;
  });
  const share=item=>item.setSharing(driveApp.Access.ANYONE_WITH_LINK,driveApp.Permission.VIEW);
  if(r.path.length===3)share(folder);
  for(const f of r.files){
   try{
    const file=driveApp.getFileById(f.ref),from=parentOf(file);
    if(!from||from.getId()!==folder.getId()){file.moveTo(folder);leave(from);}
    if(file.getName()!==f.name)file.setName(f.name);
    if(!f.optional)share(file);
   }catch(e){if(!f.optional)throw e;}
  }
  // the photos are in place: a folder left empty that cannot be removed now must not fail the call
  for(const f of left.values())try{removeEmpty(f);}catch(_){/* an empty folder stays */}
  return {folderId:folder.getId(),path:r.path.join('/')};
 }
 function removeAll(){
  exclusive(()=>{const it=driveApp.getFolderById(folderId).getFolders();while(it.hasNext()){const f=it.next();if(!f.isTrashed())f.setTrashed(true);}});
 }
 return Object.freeze({organize,removeEmptyAbove,removeAll});
}
