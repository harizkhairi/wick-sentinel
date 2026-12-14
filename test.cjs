const assert=require('node:assert/strict'),{snapshot:a}=require('./data.js'),{inspect}=require('./app.js');
const x=inspect(a),y=inspect(a.slice(0,700));
assert.equal(x.length,840);
assert.equal(x[239].score,undefined);
assert.deepEqual(x.slice(0,700),y);
const flags=x.filter(o=>o.flag);
assert(flags.some(o=>o.type==='single')&&flags.some(o=>o.type==='shared'));
for(let o of flags){assert(o.peak>=12&&o.score>=.55&&o.score<=1);assert(Math.abs((o.venues[o.leader][0]/o.ref-1)*10000-o.gaps[o.leader])<1e-7)}
console.log('Passed determinism, no look-ahead, trigger policy and gap calculations.',flags.length,'cases.');

const {audit}=require('./app.js'),{fiveMinute}=require('./data.js');
const check=audit(x,'all');
assert.equal(check.shrank.length,29);
assert.equal(check.settled.length,51);
for (const o of flags) {
 const v=fiveMinute[o.t];
 if(!v)continue;
 assert.equal(v.pool,o.leader);
 assert.equal(v.b.length,12);
 assert(v.b.every((r,j)=>r[0]===o.t-3600+300*j&&r.every(Number.isFinite)&&r[2]>=Math.max(r[1],r[4])&&r[3]<=Math.min(r[1],r[4])));
 assert(Math.abs(v.b.at(-1)[4]-o.venues[o.leader][0])<.0001)
}
assert(fiveMinute[1796425200]);
console.log('Verified five-minute series for',Object.keys(fiveMinute).length,'flagged hours.');
