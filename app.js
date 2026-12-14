const $=s=>document.getElementById(s),sum=a=>a.reduce((a,b)=>a+b,0),mean=a=>sum(a)/a.length;
const q=(a,p)=>{let b=[...a].sort((a,b)=>a-b);const x=(b.length-1)*p;return b[Math.floor(x)]+(b[Math.ceil(x)]-b[Math.floor(x)])*(x%1)};
const median=a=>q(a,.5),cash=(n,d=0)=>n.toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:d,maximumFractionDigits:d}),short=n=>n>=1e6?'$'+(n/1e6).toFixed(2)+'M':n>=1000?'$'+(n/1e3).toFixed(1)+'k':cash(n,2);
const dt=(s,clock=true)=>new Date(s*1000).toISOString().slice(0,clock?16:10).replace('T',' ');
const signed=(n,d=1)=>(n>0?'+':'')+n.toFixed(d);
let rows=typeof snapshot==='undefined'?[]:snapshot,busy=false;
const dateText=()=>'Through '+dt(rows.at(-1)[0])+' UTC';
function download(name,txt,type='text/plain'){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function showSources(){
 $('sourceText').innerHTML='<h2>Data & method</h2><p>'+dateText()+'. 840 consecutive hourly observations. All times are UTC unless you change the clock.</p><p><a href="'+priceURL+'" target="_blank" rel="noreferrer">CoinGecko · SOL market chart</a></p>'+pools.slice(0,feedCount).map(([n,a],i)=>'<p><a href="'+urlFor(i)+'" target="_blank" rel="noreferrer">'+n+' · SOL/USDC hourly candles</a><br><code>'+a+'</code></p>').join('')+'<p>Each CoinGecko observation is paired with the preceding closed pool hour. We exclude the partial hour. USD pool volume measures activity, not available liquidity. Sources can differ in timing and pricing methodology.</p>'+method;
 $('sources').showModal()
}
async function update(){
 if(busy)return;busy=true;$('refresh').disabled=true;$('when').textContent='Checking both sources…';
 try{
 const json=async url=>{const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(16000)});if(!res.ok)throw Error('API '+res.status);return res.json()};
 const [cg,...ps]=await Promise.all([priceURL,...Array.from({length:feedCount},(_,i)=>urlFor(i))].map(json));
 const next=joinData(cg,ps);
 if(next.at(-1)[0]<rows.at(-1)[0]||Date.now()/1000-next.at(-1)[0]>7500)throw Error('Delayed data');
 rows=next;$('when').textContent='Checked · '+dateText();render(true)
 }catch(err){$('when').textContent='Refresh unavailable · '+dateText();if(typeof missed==='function')missed()}
 finally{busy=false;$('refresh').disabled=false}
}
function init(){
 $('when').textContent='Saved · '+dateText();$('refresh').onclick=update;$('method').onclick=showSources;$('close').onclick=()=>$('sources').close();render()
}



// Deterministic Isolation Forest. Fit only on the prior 240 complete hours.
function forest(history){
 let seed=9117;
 const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 const c=n=>n<2?0:n===2?1:2*(Math.log(n-1)+0.5772156649)-2*(n-1)/n;
 function grow(a,d){
  if(d===7||a.length<2)return d+c(a.length);
  const k=Math.floor(rng()*a[0].length),v=a.map(r=>r[k]),l=Math.min(...v),h=Math.max(...v);
  if(l===h)return d+c(a.length);
  const p=l+rng()*(h-l);
  return [k,p,grow(a.filter(r=>r[k]<=p),d+1),grow(a.filter(r=>r[k]>p),d+1)]
 }
 const trees=Array.from({length:64},()=>{
  const pool=history.slice();
  for(let j=0;j<128;j++){let i=j+Math.floor(rng()*(pool.length-j));[pool[j],pool[i]]=[pool[i],pool[j]]}
  return grow(pool.slice(0,128),0)
 });
 return x=>Math.pow(2,-trees.reduce((s,t)=>{while(typeof t!=='number')t=t[x[t[0]]<=t[1]?2:3];return s+t},0)/64/c(128))
}
function inspect(rows){
 const obs=rows.map(([t,ref,r,...venues],i)=>{
  const gaps=venues.map(v=>(v[0]/ref-1)*10000),peak=Math.max(...gaps.map(Math.abs)),leader=gaps.findIndex(g=>Math.abs(g)===peak);
  const spread=(Math.max(...venues.map(r=>r[0]))-Math.min(...venues.map(r=>r[0])))/ref*10000;
  const features=[peak,spread,Math.abs(r),Math.log1p(venues.reduce((s,v)=>s+v[1],0)),Math.max(...venues.map(r=>r[2]))];
  return {i,t,ref,gaps,peak,spread,features,leader,venues}
 });
 let score;
 for(let i=240;i<obs.length;i++){
  // Model stays fixed for each 24-hour block. Scores never look ahead.
  if(i%24===0)score=forest(obs.slice(i-240,i).map(o=>o.features));
  const o=obs[i],g=o.gaps[o.leader];
  o.score=score(o.features);o.flag=o.score>=.55&&o.peak>=12;
  o.matches=o.gaps.filter(x=>x/g>=.55&&Math.abs(x)>=8).length;
  o.type=o.matches>=2?'shared':'single';
  o.status=!o.flag?'Within policy':o.type==='shared'?'Check the benchmark':'Review one venue';
  o.reason=!o.flag?'No alert. Both a model score of 0.55 and a gap of 12 bp are required.':o.type==='shared'?'Several pools moved in the same direction relative to the reference. Check timestamp alignment before attributing the move to a single venue.':'Only one pool met the agreement rule. Hold this observation for review and compare its next close with the other venues.';
 }
 return obs
}
if(typeof module!=='undefined')module.exports={inspect};

