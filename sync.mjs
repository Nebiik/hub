import{initializeApp,cert}from"firebase-admin/app";
import{getFirestore}from"firebase-admin/firestore";
import{parseIcs,eventId}from"./lib.js";
const URL_=process.env.GCAL_ICS_URL,SA=process.env.FIREBASE_SERVICE_ACCOUNT;
if(!URL_||!SA){console.error("Chybí tajné proměnné GCAL_ICS_URL nebo FIREBASE_SERVICE_ACCOUNT.");process.exit(1)}
const OWNER="Sabina",SKIP_PRIVATE=true;
const res=await fetch(URL_);
if(!res.ok){console.error("Stažení kalendáře selhalo, stav "+res.status+". Zkontroluj tajnou adresu.");process.exit(1)}
const{items,skipped:sk}=parseIcs(await res.text(),{skipPrivate:SKIP_PRIVATE});
console.log("Načteno událostí: "+items.length+(Object.keys(sk).length?", přeskočeno: "+JSON.stringify(sk):""));
if(!items.length){console.error("Kalendář je prázdný nebo se nepodařilo přečíst, nic nemažu ani nepřepisuji.");process.exit(1)}
initializeApp({credential:cert(JSON.parse(SA))});
const db=getFirestore(),root=db.collection("spaces").doc("main"),col=root.collection("events");
const have=new Map((await col.get()).docs.map(d=>[d.id,d.data()])),bw=db.bulkWriter(),ids=new Set();
let nw=0,up=0;
for(const e of items){const id=eventId(e.uid);ids.add(id);
const f={date:e.date,time:e.time,title:e.title,rep:e.rep,until:e.until,end:e.end,src:"gcal"},x=have.get(id);
if(!x){bw.set(col.doc(id),{...f,type:"other",by:OWNER,col:""});nw++}
else if(Object.keys(f).some(k=>(x[k]||"")!==f[k])){bw.set(col.doc(id),f,{merge:true});up++}}
const managed=[...have].filter(([,x])=>x.src==="gcal"),gone=managed.filter(([id])=>!ids.has(id));
let rm=0;
if(gone.length>Math.max(10,managed.length*0.5))console.warn("Mazání přeskočeno: chybí podezřele mnoho událostí ("+gone.length+" z "+managed.length+").");
else{gone.forEach(([id])=>bw.delete(col.doc(id)));rm=gone.length}
bw.set(root.collection("meta").doc("gcal"),{at:new Date().toISOString(),n:items.length,added:nw,updated:up,removed:rm});
await bw.close();
console.log("Hotovo: nových "+nw+", změněných "+up+", odstraněných "+rm+".");
