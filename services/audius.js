const API_BASES=["https://api.audius.co/v1","https://discoveryprovider.audius.co/v1"];
const API_KEY_KEY="maxgym_audius_api_key";

function apiHeaders(){
 const headers={Accept:"application/json"};
 try{const key=localStorage.getItem(API_KEY_KEY);if(key)headers["x-api-key"]=key}catch{}
 return headers;
}

async function request(path){
 let lastError=null;
 for(const base of API_BASES){
  try{
   const response=await fetch(base+path,{headers:apiHeaders(),credentials:"omit"});
   if(!response.ok){
    const message=response.status===429?"Audius begrenzt gerade die Suchanfragen. Bitte warte kurz.":"Audius antwortet mit HTTP "+response.status+".";
    lastError=new Error(message);
    if(response.status===429)break;
    continue;
   }
   const payload=await response.json();
   if(payload?.data===undefined)throw new Error("Audius hat eine unerwartete Antwort geliefert.");
   return payload.data;
  }catch(error){lastError=error}
 }
 throw lastError||new Error("Audius ist gerade nicht erreichbar.");
}

export function normalizeAudiusTrack(raw){
 if(!raw||raw.id===undefined||raw.id===null)return null;
 const streamable=raw.is_streamable??raw.isStreamable;
 if(streamable===false||streamable==="false"||streamable===0)return null;
 const user=raw.user||raw.artist||{};
 const artwork=raw.artwork||raw.cover_art||{};
 const artworkUrl=artwork._480x480||artwork["480x480"]||artwork._1000x1000||artwork["1000x1000"]||artwork._150x150||artwork["150x150"]||"";
 const permalink=raw.permalink||raw.permalink_url||"";
 return {
  id:String(raw.id),
  title:String(raw.title||"Unbekannter Titel"),
  artist:String(user.name||user.handle||raw.artist_name||"Unbekannter Künstler"),
  duration:Number(raw.duration)||0,
  genre:String(raw.genre||""),
  artworkUrl:typeof artworkUrl==="string"&&artworkUrl.startsWith("https://")?artworkUrl:"",
  permalinkUrl:typeof permalink==="string"?(permalink.startsWith("https://")?permalink:permalink.startsWith("/")?"https://audius.co"+permalink:""):"",
  source:"Audius"
 };
}

function normalizeList(data){return (Array.isArray(data)?data:[]).map(normalizeAudiusTrack).filter(Boolean)}

export async function searchAudiusTracks(query,{offset=0,limit=30,sortMethod="relevant"}={}){
 const params=new URLSearchParams({query:String(query||"").trim(),offset:String(Math.max(0,offset)),limit:String(Math.min(50,Math.max(1,limit))),sort_method:sortMethod});
 return normalizeList(await request("/tracks/search?"+params.toString()));
}

export async function getTrendingAudiusTracks({offset=0,limit=30,time="week"}={}){
 const params=new URLSearchParams({offset:String(Math.max(0,offset)),limit:String(Math.min(50,Math.max(1,limit))),time});
 return normalizeList(await request("/tracks/trending?"+params.toString()));
}

export function getAudiusStreamUrl(trackId,providerIndex=0){
 const base=API_BASES[Math.min(API_BASES.length-1,Math.max(0,providerIndex))];
 return base+"/tracks/"+encodeURIComponent(String(trackId))+"/stream?app_name=MaxGYM";
}