const method='<p>64 isolation trees sample 128 of the previous 240 observations. The model refits every 24 observations and uses maximum absolute gap, cross-pool spread, absolute SOL return, log total volume and maximum high–low range. Shorter average paths raise the anomaly score. This is a ranking, not a probability.</p><p>Open a case only when the score is at least 0.55 and the largest absolute gap reaches 12 basis points. A peer agrees if its gap points in the same direction, is at least 8 bp and at least 55% as large. Policy thresholds are illustrative. No conclusion about misconduct or arbitrage follows.</p><p>Gap = (pool close ÷ reference − 1) × 10,000. Next-hour evidence appears only in historical reviews. The first 240 observations train the model.</p>';
let all,flags,current=839,timer,page=0;
function audit(observations,filter){
 const alerts=observations.filter(o=>o.flag&&(filter==='all'||filter===o.type));
 const settled=alerts.filter(o=>observations[o.i+1]);
 const shrank=settled.filter(o=>Math.abs(observations[o.i+1].gaps[o.leader])<o.peak/2);
 return {alerts,settled,shrank}
}
if(typeof module!=='undefined')module.exports.audit=audit;
function findBars(o){
 const pack=fiveMinute[o.t];
 if(!pack||pack.pool!==o.leader||Math.abs(pack.b.at(-1)[4]-o.venues[o.leader][0])>.0001)return null;
 return pack
}
function magnify(o){
 const dest=$('lens'),pack=findBars(o);
 dest.hidden=!pack||!o.flag;
 if(dest.hidden){dest.innerHTML='';return}
 const bars=pack.b,venue=pools[o.leader][0],hi=Math.max(...bars.map(a=>a[2])),lo=Math.min(...bars.map(a=>a[3]));
 const diff=bars.map((v,j)=>[j,100*(v[4]/v[1]-1)]).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
 const [idx,move]=diff[0],selected=bars[idx];
 dest.innerHTML='<div><h2>Inside the flagged hour</h2><p>'+venue+' moved <strong>'+signed(move,2)+'%</strong> in five minutes, from '+cash(selected[1],3)+' to '+cash(selected[4],3)+'.</p><a href="'+pack.url+'" target="_blank" rel="noreferrer">GeckoTerminal candles</a></div><div><div id="candles" role="group" aria-label="Five minute candles"></div><div id="readout" aria-live="polite"></div></div>';
 const pos=v=>6+83*(hi-v)/(hi-lo||1);
 $('candles').innerHTML=bars.map(([t,open,high,low,close,vol],j)=>'<button data-bar="'+j+'" aria-label="'+dt(t).slice(11)+' UTC open '+cash(open,3)+' close '+cash(close,3)+'" style="--c:'+(close>=open?'#55daca':'#ffae67')+'"><i style="top:'+pos(high)+'%;height:'+(pos(low)-pos(high))+'%"></i><b style="top:'+pos(Math.max(open,close))+'%;height:'+Math.max(2,Math.abs(pos(open)-pos(close)))+'%"></b><span>'+dt(t).slice(14)+'</span></button>').join('');
 const set=j=>{const [t,open,high,low,close,vol]=bars[j];$('readout').textContent=dt(t).slice(11)+' UTC · '+cash(open,3)+' to '+cash(close,3)+' · '+short(vol)+' traded';$('candles').querySelectorAll('button').forEach((b,k)=>b.setAttribute('aria-pressed',k===j))};
 $('candles').querySelectorAll('button').forEach((b,j)=>b.onclick=b.onfocus=b.onmouseenter=()=>set(j));set(idx)
}
function outcomes(){
 const {alerts,settled,shrank}=audit(all,$('filter').value);
 const halves=new Set(shrank);
 $('outcomes').innerHTML='<div><h2>One hour later</h2><p>'+(settled.length?'<b>'+shrank.length+' of '+settled.length+'</b> gaps shrank by more than half.':'No follow-ups yet.')+' Same pool, absolute gap. '+(alerts.length-settled.length)+' pending.</p></div><div><div id="strip">'+alerts.map(o=>'<button data-a="'+o.i+'" class="'+(all[o.i+1]?halves.has(o)?'halved':'kept':'waiting')+(current===o.i?' chosen':'')+'" title="'+dt(o.t)+' UTC" aria-label="'+dt(o.t)+' UTC, '+(all[o.i+1]?halves.has(o)?'shrank by over half':'retained at least half':'pending')+'"></button>').join('')+'</div><div class="row note"><span>Oldest first · select a mark</span><span>Short mark = shrank by over half</span></div></div>';
 $('outcomes').firstElementChild.insertAdjacentHTML('beforeend','<button id="auditCsv">Download follow-ups</button>');
 $('auditCsv').onclick=()=>download('follow-ups.csv',['UTC close,Pool,Model score,Group,Gap bp,Next gap bp,Shrank over half',...alerts.map(o=>[dt(o.t),pools[o.leader][0],o.score,o.type,o.gaps[o.leader],all[o.i+1]?.gaps[o.leader]??'',all[o.i+1]?halves.has(o):'pending'].join(','))].join('\n'),'text/csv');
 const strip=$('strip'),mark=strip.querySelector('.chosen');if(mark)strip.scrollLeft=mark.offsetLeft-strip.clientWidth/2;
 $('strip').querySelectorAll('button').forEach(b=>b.onclick=()=>{select(+b.dataset.a);$('case').scrollIntoView({block:'nearest'})})
}
const colors=['#ffb567','#49dfcf','#a7c4ff'];
function missed(){$('state').textContent='Feed held';$('trail').innerHTML='<div>Delayed or incomplete feed. No new decision.</div>'+$('trail').innerHTML.slice(0,1000)}
function render(live=false){
 all=inspect(rows);flags=all.filter(x=>x.flag).sort((a,b)=>b.score-a.score);current=live||!flags.length?all.length-1:flags[0].i;page=0;
 $('digest').textContent=flags.length+' flagged hours in '+(all.length-240)+' scored · '+flags.filter(x=>x.type==="single").length+' isolated to one pool';
 if(live)$('state').textContent=timer?"Hourly watch":"Checked";
 $('scrub').min=240;select(current)
}
function select(i){
 current=i;const o=all[i];$('scrub').value=i;$('focus').textContent=dt(o.t)+' UTC';
 const win=all.slice(i-47,i+1),lim=Math.ceil(Math.max(12,...win.map(x=>x.peak))/10)*10;
 const x=j=>43+j*659/47,y=g=>115-93*g/lim;
 let paths='<rect x="43" y="'+y(12)+'" width="660" height="'+(y(-12)-y(12))+'" fill="#193536"/>';
 $('axis').innerHTML=[0,23,47].map(j=>'<span>'+dt(win[j].t).slice(5)+'</span>').join('');
 $('windowLabel').textContent='48 h view · slide to rewind';
 $('scrub').setAttribute('aria-valuetext',dt(o.t)+' UTC');

 for(let g of [-lim,-12,0,12,lim])paths+='<path d="M43 '+y(g)+'H704" stroke="'+(Math.abs(g)===12?'#806143':'#364457')+'" stroke-dasharray="'+(g===0?'0':'4 4')+'"/><text x="34" y="'+(y(g)+4)+'" text-anchor="end" fill="#abbbce" font-size="'+(innerWidth<600?24:16)+'">'+g+'</text>';
 $('tags').innerHTML=colors.map((col,j)=>'<span style="color:'+col+'">● '+pools[j][0]+' '+signed(o.gaps[j])+'</span>').join('');
 for(let j=2;j>=0;j--)paths+='<polyline fill="none" stroke="'+colors[j]+'" stroke-width="2.4" points="'+win.map((v,k)=>x(k)+','+y(v.gaps[j])).join(' ')+'"/><circle cx="702" cy="'+y(o.gaps[j])+'" r="5" fill="'+colors[j]+'"/>';
 $('plot').innerHTML='<svg viewBox="0 0 716 224" aria-label="Pool close gaps in basis points" role="img">'+paths+'</svg>';
 $('case').innerHTML='<div class="row"><div class="kicker">'+(i===all.length-1?'Last close':'Historical replay')+'</div><span class="label">'+dt(o.t).slice(5)+' UTC</span></div><h2>'+o.status+'</h2><p>'+o.reason+'</p><div class="row"><strong>'+cash(o.ref,4)+'</strong><small>CoinGecko SOL</small></div><div>'+o.venues.map(([price,v],j)=>'<div class="row read"><a href="'+urlFor(j)+'" target="_blank" rel="noreferrer">'+pools[j][0]+'</a><span>'+cash(price,4)+'</span><strong style="color:'+colors[j]+'">'+signed(o.gaps[j])+' bp</strong></div>').join('')+'</div>';
 const follow=all[i+1];
 if(o.flag)$('case').insertAdjacentHTML('beforeend','<div class="follow">'+(follow?'Follow-up · '+pools[o.leader][0]+' <strong>'+signed(follow.gaps[o.leader])+' bp</strong>':'Awaiting next close')+'</div>');
 const next=all[i+1],trail=['Joined 3 closes at '+dt(o.t)+' UTC.','Isolation score '+o.score.toFixed(3)+' / 1 · '+(o.score>=.55?'above':'below')+' cutoff.','Largest gap '+o.peak.toFixed(1)+' bp · '+pools[o.leader][0]+'.',o.flag?o.matches+' of 3 agree. '+o.status+'.':'No escalation. Continue watching.'];
 if(o.flag)trail.push(next?'Later check · same pool gap '+signed(next.gaps[o.leader])+' bp one hour later.':'Next close pending.');
 $('trail').innerHTML=trail.map((s,j)=>'<div><i>0'+(j+1)+'</i> '+s+'</div>').join('');
 const place=filtered().findIndex(x=>x.i===current);
 if(place>=0)page=Math.floor(place/5);
 queue();outcomes();magnify(o)
}
function filtered(){return flags.filter(o=>$('filter').value==='all'||o.type===$('filter').value)}
function queue(){
 
 const a=filtered(),list=a.slice(page*5,page*5+5);
 $('page').textContent=a.length?(1+page*5)+'–'+(page*5+list.length)+' of '+a.length+' by score':'No matches';
 $('prev').disabled=page===0;$('next').disabled=page*5+5>=a.length;
 $('queue').innerHTML=list.map(o=>'<button data-case="'+o.i+'" class="'+(o.i===current?'picked':'')+'"><span>'+dt(o.t).slice(5)+' UTC</span><span>'+pools[o.leader][0]+'</span><span>'+signed(o.gaps[o.leader])+' bp</span><b>'+o.score.toFixed(3)+' · '+(o.type==='single'?'isolated':'shared')+'</b></button>').join('')||'<p>No alerts in this view.</p>';
 $('queue').querySelectorAll('button').forEach(b=>b.onclick=()=>{select(+b.dataset.case);$('case').scrollIntoView({block:'nearest'})})
}
if(typeof document!=='undefined'){
$('monitor').onclick=()=>{if(timer){clearInterval(timer);timer=null;$('state').textContent='Stopped';$('monitor').textContent='Start watch'}else{timer=setInterval(update,3600000);$('state').textContent='Hourly watch';$('monitor').textContent='Stop watch';update()}};
$('prev').onclick=()=>{page--;queue()};$('next').onclick=()=>{page++;queue()};
$('filter').onchange=()=>{page=0;const first=filtered()[0];select(first?first.i:839)};$('scrub').oninput=e=>select(+e.target.value);
$('replay').onclick=()=>{const candidates=flags.filter(f=>$('filter').value==='all'||f.type===$('filter').value);const o=candidates[0];if(o){select(o.i);document.querySelector('.chart').scrollIntoView({block:'nearest'});$('state').textContent=timer?'Watch · replay':'Replay'}else select(839)};
$('report').onclick=()=>download('wick-'+all[current].t+'.json',JSON.stringify({attribution:'Powered by CoinGecko API',sources:[priceURL,...colors.map((_,i)=>urlFor(i))],decision:all[current],intrahour:findBars(all[current])||null,nextCloseForAudit:all[current+1]?.gaps||null,evidence:rows.slice(0,current+1)},null,2),'application/json');
init();}



