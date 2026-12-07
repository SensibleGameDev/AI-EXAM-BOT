const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../analytics.js'), 'utf8');
function setup(overrides={}, initialStorage=[]) {
  const requests=[], storage=new Map(initialStorage), nodes={analyticsSettings:{},analyticsConsent:{addEventListener(_,fn){this.change=fn}}};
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
assert.equal(env.requests.length,2,'Fresh visits send pageview and app_opened without interaction');
assert.equal(env.nodes.analyticsConsent.checked,true);
assert.equal(env.storage.has('examCoachAnalyticsConsent'),false,'Default is not stored as explicit consent');
assert.equal(env.requests[0].event,'$pageview');
assert.equal(env.requests[1].event,'app_opened');
assert.equal(env.requests[0].properties.$pathname,'/');
assert.equal(env.requests[0].properties.$current_url,'https://example.com/');
assert.ok(env.requests[0].properties.$session_id);
env.api.setConsent(true);assert.equal(env.requests.length,2,'No duplicate pageview on repeated consent');
env.api.capture('quiz_completed',{language:'ru',count:5,correct:4,review:'none',text:'PRIVATE',filename:'PRIVATE'});
assert.equal(env.requests.length,3);
assert.equal(env.requests[2].properties.count,5);
assert.ok(!JSON.stringify(env.requests).includes('PRIVATE'));
assert.equal(env.requests[2].distinct_id,env.requests[0].distinct_id);
assert.equal(env.requests[2].properties.$process_person_profile,false);
env.api.capture('unknown',{});assert.equal(env.requests.length,3);
env.api.capture('exercise_created',{mode:'PRIVATE',count:NaN});
assert.equal(env.requests[3].properties.mode,undefined);
assert.equal(env.requests[3].properties.count,undefined);
env.api.setConsent(false);env.api.capture('app_opened');assert.equal(env.requests.length,4);
assert.equal(env.storage.has('examCoachAnalyticsVisitor'),false);
assert.equal(env.storage.has('examCoachAnalyticsSession'),false);
env.api.setConsent(true);assert.equal(env.requests.filter(r=>r.event==='$pageview').length,2);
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
// A saved refusal survives reload and can be changed using the sidebar.
env=setup({},[['examCoachAnalyticsConsent','no']]);
assert.equal(env.requests.length,0);
assert.equal(env.nodes.analyticsConsent.checked,false);
env.nodes.analyticsConsent.checked=true;env.nodes.analyticsConsent.change();
assert.equal(env.requests.length,2);
env.nodes.analyticsConsent.checked=false;env.nodes.analyticsConsent.change();
env.api.capture('quiz_started');assert.equal(env.requests.length,2);
assert.equal(env.storage.get('examCoachAnalyticsConsent'),'no');
assert.equal(setup({},[...env.storage]).requests.length,0);
assert.equal(setup({},[['examCoachAnalyticsConsent','yes']]).requests.length,2);
for (const navigator of [{doNotTrack:'1'},{globalPrivacyControl:true}]) {
 const e=setup({navigator});assert.equal(e.requests.length,0);
 assert.equal(e.nodes.analyticsConsent.checked,false);assert.equal(e.nodes.analyticsConsent.disabled,true);
}
console.log('Analytics default collection, opt-out, privacy, host filtering and failure isolation passed.');

// Reload keeps the session; inactivity and maximum duration rotate it.
const fixedNow=1800000000000;
env=setup({Date:{now:()=>fixedNow}});env.api.setConsent(true);
const stable='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
env.storage.set('examCoachAnalyticsSession',JSON.stringify({id:stable,start:fixedNow-10000,last:fixedNow-1000}));
env.api.capture('quiz_started');assert.equal(env.requests.at(-1).properties.$session_id,stable);
for(const times of [{start:fixedNow-1900000,last:fixedNow-1800000},{start:fixedNow-86400000,last:fixedNow-1000}]) {
 env.storage.set('examCoachAnalyticsSession',JSON.stringify({id:stable,...times}));
 env.api.capture('quiz_started');assert.notEqual(env.requests.at(-1).properties.$session_id,stable);
}
// URL query/hash never leak to PostHog.
env=setup({location:{hostname:'example.com',protocol:'https:',pathname:'/',search:'?notes=PRIVATE',hash:'#PRIVATE'}});
env.api.setConsent(true);assert.ok(!JSON.stringify(env.requests).includes('PRIVATE'));
