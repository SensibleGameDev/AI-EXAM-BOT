const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../analytics.js'), 'utf8');
function setup(overrides={}) {
  const requests=[], storage=new Map(), nodes={analyticsSettings:{},analyticsConsent:{addEventListener(){}}};
  const ctx={window:{EXAM_ANALYTICS_CONFIG:{projectKey:'phc_test',region:'EU',allowedHosts:['example.com']}},
    location:{hostname:'example.com',protocol:'https:',pathname:'/'},navigator:{},
    document:{documentElement:{lang:'ru'},addEventListener(_,fn){this.ready=fn},getElementById(id){return nodes[id]}},
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    crypto:{randomUUID:()=> '12345678-1234-1234-1234-123456789abc'},queueMicrotask:fn=>fn(),
    fetch:(url,options)=>{requests.push({url,...JSON.parse(options.body)});return Promise.resolve({ok:true})},...overrides};
  vm.runInNewContext(source,ctx);ctx.document.ready();
  return {ctx,requests,storage,nodes,api:ctx.window.examAnalytics};
}
let env=setup();
assert.equal(env.requests.length,0,'No data before opt-in');
env.api.setConsent(true);
assert.equal(env.requests[0].event,'app_opened');
env.api.capture('quiz_completed',{language:'ru',count:5,correct:4,review:'none',text:'PRIVATE',filename:'PRIVATE'});
assert.equal(env.requests.length,2);
assert.equal(env.requests[1].properties.count,5);
assert.ok(!JSON.stringify(env.requests).includes('PRIVATE'));
assert.equal(env.requests[1].distinct_id,env.requests[0].distinct_id);
assert.equal(env.requests[1].properties.$process_person_profile,false);
env.api.capture('unknown',{});assert.equal(env.requests.length,2);
env.api.capture('exercise_created',{mode:'PRIVATE',count:NaN});
assert.equal(env.requests[2].properties.mode,undefined);
assert.equal(env.requests[2].properties.count,undefined);
env.api.setConsent(false);env.api.capture('app_opened');assert.equal(env.requests.length,3);
assert.equal(env.storage.has('examCoachAnalyticsVisitor'),false);
for(const overrides of [
  {navigator:{doNotTrack:'1'}},{navigator:{globalPrivacyControl:true}},
  {location:{hostname:'preview.example.com',protocol:'https:',pathname:'/'}},
  {location:{hostname:'example.com',protocol:'https:',pathname:'/tests/preview.html'}},
  {window:{EXAM_ANALYTICS_CONFIG:{}}}
]) {const e=setup(overrides);e.api.setConsent(true);e.api.capture('app_opened');assert.equal(e.requests.length,0)}
env=setup({fetch:()=>Promise.reject(new Error('offline'))});
assert.doesNotThrow(()=>{env.api.setConsent(true);env.api.capture('app_opened')});
env=setup({localStorage:{getItem(){throw Error('blocked')},setItem(){throw Error('blocked')},removeItem(){throw Error('blocked')}}});
assert.doesNotThrow(()=>{env.api.setConsent(true);env.api.capture('app_opened')});
assert.equal(env.requests.length,0);
console.log('Analytics privacy, consent, host filtering and failure isolation passed.');
