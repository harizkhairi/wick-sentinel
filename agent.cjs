// Standalone agent. Node 20+, no keys, no wallet, no external message delivery.
const fs=require('node:fs'),path=require('node:path');
const {inspect}=require('./app.js'),{joinData,priceURL,urlFor,snapshot,fiveMinute}=require('./data.js');
const dir=path.resolve('evidence');
const json=async u=>{const r=await fetch(u,{signal:AbortSignal.timeout(18000)});if(!r.ok)throw Error('HTTP '+r.status);return r.json()};
async function run(){
 const test=process.argv.includes('--replay');
 const urls=[priceURL,...[0,1,2].map(urlFor)];
 const a=test?snapshot:await Promise.all(urls.map(json)).then(([c,...pool])=>joinData(c,pool));
 if(!test&&Date.now()/1000-a.at(-1)[0]>7500)throw Error('Stale feed');
 const all=inspect(a),stateFile=path.join(dir,'last.json');
 const prev=!test&&fs.existsSync(stateFile)?JSON.parse(fs.readFileSync(stateFile)):null;
 if(prev&&prev.t>=a.at(-1)[0]){console.log('No new completed hour');return}
 const targets=test?all.filter(o=>o.flag).sort((a,b)=>b.score-a.score).slice(0,3):all.filter(o=>o.t>(prev?.t??a.at(-2)[0])&&o.score);
 fs.mkdirSync(dir,{recursive:true});
 for(const o of targets){
  const report={attribution:'Powered by CoinGecko API',urls,observation:o};
  if(o.flag){
   // Only anomalous hours trigger a second tool call. Collect five-minute bars for the suspect venue.
   const follow=urlFor(o.leader).split('/ohlcv/')[0]+'/ohlcv/minute?aggregate=5&limit=12&currency=usd&before_timestamp='+o.t;
   report.follow=follow;
   if(test)report.subhour=fiveMinute[o.t]||null;
   if(!test)try{
     const bars=(await json(follow)).data.attributes.ohlcv_list.filter(b=>b[0]>=o.t-3600&&b[0]<o.t);
     report.subhour={bars,coverage:bars.length+'/12',sameDirection:bars.filter(b=>Math.sign(b[4]-o.ref)===Math.sign(o.gaps[o.leader])).length};
   }catch{report.subhour='unavailable'}
   report.history=a.slice(0,o.i+1);
   fs.writeFileSync(path.join(dir,(test?'replay-':'case-')+o.t+'.json'),JSON.stringify(report,null,2));
  }
  console.log(new Date(o.t*1000).toISOString(),o.status,o.score.toFixed(3));
 }
 if(!test)fs.writeFileSync(stateFile,JSON.stringify({t:a.at(-1)[0]}));
}
async function main(){try{await run()}catch(e){console.error('No decision:',e.message);if(!process.argv.includes('--watch'))process.exitCode=1}
 if(process.argv.includes('--watch'))setTimeout(main,3600000)}
main();
