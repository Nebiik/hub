import{initializeApp}from"https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import{getAuth,onAuthStateChanged,signInWithEmailAndPassword,signOut}from"https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import{getFirestore,initializeFirestore,persistentLocalCache,persistentMultipleTabManager,collection,doc,setDoc,deleteDoc,onSnapshot,getDocs,getDoc}from"https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import{ymd,dn,occ,hols,tokHash}from"./lib.js";
export{ymd,dn,occ,hols};
// Databáze si pamatuje data i bez signálu (nákupní seznam jde otevřít v obchodě); když to prohlížeč neumí, jede se bez paměti
const mkFs=a=>{try{return initializeFirestore(a,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})})}catch(e){return getFirestore(a)}};
export const VAPID="BDZ_zhy3-gS-bydMgK-ZlcZnxMshIRYf_ppEKbqQGTKwOQ115TY1qQILS2fmgYy9W6iN7ZR8rPU4bZFFvkiVvRk";
export const app=initializeApp({apiKey:"AIzaSyC2SgxfHJMHtb-C4A2QTjwXaNQ1EiFRIj0",authDomain:"hubnebik.firebaseapp.com",projectId:"hubnebik",storageBucket:"hubnebik.firebasestorage.app",messagingSenderId:"469840567753",appId:"1:469840567753:web:5ca65b5c8d00fd952a9c18"}),fs=mkFs(app);
const R=document.documentElement;
try{const t=localStorage.getItem("hubtheme");if(t)R.dataset.theme=t}catch(e){}
const dk=()=>R.dataset.theme?R.dataset.theme==="dark":matchMedia("(prefers-color-scheme:dark)").matches,tb=document.createElement("button"),sh=()=>tb.textContent=dk()?"☀️":"🌙";
tb.style.cssText="position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:100;width:44px;height:44px;border-radius:50%;border:1px solid var(--br);background:var(--card);color:var(--tx);font-size:20px;cursor:pointer";
tb.setAttribute("aria-label","Přepnout světlý a tmavý režim");
tb.onclick=()=>{const t=dk()?"light":"dark";R.dataset.theme=t;try{localStorage.setItem("hubtheme",t)}catch(e){}sh()};
sh();document.body.append(tb);
export function msg(t){const m=document.getElementById("msg");if(!m)return;m.textContent=t;clearTimeout(msg.t);msg.t=setTimeout(()=>m.textContent="",8000)}
const g=i=>document.getElementById(i),auth=getAuth(),ov=document.createElement("div");
ov.style.cssText="position:fixed;inset:0;z-index:99;background:var(--bg);display:flex;align-items:center;justify-content:center;padding:16px";
ov.innerHTML='<form id="lf" style="visibility:hidden;width:100%;max-width:320px;margin:0"><h1 style="margin:0 0 4px">HUB</h1><input id="le" type="email" placeholder="E-mail" required autocomplete="username"><input id="lp" type="password" placeholder="Heslo" required autocomplete="current-password"><button class="add" type="submit">Přihlásit</button><div id="lm" style="color:var(--red);font-size:14px"></div></form>';
document.body.append(ov);
g("lf").onsubmit=e=>{e.preventDefault();signInWithEmailAndPassword(auth,g("le").value,g("lp").value).catch(()=>g("lm").textContent="Přihlášení se nepovedlo. Zkontroluj e-mail a heslo.")};
const authed=new Promise(res=>onAuthStateChanged(auth,u=>{if(u){ov.remove();res(u)}else{if(!ov.isConnected)document.body.append(ov);g("lf").style.visibility="visible"}}));
export const logout=()=>signOut(auth);
export async function dump(){const u=await authed,g=async(...p)=>(await getDocs(collection(fs,...p))).docs.map(d=>({id:d.id,...d.data()}));
return{app:"HUB",vytvoreno:new Date().toISOString(),sdilene:{events:await g("spaces","main","events"),tasks:await g("spaces","main","tasks"),shop:await g("spaces","main","shop"),series:await g("spaces","main","series")},soukrome:{fin:await g("users",u.uid,"fin"),findep:await g("users",u.uid,"findep")}}}
export const me=authed.then(u=>u.uid);
export const GH={owner:"Nebiik",repo:"hub"};
let ghT=null;
export async function ghDispatch(wf,inputs){try{await authed;if(!ghT){const s=await getDoc(doc(fs,"spaces","main","meta","ghtoken"));ghT=s.exists()?(s.data().t||""):""}
if(!ghT)return"Chybí GitHub token (Úvodní stránka, Upozornění, Okamžitá upozornění).";
const r=await fetch("https://api.github.com/repos/"+GH.owner+"/"+GH.repo+"/actions/workflows/"+wf+"/dispatches",{method:"POST",headers:{Authorization:"Bearer "+ghT,Accept:"application/vnd.github+json","Content-Type":"application/json"},body:JSON.stringify({ref:"main",inputs})});
if(r.status===204)return"";
return"GitHub odpověděl "+r.status+([401,403,404].includes(r.status)?" (zkontroluj token a jeho oprávnění Actions: Read and write pro repozitář hub)":"")+"."}
catch(e){return"Spojení s GitHubem se nepovedlo: "+(e&&e.message?e.message:e)}}
export async function whoami(){const u=await authed;let who="";try{const s=await getDoc(doc(fs,"users",u.uid,"settings","notif"));if(s.exists())who=s.data().who||""}catch(e){}return{uid:u.uid,who}}
export const pushIsOn=()=>{try{return !!localStorage.getItem("pushTok")&&Notification.permission==="granted"}catch(e){return false}};
export async function pushOn(){
if(!("Notification"in window)||!("serviceWorker"in navigator))throw new Error("Tady upozornění nejdou zapnout. Na iPhonu otevři HUB z ikony na ploše.");
if(!VAPID||VAPID.startsWith("VLOŽ"))throw new Error("Chybí klíč pro upozornění (VAPID).");
if(await Notification.requestPermission()!=="granted")throw new Error("Upozornění nejsou povolená v nastavení telefonu.");
const{getMessaging,getToken}=await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js");
const reg=await navigator.serviceWorker.ready,t=await getToken(getMessaging(app),{vapidKey:VAPID,serviceWorkerRegistration:reg});
if(!t)throw new Error("Nepodařilo se získat token.");
await pput("tokens",{id:tokHash(t),token:t,purpose:"all"});localStorage.setItem("pushTok",t)}
export async function pushOff(){const t=localStorage.getItem("pushTok");try{const{getMessaging,deleteToken}=await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js");await deleteToken(getMessaging(app))}catch(e){}
if(t)await pdel("tokens",tokHash(t));localStorage.removeItem("pushTok")}
export const sync=(n,cb)=>authed.then(()=>onSnapshot(collection(fs,"spaces","main",n),s=>cb(s.docs.map(d=>({...d.data(),id:d.id}))),()=>msg("Data se nepodařilo načíst. Zkontroluj přihlášení a pravidla databáze.")));
export const put=(n,o)=>authed.then(()=>{const{id,...b}=o;return setDoc(doc(fs,"spaces","main",n,id),b)}).catch(()=>msg("Uložení se nepovedlo."));
export const del=(n,id)=>authed.then(()=>deleteDoc(doc(fs,"spaces","main",n,id))).catch(()=>msg("Smazání se nepovedlo."));
export const psync=(n,cb)=>authed.then(u=>onSnapshot(collection(fs,"users",u.uid,n),s=>cb(s.docs.map(d=>({...d.data(),id:d.id}))),()=>msg("Data se nepodařilo načíst. Zkontroluj přihlášení a pravidla databáze.")));
export const pput=(n,o)=>authed.then(u=>{const{id,...b}=o;return setDoc(doc(fs,"users",u.uid,n,id),b)}).catch(()=>msg("Uložení se nepovedlo."));
export const pdel=(n,id)=>authed.then(u=>deleteDoc(doc(fs,"users",u.uid,n,id))).catch(()=>msg("Smazání se nepovedlo."));
if("serviceWorker"in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
