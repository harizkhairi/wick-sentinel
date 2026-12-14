const assert=require('node:assert/strict'),{snapshot:a}=require('./data.js'),{inspect}=require('./app.js');
const x=inspect(a),y=inspect(a.slice(0,700));
assert.equal(x.length,840);
assert.equal(x[239].score,undefined);
assert.deepEqual(x.slice(0,700),y);
const flags=x.filter(o=>o.flag);
assert(flags.some(o=>o.type==='single')&&flags.some(o=>o.type==='shared'));
for(let o of flags){assert(o.peak>=12&&o.score>=.55&&o.score<=1);assert(Math.abs((o.venues[o.leader][0]/o.ref-1)*10000-o.gaps[o.leader])<1e-7)}
console.log('Passed determinism, no look-ahead, trigger policy and gap calculations.',flags.length,'cases.');
