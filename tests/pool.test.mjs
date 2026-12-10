import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPool,parseKeys} from '../lib/youtube-pool.mjs';
const ok = {status:200,data:{items:[]}};
const error = (reason,status=403)=>({status,data:{error:{errors:[{reason}]}}});
test('deduplicate >10 keys',()=>{const k=Array.from({length:15},(_,i)=>'A'.repeat(23)+i);assert.equal(parseKeys([...k,k[0]].join('\n')).length,15)});
test('failover, sticky success, wrap after cooldown',async()=>{let t=0, calls=[], phase=0; const pool=createPool(['1','2','3'],{now:()=>t,request:async(e,p,k)=>{calls.push(k);return phase===0?(k==='2'?ok:error('keyInvalid')):k==='1'?ok:error('keyInvalid')}});assert.equal((await pool.run('videos',{})).code,'ok');assert.deepEqual(calls,['1','2']);calls=[];await pool.run('videos',{});assert.deepEqual(calls,['2']);t=400000;phase=1;calls=[];assert.equal((await pool.run('videos',{})).code,'ok');assert.deepEqual(calls,['2','3','1'])});
test('project quota stops immediately',async()=>{let n=0;const pool=createPool(['1','2'],{request:async()=>{n++;return error('quotaExceeded')}});assert.equal((await pool.run('search',{})).code,'quota');assert.equal(n,1)});
test('key-level quota failover',async()=>{const pool=createPool(['1','2'],{request:async(e,p,k)=>k==='1'?error('keyQuotaExceeded'):ok});assert.equal((await pool.run('videos',{})).code,'ok')});
test('all keys fail once',async()=>{let n=0;const pool=createPool(['1','2','3'],{request:async()=>{n++;return error('keyInvalid')}});assert.equal((await pool.run('videos',{})).code,'no-key');assert.equal(n,3);await pool.run('videos',{});assert.equal(n,3)});
test('content error does not rotate',async()=>{let n=0;const pool=createPool(['1','2'],{request:async()=>{n++;return error('commentsDisabled')}});assert.equal((await pool.run('commentThreads',{})).code,'comments-disabled');assert.equal(n,1)});

test('expired, restricted and key-specific throttled credentials advance in order', async () => {
  const calls = [];
  const failures = {
    first: error('API_KEY_EXPIRED', 400),
    second: error('API_KEY_HTTP_REFERRER_BLOCKED'),
    third: error('API_KEY_RATE_LIMIT_EXCEEDED', 429)
  };
  const pool = createPool(['first', 'second', 'third', 'fourth'], {
    request: async (endpoint, params, key) => {
      calls.push(key);
      return failures[key] || ok;
    }
  });
  assert.equal((await pool.run('search', {})).code, 'ok');
  assert.deepEqual(calls, ['first', 'second', 'third', 'fourth']);
  calls.length = 0;
  assert.equal((await pool.run('search', {})).code, 'ok');
  assert.deepEqual(calls, ['fourth']);
});

test('search quota leaves the read bucket and active key available', async () => {
  const calls = [];
  const pool = createPool(['first', 'second'], {
    request: async (endpoint, params, key) => {
      calls.push([endpoint, key]);
      return endpoint === 'search' ? error('quotaExceeded', 429) : ok;
    }
  });
  assert.equal((await pool.run('search', {})).code, 'quota');
  assert.equal((await pool.run('search', {})).code, 'quota');
  assert.equal((await pool.run('playlistItems', {})).code, 'ok');
  assert.deepEqual(calls, [['search', 'first'], ['playlistItems', 'first']]);
});
