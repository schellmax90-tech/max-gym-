import {searchAudiusTracks,getTrendingAudiusTracks,getAudiusStreamUrl,saveAudiusApiKey} from "../services/audius.js";
const DB_NAME="maxgym-music",DB_VERSION=2;
const $=id=>document.getElementById(id),audio=new Audio();
audio.preload="metadata";audio.playsInline=true;
let dbPromise=null,tracks=[],playlists=[],selectedPlaylist="all",currentId=null,currentUrl=null,shuffle=false,repeatMode="off",isSeeking=false,visibleLimit=50;
let remoteMode=false,remoteTrack=null,remoteQueue=[],remoteIndex=-1,remoteStreamFallback=false;
let audiusResults=[],audiusOffset=0,audiusQuery="",audiusTrendingLoaded=false,audiusHasMore=false;
audio.volume=Math.min(1,Math.max(0,Number(localStorage.getItem("maxgym_music_volume")??0.8)));
function openMusicDB(){
 if(dbPromise)return dbPromise;
 dbPromise=new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB_NAME,DB_VERSION);
  req.onupgradeneeded=event=>{
   const db=req.result,tx=req.transaction;
   if(!db.objectStoreNames.contains("tracks"))db.createObjectStore("tracks",{keyPath:"id"});
   if(!db.objectStoreNames.contains("audioFiles"))db.createObjectStore("audioFiles",{keyPath:"id"});
   if(!db.objectStoreNames.contains("playlists"))db.createObjectStore("playlists",{keyPath:"id"});
   if(event.oldVersion>0&&event.oldVersion<2){
    const cursor=tx.objectStore("tracks").openCursor();
    cursor.onsuccess=()=>{
     const item=cursor.result;if(!item)return;
     const record=item.value;
     if(record.blob){tx.objectStore("audioFiles").put({id:record.id,blob:record.blob});delete record.blob;item.update(record)}
     item.continue();
    };
   }
  };
  req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();dbPromise=null};resolve(db)};
  req.onerror=()=>reject(req.error);
 }).catch(error=>{dbPromise=null;throw error});
 return dbPromise;
}
async function storeRequest(name,mode,operation){
 const db=await openMusicDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(name,mode),store=tx.objectStore(name);let request;
  try{request=operation(store)}catch(error){reject(error);return}
  if(request){request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)}
  else{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)}
 });
}
async function putTrackWithAudio(track,blob){
 const db=await openMusicDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(["tracks","audioFiles"],"readwrite");
  tx.objectStore("tracks").put(track);tx.objectStore("audioFiles").put({id:track.id,blob});
  tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });
}
async function deleteTrackAndAudio(id){
 const db=await openMusicDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(["tracks","audioFiles"],"readwrite");
  tx.objectStore("tracks").delete(id);tx.objectStore("audioFiles").delete(id);
  tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });
}
const getTracks=()=>storeRequest("tracks","readonly",s=>s.getAll());
const getPlaylists=()=>storeRequest("playlists","readonly",s=>s.getAll());
const getAudio=id=>storeRequest("audioFiles","readonly",s=>s.get(id));
const putTrack=t=>storeRequest("tracks","readwrite",s=>s.put(t));
const putPlaylist=p=>storeRequest("playlists","readwrite",s=>s.put(p));
const deletePlaylist=id=>storeRequest("playlists","readwrite",s=>s.delete(id));
const uid=()=>globalThis.crypto?.randomUUID?.()||String(Date.now())+"-"+Math.random().toString(36).slice(2);
function parseName(filename){const base=filename.replace(/\.[^.]+$/,"").trim(),parts=base.split(/\s+-\s+/);return parts.length>1?{artist:parts.shift(),title:parts.join(" - ")}:{artist:"Lokale Musik",title:base||"Unbekannter Titel"}}
function fmt(seconds){if(!Number.isFinite(seconds)||seconds<0)return"0:00";const n=Math.floor(seconds);return String(Math.floor(n/60))+":"+String(n%60).padStart(2,"0")}
function currentTrack(){return remoteMode?remoteTrack:tracks.find(t=>t.id===currentId)||null}
function visibleTracks(){
 let result=selectedPlaylist==="all"?tracks.slice():tracks.filter(t=>playlists.find(p=>p.id===selectedPlaylist)?.trackIds.includes(t.id));
 const query=$("musicSearch").value.trim().toLocaleLowerCase("de");
 if(query)result=result.filter(t=>(t.title+" "+t.artist).toLocaleLowerCase("de").includes(query));
 const sort=$("musicSort").value;
 if(sort==="title")result.sort((a,b)=>a.title.localeCompare(b.title,"de"));
 else if(sort==="artist")result.sort((a,b)=>a.artist.localeCompare(b.artist,"de")||a.title.localeCompare(b.title,"de"));
 else result.sort((a,b)=>(b.addedAt||0)-(a.addedAt||0));
 return result;
}
function setStatus(message){$("musicImportStatus").textContent=message}
function updateMediaSession(track){
 if(!("mediaSession"in navigator))return;
 try{
  const artworkUrl=track?.artworkUrl||"";
  const artwork=artworkUrl?[{src:artworkUrl,sizes:"480x480",type:"image/jpeg"}]:[];
  navigator.mediaSession.metadata=track&&"MediaMetadata"in window?new MediaMetadata({title:track.title,artist:track.artist,album:track.album||(track.source==="Audius"?"Audius · Max GYM":"Max GYM – lokale Musik"),artwork}):null;
  const actions={play:()=>playCurrent(),pause:()=>audio.pause(),previoustrack:()=>stepTrack(-1),nexttrack:()=>stepTrack(1),seekbackward:d=>{audio.currentTime=Math.max(0,audio.currentTime-(d.seekOffset||10))},seekforward:d=>{audio.currentTime=Math.min(audio.duration||0,audio.currentTime+(d.seekOffset||10))},seekto:d=>{if(Number.isFinite(d.seekTime))audio.currentTime=d.seekTime}};
  for(const [name,handler] of Object.entries(actions)){try{navigator.mediaSession.setActionHandler(name,handler)}catch{}}
  if(Number.isFinite(audio.duration)&&audio.duration>0&&navigator.mediaSession.setPositionState){try{navigator.mediaSession.setPositionState({duration:audio.duration,playbackRate:audio.playbackRate,position:Math.min(audio.currentTime,audio.duration)})}catch{}}
 }catch{}
}
function renderPlayback(){
 const track=currentTrack(),playing=!audio.paused&&!audio.ended;
 $("musicMini").hidden=!track;$("musicNowTitle").textContent=track?.title||"Noch kein Titel ausgewählt";$("musicNowArtist").textContent=track?(track.artist+(track.source==="Audius"?" · Audius":"")):"Importiere deine Musikbibliothek";
 $("musicMiniTitle").textContent=track?.title||"Noch kein Titel";$("musicMiniArtist").textContent=track?(track.artist+(track.source==="Audius"?" · Audius":"")):"Deine lokale Musik";
 const artUrl=track?.artworkUrl&&track.artworkUrl.startsWith("https://")?track.artworkUrl:"";
 const largeArt=$("musicPlayerExpanded").querySelector(".music-art-large"),miniArt=$("musicMini").querySelector(".music-mini-art");
 for(const art of [largeArt,miniArt]){art.style.backgroundImage=artUrl?'url("'+artUrl.replace(/["\\\\]/g,"")+'")':"";art.style.backgroundSize="cover";art.style.backgroundPosition="center";art.textContent=artUrl?"":"♫"}
 $("musicPlay").textContent=playing?"Ⅱ":"▶";$("musicMiniPlay").textContent=playing?"Ⅱ":"▶";$("musicPlay").setAttribute("aria-label",playing?"Pause":"Wiedergabe");$("musicMiniPlay").setAttribute("aria-label",playing?"Pause":"Wiedergabe");
 $("musicCurrentTime").textContent=fmt(audio.currentTime);$("musicDuration").textContent=fmt(audio.duration||track?.duration||0);
 if(!isSeeking)$("musicSeek").value=audio.duration?Math.round(audio.currentTime/audio.duration*1000):0;
 $("musicShuffle").classList.toggle("active",shuffle);$("musicShuffle").setAttribute("aria-pressed",String(shuffle));
 $("musicRepeat").classList.toggle("active",repeatMode!=="off");$("musicRepeat").setAttribute("aria-pressed",String(repeatMode!=="off"));
 $("musicRepeat").setAttribute("aria-label","Wiederholung: "+({off:"aus",all:"alle Titel",one:"ein Titel"}[repeatMode]));$("musicRepeat").textContent=repeatMode==="one"?"↻¹":"↻";
 updateMediaSession(track);
}
function renderPlaylists(){
 const select=$("musicPlaylistSelect"),previous=selectedPlaylist;select.replaceChildren();
 const all=document.createElement("option");all.value="all";all.textContent="Alle Titel";select.append(all);
 playlists.forEach(p=>{const option=document.createElement("option");option.value=p.id;option.textContent=p.name;select.append(option)});
 const target=$("musicAddTargetSelect"),targetPrevious=target.value;target.replaceChildren();
 const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="Zu Playlist hinzufügen";target.append(placeholder);
 playlists.forEach(p=>{const option=document.createElement("option");option.value=p.id;option.textContent=p.name;target.append(option)});
 target.value=playlists.some(p=>p.id===targetPrevious)?targetPrevious:(playlists[0]?.id||"");
 selectedPlaylist=playlists.some(p=>p.id===previous)?previous:"all";select.value=selectedPlaylist;$("musicDeletePlaylist").disabled=selectedPlaylist==="all";
}
function renderQueue(){
 const box=$("musicQueue");box.replaceChildren();const queue=remoteMode?remoteQueue:visibleTracks();
 if(!queue.length){const empty=document.createElement("p");empty.className="empty";empty.textContent="Noch keine Titel in dieser Ansicht.";box.append(empty);return}
 queue.slice(0,30).forEach((track,index)=>{const active=remoteMode?index===remoteIndex:track.id===currentId;const row=document.createElement("button");row.type="button";row.className="music-queue-item"+(active?" active":"");const n=document.createElement("span");n.textContent=String(index+1).padStart(2,"0");const title=document.createElement("strong");title.textContent=track.title;const duration=document.createElement("small");duration.textContent=fmt(track.duration||0);row.append(n,title,duration);row.addEventListener("click",()=>remoteMode?playRemoteQueueIndex(index):selectAndPlay(track.id));box.append(row)});
}
function renderTracks(){
 const list=$("musicTrackList"),allVisible=visibleTracks(),visible=allVisible.slice(0,visibleLimit);list.replaceChildren();
 $("musicTrackCount").textContent=tracks.length+" Titel · "+playlists.length+" Playlists";
 $("musicStorage").textContent=(tracks.reduce((sum,t)=>sum+(t.size||0),0)/1024/1024).toFixed(1)+" MB lokal";
 if(!visible.length){const empty=document.createElement("p");empty.className="empty";empty.textContent=tracks.length?"Keine Titel für diese Suche oder Playlist.":"Importiere deine ersten Songs – sie bleiben auf diesem Gerät.";list.append(empty)}
 visible.forEach(track=>{
  const row=document.createElement("article");row.className="music-track"+(track.id===currentId?" active":"");
  const art=document.createElement("div");art.className="music-track-art";art.textContent="♫";
  const info=document.createElement("div");info.className="music-track-info";const title=document.createElement("strong");title.textContent=track.title;const artist=document.createElement("small");artist.textContent=track.artist+" · "+fmt(track.duration||0);info.append(title,artist);
  const actions=document.createElement("div");actions.className="music-track-actions";
  const play=document.createElement("button");play.type="button";play.className="secondary";play.textContent=track.id===currentId&&!audio.paused?"Ⅱ":"▶";play.setAttribute("aria-label","Abspielen: "+track.title);play.addEventListener("click",()=>track.id===currentId?togglePlayback():selectAndPlay(track.id));
  const add=document.createElement("button");add.type="button";add.className="secondary";add.textContent="＋";add.title="Zur ausgewählten Playlist hinzufügen";add.disabled=playlists.length===0;add.addEventListener("click",async()=>{const p=playlists.find(x=>x.id===$("musicAddTargetSelect").value);if(!p)return;if(!p.trackIds.includes(track.id)){p.trackIds.push(track.id);await putPlaylist(p);setStatus("Zu „"+p.name+"“ hinzugefügt.");renderPlaylists();renderTracks()}});
  const remove=document.createElement("button");remove.type="button";remove.className="secondary music-delete";remove.textContent="×";remove.title="Titel löschen";remove.setAttribute("aria-label","Titel löschen: "+track.title);remove.addEventListener("click",()=>removeTrack(track.id));
  actions.append(play,add,remove);row.append(art,info,actions);list.append(row);
 });
 $("musicLoadMore").hidden=allVisible.length<=visibleLimit;
 renderQueue();renderPlayback();
}
async function refresh(){[tracks,playlists]=await Promise.all([getTracks(),getPlaylists()]);tracks.sort((a,b)=>(b.addedAt||0)-(a.addedAt||0));renderPlaylists();renderTracks()}
async function importFiles(files){
 const accepted=[...files].filter(f=>f.type.startsWith("audio/")||/\.(mp3|m4a|aac|ogg|wav|flac)$/i.test(f.name));
 if(!accepted.length){setStatus("Keine unterstützte Audiodatei ausgewählt.");return}
 let count=0;
 for(const file of accepted){
  try{const meta=parseName(file.name),track={id:uid(),title:meta.title,artist:meta.artist,album:"",duration:0,size:file.size,type:file.type||"application/octet-stream",addedAt:Date.now()};await putTrackWithAudio(track,file);count++}
  catch(error){setStatus(error?.name==="QuotaExceededError"?"Speicherplatz reicht nicht aus. Lösche nicht benötigte Titel oder wähle kleinere Dateien.":"Import fehlgeschlagen: "+(error.message||"Unbekannter Fehler"));break}
 }
 visibleLimit=Math.max(visibleLimit,50);await refresh();
 if(count)setStatus(count+" Titel lokal importiert. Die Dateien verlassen dieses Gerät nicht.");
 $("musicImport").value="";
}
async function selectAndPlay(id){
 const track=tracks.find(t=>t.id===id);if(!track)return;
 let stored;try{stored=await getAudio(id)}catch(error){setStatus("Audiodatei konnte nicht geladen werden: "+(error.message||""));return}
 if(!stored?.blob){setStatus("Die Audiodatei fehlt im lokalen Speicher. Bitte importiere sie erneut.");return}
 if(currentUrl){audio.pause();audio.removeAttribute("src");URL.revokeObjectURL(currentUrl);currentUrl=null}
 remoteMode=false;remoteTrack=null;remoteQueue=[];remoteIndex=-1;remoteStreamFallback=false;
 currentId=id;currentUrl=URL.createObjectURL(stored.blob);audio.src=currentUrl;audio.load();
 try{await audio.play()}catch(error){setStatus("Wiedergabe konnte nicht starten. Tippe erneut auf Play. ("+(error.message||"")+")")}
 renderTracks();
}
async function selectAndPlayAudius(track,index,queue=audiusResults){
 if(!track?.id)return;
 if(currentUrl){audio.pause();audio.removeAttribute("src");URL.revokeObjectURL(currentUrl);currentUrl=null}
 currentId=null;remoteMode=true;remoteTrack=track;remoteQueue=queue.slice();remoteIndex=Math.max(0,index);remoteStreamFallback=false;
 audio.src=getAudiusStreamUrl(track.id,0);audio.load();
 setStatus("„"+track.title+"“ wird über Audius geladen.");
 try{await audio.play()}catch(error){setStatus("Audius-Wiedergabe konnte nicht starten. Prüfe deine Internetverbindung oder versuche einen anderen Titel.")}
 renderPlayback();renderQueue();
}
function playRemoteQueueIndex(index){
 const track=remoteQueue[index];if(!track)return;
 remoteIndex=index;remoteTrack=track;remoteStreamFallback=false;audio.src=getAudiusStreamUrl(track.id,0);audio.load();audio.play().catch(()=>setStatus("Dieser Audius-Stream ist gerade nicht verfügbar."));renderPlayback();renderQueue();
}
async function playCurrent(){if(!currentTrack()){const first=visibleTracks()[0];if(first){await selectAndPlay(first.id);return}}try{await audio.play()}catch(error){setStatus("Wiedergabe nicht möglich: "+(error.message||""))}renderPlayback()}
function togglePlayback(){if(audio.paused)playCurrent();else audio.pause()}
function stepTrack(direction){
 if(remoteMode){
  if(!remoteQueue.length)return;
  if(repeatMode==="one"&&direction>0){audio.currentTime=0;playCurrent();return}
  if(shuffle&&direction>0&&remoteQueue.length>1){const choices=remoteQueue.map((_,i)=>i).filter(i=>i!==remoteIndex);playRemoteQueueIndex(choices[Math.floor(Math.random()*choices.length)]);return}
  let next=remoteIndex+direction;
  if(next>=remoteQueue.length){if(repeatMode!=="all")return;next=0}
  if(next<0){if(repeatMode!=="all")return;next=remoteQueue.length-1}
  playRemoteQueueIndex(next);return;
 }
 const list=visibleTracks();if(!list.length)return;const ids=list.map(t=>t.id),index=ids.indexOf(currentId);
 if(repeatMode==="one"&&direction>0){audio.currentTime=0;playCurrent();return}
 if(shuffle&&direction>0){const choices=ids.filter(id=>id!==currentId);if(choices.length){selectAndPlay(choices[Math.floor(Math.random()*choices.length)]);return}}
 let next=index<0?(direction>0?0:ids.length-1):index+direction;
 if(next>=ids.length){if(repeatMode!=="all")return;next=0}if(next<0){if(repeatMode!=="all")return;next=ids.length-1}
 selectAndPlay(ids[next]);
}
async function removeTrack(id){
 const track=tracks.find(t=>t.id===id);if(!track)return;
 if(currentId===id){audio.pause();audio.removeAttribute("src");if(currentUrl)URL.revokeObjectURL(currentUrl);currentUrl=null;currentId=null}
 await deleteTrackAndAudio(id);for(const p of playlists){p.trackIds=p.trackIds.filter(x=>x!==id);await putPlaylist(p)}
 await refresh();setStatus("„"+track.title+"“ wurde aus deiner lokalen Bibliothek entfernt.");
}
function toggleExpanded(force){const expanded=typeof force==="boolean"?force:$("musicPlayerExpanded").hidden;$("musicPlayerExpanded").hidden=!expanded;if(expanded)$("musicPlayerExpanded").scrollIntoView({behavior:"smooth",block:"nearest"})}
function renderAudiusResults(){
 const box=$("audiusResults");box.replaceChildren();
 if(!audiusResults.length){const empty=document.createElement("p");empty.className="empty";empty.textContent="Keine abspielbaren Audius-Titel gefunden. Versuche einen anderen Suchbegriff.";box.append(empty);$("audiusLoadMore").hidden=true;return}
 audiusResults.forEach((track,index)=>{
  const row=document.createElement("article");row.className="music-track audius-track";
  const art=document.createElement("div");art.className="music-track-art";art.textContent="♫";
  if(track.artworkUrl){art.style.backgroundImage='url("'+track.artworkUrl.replace(/["\\\\]/g,"")+'")';art.style.backgroundSize="cover";art.style.backgroundPosition="center";art.textContent=""}
  const info=document.createElement("div");info.className="music-track-info";
  const title=document.createElement("strong");title.textContent=track.title;
  const artist=document.createElement("small");artist.textContent=track.artist+" · "+fmt(track.duration)+(track.genre?" · "+track.genre:"");
  info.append(title,artist);
  const actions=document.createElement("div");actions.className="music-track-actions";
  const play=document.createElement("button");play.type="button";play.className="primary";play.textContent="▶";play.setAttribute("aria-label","Audius abspielen: "+track.title);play.addEventListener("click",()=>selectAndPlayAudius(track,index));
  actions.append(play);
  if(track.permalinkUrl){const link=document.createElement("a");link.className="secondary audius-open";link.href=track.permalinkUrl;link.target="_blank";link.rel="noopener noreferrer";link.textContent="↗";link.title="Auf Audius öffnen";link.setAttribute("aria-label","Auf Audius öffnen: "+track.title);actions.append(link)}
  row.append(art,info,actions);box.append(row);
 });
 $("audiusLoadMore").hidden=!audiusHasMore;
}
async function loadAudiusSearch(query,append=false){
 const clean=String(query||"").trim();if(!clean)return;
 if(!append){audiusQuery=clean;audiusOffset=0;audiusResults=[];audiusHasMore=false}
 $("audiusStatus").textContent="Suche auf Audius läuft …";
 $("audiusSearchButton").disabled=true;
 try{
  const result=await searchAudiusTracks(clean,{offset:append?audiusOffset:0,limit:30});
  audiusResults=append?audiusResults.concat(result.tracks):result.tracks;audiusOffset=(append?audiusOffset:0)+30;audiusHasMore=result.hasMore;
  renderAudiusResults();
  $("audiusStatus").textContent=audiusResults.length+" abspielbare Treffer geladen. Der Audius-Katalog ist nicht identisch mit Spotify.";
 }catch(error){if(!append)audiusResults=[];renderAudiusResults();$("audiusStatus").textContent=error.message||"Audius-Suche fehlgeschlagen."}
 finally{$("audiusSearchButton").disabled=false}
}
async function loadAudiusTrending(append=false){
 if(!append){audiusOffset=0;audiusResults=[];audiusHasMore=false}
 $("audiusStatus").textContent="Beliebte Audius-Tracks werden geladen …";
 try{
  const result=await getTrendingAudiusTracks({offset:append?audiusOffset:0,limit:30,time:"week"});
  audiusResults=append?audiusResults.concat(result.tracks):result.tracks;audiusOffset=(append?audiusOffset:0)+30;audiusHasMore=result.hasMore;audiusTrendingLoaded=true;
  renderAudiusResults();$("audiusStatus").textContent=audiusResults.length+" beliebte Tracks der letzten Woche geladen.";
 }catch(error){$("audiusStatus").textContent=error.message||"Audius-Trends konnten nicht geladen werden."}
}
function bindEvents(){
 $("audiusSearchForm").addEventListener("submit",e=>{e.preventDefault();loadAudiusSearch($("audiusSearchInput").value)});
 $("audiusTrendingButton").addEventListener("click",()=>loadAudiusTrending());
 $("audiusKeySaveButton").addEventListener("click",()=>{$("audiusStatus").textContent=saveAudiusApiKey($("audiusApiKey").value)?"Audius API-Key wurde nur in diesem Browser gespeichert.":"Der API-Key konnte in diesem Browser nicht gespeichert werden."; $("audiusApiKey").value="";});
 $("audiusLoadMore").addEventListener("click",()=>audiusQuery?loadAudiusSearch(audiusQuery,true):loadAudiusTrending(true));
 $("musicImportButton").addEventListener("click",()=>$("musicImport").click());$("musicImport").addEventListener("change",e=>importFiles(e.target.files||[]));
 $("musicPlaylistSelect").addEventListener("change",e=>{selectedPlaylist=e.target.value;renderTracks()});
 $("musicAddTargetSelect").addEventListener("change",()=>{});
 $("musicSearch").addEventListener("input",()=>{visibleLimit=50;renderTracks()});$("musicSort").addEventListener("change",renderTracks);
 $("musicLoadMore").addEventListener("click",()=>{visibleLimit+=50;renderTracks()});
 $("musicCreatePlaylist").addEventListener("click",async()=>{const name=$("musicPlaylistName").value.trim();if(!name){$("musicPlaylistName").focus();return}if(playlists.some(p=>p.name.toLocaleLowerCase("de")===name.toLocaleLowerCase("de"))){setStatus("Diese Playlist gibt es bereits.");return}const p={id:uid(),name,trackIds:[]};await putPlaylist(p);$("musicPlaylistName").value="";selectedPlaylist=p.id;await refresh();setStatus("Playlist „"+name+"“ erstellt. Wähle Alle Titel und füge Songs hinzu.")});
 $("musicDeletePlaylist").addEventListener("click",async()=>{if(selectedPlaylist==="all")return;const p=playlists.find(x=>x.id===selectedPlaylist);if(!p)return;await deletePlaylist(p.id);selectedPlaylist="all";await refresh();setStatus("Playlist gelöscht. Deine Audiodateien bleiben erhalten.")});
 $("musicPlay").addEventListener("click",togglePlayback);$("musicMiniPlay").addEventListener("click",togglePlayback);
 $("musicPrev").addEventListener("click",()=>stepTrack(-1));$("musicNext").addEventListener("click",()=>stepTrack(1));
 $("musicShuffle").addEventListener("click",()=>{shuffle=!shuffle;renderPlayback()});$("musicRepeat").addEventListener("click",()=>{repeatMode=repeatMode==="off"?"all":repeatMode==="all"?"one":"off";renderPlayback()});
 $("musicSeek").addEventListener("input",()=>{isSeeking=true;if(audio.duration)$("musicCurrentTime").textContent=fmt(Number($("musicSeek").value)/1000*audio.duration)});
 $("musicSeek").addEventListener("change",()=>{if(audio.duration)audio.currentTime=Number($("musicSeek").value)/1000*audio.duration;isSeeking=false;renderPlayback()});
 $("musicVolume").value=String(audio.volume);$("musicVolume").addEventListener("input",e=>{audio.volume=Number(e.target.value);localStorage.setItem("maxgym_music_volume",String(audio.volume))});
 $("musicMiniExpand").addEventListener("click",()=>{document.querySelector('[data-view="music"]').click();toggleExpanded(true)});$("musicExpandClose").addEventListener("click",()=>toggleExpanded(false));
}
audio.addEventListener("play",()=>{renderPlayback();renderTracks()});audio.addEventListener("pause",()=>{renderPlayback();renderTracks()});audio.addEventListener("timeupdate",renderPlayback);
audio.addEventListener("loadedmetadata",async()=>{const t=currentTrack();if(!remoteMode&&currentId&&t&&Number.isFinite(audio.duration)){t.duration=audio.duration;await putTrack(t);renderTracks()}else renderPlayback()});
audio.addEventListener("error",()=>{if(remoteMode&&!remoteStreamFallback&&remoteTrack){remoteStreamFallback=true;audio.src=getAudiusStreamUrl(remoteTrack.id,1);audio.load();audio.play().catch(()=>setStatus("Audius kann diesen Titel gerade nicht streamen."))}else if(remoteMode)setStatus("Audius-Stream nicht verfügbar. Versuche einen anderen Titel.")});
audio.addEventListener("ended",()=>{if(repeatMode==="one"){audio.currentTime=0;playCurrent()}else stepTrack(1)});
async function init(){
 bindEvents();
 const musicNav=document.querySelector('[data-view="music"]');
 musicNav?.addEventListener("click",()=>{if(!audiusTrendingLoaded&&!audiusResults.length)loadAudiusTrending()});
 if(!("indexedDB"in window)){$("musicImportButton").disabled=true;setStatus("Lokale Musikbibliothek benötigt IndexedDB. Audius-Suche kann weiterhin genutzt werden.");renderPlayback();return}
 try{await refresh();renderPlayback()}catch(error){setStatus("Musikspeicher konnte nicht geöffnet werden: "+(error.message||""))}
}
init();
