const $=s=>document.querySelector(s),items=[],flags={};
const names=new Intl.DisplayNames(['it'],{type:'region'});
const codes="AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GL GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PF PG PH PK PL PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW".split(' ');
const options='<option value="">Nessuna bandiera</option>'+codes.map(c=>[names.of(c),c]).sort((a,b)=>a[0].localeCompare(b[0])).map(([n,c])=>`<option value="${c}">${n}</option>`).join('');

// legge latitudine e longitudine dall'EXIF di un JPEG
async function gps(file){
 try{
  const v=new DataView(await file.slice(0,262144).arrayBuffer());
  if(v.getUint16(0)!==0xFFD8)return;
  let p=2;
  while(p<v.byteLength-10){
   const m=v.getUint16(p),len=v.getUint16(p+2);
   if(m===0xFFE1&&v.getUint32(p+4)===0x45786966){
    const t=p+10,le=v.getUint16(t)===0x4949,u16=o=>v.getUint16(t+o,le),u32=o=>v.getUint32(t+o,le);
    const ifd=o=>{const r={};for(let i=0,n=u16(o);i<n;i++){const e=o+2+i*12;r[u16(e)]=e+8}return r};
    const root=ifd(u32(4));if(!root[0x8825])return;
    const g=ifd(u32(root[0x8825]));if(!g[2]||!g[4])return;
    const deg=e=>{const o=u32(e);return [0,1,2].reduce((s,i)=>s+u32(o+i*8)/u32(o+i*8+4)/60**i,0)};
    const ref=e=>String.fromCharCode(v.getUint8(t+e));
    const lat=deg(g[2])*(ref(g[1])==='S'?-1:1),lon=deg(g[4])*(ref(g[3])==='W'?-1:1);
    return isFinite(lat+lon)&&(lat||lon)?{lat,lon}:'blank';
   }
   if((m&0xFF00)!==0xFF00)return;
   p+=2+len;
  }
 }catch(e){}
}
// OpenStreetMap: al massimo una richiesta al secondo
let queue=Promise.resolve();
const wait=()=>new Promise(ok=>setTimeout(ok,1100));
function place({lat,lon}){
 const ask=async lang=>{
  const j=await(await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=${lang}&lat=${lat}&lon=${lon}`)).json();
  const a=j.address||{};
  return {city:a.city||a.town||a.village||a.municipality||a.county||'',cc:(a.country_code||'').toUpperCase()};
 };
 const latin=n=>!/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(n);
 const r=queue.then(async()=>{
  const res=await ask('it');
  if(latin(res.city))return res;
  // solo per nomi in altri alfabeti: seconda richiesta in inglese
  await wait();
  const en=await ask('en,ja-Latn,ko-Latn,zh-Latn');
  return {city:latin(en.city)?en.city:'',cc:res.cc};
 });
 queue=r.catch(()=>{}).then(wait);
 return r;
}
function flag(cc){
 return flags[cc]??=new Promise(ok=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>ok(i);i.onerror=()=>{delete flags[cc];ok(null)};i.src=`https://flagcdn.com/w320/${cc.toLowerCase()}.png`});
}
async function draw(it){
 const n=it.n=(it.n||0)+1,f=it.cc?await flag(it.cc):null;
 if(n!==it.n)return;
 const c=it.canvas,x=c.getContext('2d'),W=c.width,H=c.height;
 x.drawImage(it.img,0,0,W,H);
 const text=it.city.trim();if(!text&&!f)return;
 let s=Math.min(W,H)*$('#size').value/100;
 const measure=()=>{x.font=`600 ${s}px Georgia,serif`;const gap=s*.3,pw=x.measureText('📍').width,tw=text?x.measureText(text).width+gap:0,fw=f?s*f.width/f.height:0;return{gap,pw,tw,fw,w:s*.8+pw+tw+(f?gap+fw:0)}};
 let m=measure();if(m.w>W*.94){s*=W*.94/m.w;m=measure()}
 const h=s*1.7,g=s*.6,pos=$('#pos').value,px=pos[1]==='l'?g:W-m.w-g,py=pos[0]==='t'?g:H-h-g;
 x.fillStyle='rgba(0,0,0,.55)';x.fillRect(px,py,m.w,h);
 x.fillStyle='#fff';x.textBaseline='middle';
 let cx=px+s*.4;
 x.fillText('📍',cx,py+h/2);cx+=m.pw;
 if(text){x.fillText(text,cx+m.gap,py+h/2);cx+=m.tw}
 if(f)x.drawImage(f,cx+m.gap,py+(h-s)/2,m.fw,s);
}
async function add(file){
 const img=new Image(),url=URL.createObjectURL(file),el=document.createElement('section');
 el.className='ph';$('#list').append(el);
 try{img.src=url;await img.decode()}catch{el.textContent=`${file.name}: formato non supportato. Usa JPEG, PNG o WebP.`;return}
 finally{URL.revokeObjectURL(url)}
 const k=Math.min(1,6000/Math.max(img.width,img.height)),canvas=document.createElement('canvas');
 canvas.width=img.width*k;canvas.height=img.height*k;
 // copia ridotta in memoria, per non esaurirla con molte foto
 el.append(canvas);
 el.insertAdjacentHTML('beforeend',`<input placeholder="Città" aria-label="Città"><select aria-label="Paese">${options}</select><small></small><button>Scarica</button>`);
 const it={img,canvas,city:'',cc:'',name:file.name.replace(/\.\w+$/,'')+'_luogo.jpg'};items.push(it);
 const [city,sel,note]=['input','select','small'].map(s=>el.querySelector(s));
 city.oninput=()=>{it.city=city.value;draw(it)};sel.onchange=()=>{it.cc=sel.value;draw(it)};
 el.querySelector('button').onclick=()=>save(it);
 draw(it);
 const pos=await gps(file);
 if(pos==='blank'){note.textContent='Android ha cancellato la posizione da questa copia. Metti la foto in uno ZIP e carica lo ZIP, oppure usa “Scegli dai file” entrando in Memoria interna > DCIM > Camera.';return}
 if(!pos){note.textContent='Questo file non contiene coordinate GPS (controlla i tag di posizione nella fotocamera). Scrivi città e paese.';return}
 note.textContent='Cerco la città…';
 try{const r=await place(pos);
  if(!city.value){city.value=it.city=r.city}
  if(!sel.value){sel.value=r.cc;it.cc=sel.value}
  note.textContent='Luogo letto dal GPS (dati © OpenStreetMap).';draw(it);
 }catch{note.textContent='Ricerca non riuscita: scrivi città e paese.'}
}
async function save(it){
 await draw(it);
 const b=await new Promise(ok=>it.canvas.toBlob(ok,'image/jpeg',.92));
 if(!b)return alert('Foto troppo grande per questo dispositivo.');
 const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=it.name;a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
// estrae le foto da uno ZIP: Android non tocca il GPS dentro un archivio
async function unzip(file){
 const v=new DataView(await file.arrayBuffer()),out=[];
 let e=v.byteLength-22;while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;
 if(e<0)throw Error('zip');
 let p=v.getUint32(e+16,true);
 for(let i=v.getUint16(e+10,true);i>0;i--){
  const method=v.getUint16(p+10,true),size=v.getUint32(p+20,true),n=v.getUint16(p+28,true),local=v.getUint32(p+42,true);
  const name=new TextDecoder().decode(new Uint8Array(v.buffer,p+46,n)).split('/').pop();
  p+=46+n+v.getUint16(p+30,true)+v.getUint16(p+32,true);
  if(!/\.(jpe?g|png|webp)$/i.test(name)||name.startsWith('._'))continue;
  const start=local+30+v.getUint16(local+26,true)+v.getUint16(local+28,true);
  let data=new Blob([new Uint8Array(v.buffer,start,size)]);
  if(method===8)data=await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
  else if(method!==0)continue;
  out.push(new File([data],name));
 }
 return out;
}
async function load(files){
 for(const f of files){
  if(!/\.zip$/i.test(f.name)){await add(f);continue}
  try{const inside=await unzip(f);if(!inside.length)alert('Nello ZIP non ci sono foto.');for(const x of inside)await add(x)}
  catch{alert('Non riesco ad aprire questo ZIP (se ha una password, rifallo senza).')}
 }
}
for(const id of['#f1','#f2'])$(id).onchange=e=>{const files=[...e.target.files];e.target.value='';load(files)};
// il selettore di file di sistema conserva il GPS più spesso di quello delle foto
$('#f2').onclick=async e=>{
 if(!window.showOpenFilePicker)return;
 e.preventDefault();
 try{const h=await showOpenFilePicker({multiple:true});load(await Promise.all(h.map(x=>x.getFile())))}catch{}
};
$('#pos').onchange=$('#size').oninput=()=>items.forEach(draw);
$('#all').onclick=async()=>{for(const it of items){await save(it);await new Promise(ok=>setTimeout(ok,600))}};
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');

// dentro l'app Android: foto scelte e salvate dal codice nativo
if(window.Android){
 for(const id of['#f1','#f2'])$(id).onclick=e=>{e.preventDefault();Android.pick()};
 $('#f1').parentElement.hidden=true;
 $('#f2').parentElement.firstChild.textContent='Scegli foto o ZIP';
 document.querySelector('main>small').hidden=true;
 window.fromAndroid=async list=>load(await Promise.all(list.map(async([url,name])=>new File([await(await fetch(url)).blob()],name))));
 save=async it=>{await draw(it);Android.save(it.canvas.toDataURL('image/jpeg',.92).split(',')[1],it.name)};
}
