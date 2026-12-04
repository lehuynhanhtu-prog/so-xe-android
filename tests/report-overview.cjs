const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
for(const dir of ['docs/','app/src/main/assets/www/']){
 const app=fs.readFileSync(dir+'app.js','utf8'),module_=fs.readFileSync(dir+'report-v2.js','utf8');
 const names=['esc','isElectric','isHybrid','supportsFuel','supportsElectric','powerTypeText','fuelIntervals','electricCostIntervals','chargeReportMetrics','previousChargeLabel'];
 const host={innerHTML:'',dataset:{},addEventListener(){}};
 const context={data:{cars:[{id:'v',plate:'30A-1',name:'Vios <b>',powerType:'fuel',odo:48250},{id:'e',plate:'30K-2',name:'VF 6',powerType:'electric',odo:12780},{id:'h',plate:'30H-3',name:'Hybrid',powerType:'hybrid',odo:100}],expenses:[]},window:{addEventListener(){}},document:{getElementById:id=>id==='reportOverview'?host:null,addEventListener(){}},console};
 context.window.window=context.window;
 vm.createContext(context);
 vm.runInContext("const today=()=>'2026-11-30';const money=n=>new Intl.NumberFormat('vi-VN').format(Number(n||0))+' ₫';",context);
 vm.runInContext(app.split('\n').filter(l=>names.some(n=>l.startsWith('function '+n+'('))).join('\n'),context);
 const E=(id,carId,type,date,odo,extra={})=>Object.assign({id,carId,type,date,odo,amount:0},extra);
 context.data.expenses.push(
  E('c0','e','charge','2026-10-28',11790,{batteryFrom:18,batteryTo:92,amount:170000}),
  E('c1','e','charge','2026-11-05',12040,{batteryFrom:22,batteryTo:90,amount:150000}),
  E('c2','e','charge','2026-11-14',12318,{batteryFrom:25,batteryTo:88,amount:190000}),
  E('c3','e','charge','2026-11-24',12575,{batteryFrom:30,batteryTo:95,amount:200000}),
  E('m1','e','maintenance','2026-11-10',null,{amount:280000}),E('o1','e','other','2026-11-12','',{amount:60000}),
  E('f0','v','fuel','2026-11-02',47390,{liters:20,amount:534000}),E('f1','v','fuel','2026-11-12',47700,{liters:22.3,amount:595000}),
  E('f2','v','fuel','2026-11-21',48010,{liters:23,amount:614000}),E('f3','v','fuel','2026-11-30',48250,{liters:16.9,amount:451000}),
  E('r1','v','roadFee','2026-11-15',null,{amount:350000}));
 vm.runInContext(module_,context);
 const R=context.window.SoXeReport;
 const p=R.periodRange('month',0,'2026-12-04');assert.deepEqual([p.from,p.to,p.label],['2026-12-01','2026-12-31','Tháng 12/2026']);
 assert.equal(R.periodRange('month',-1,'2026-12-04').from,'2026-11-01');assert.equal(R.periodRange('month',-11,'2026-12-04').from,'2026-01-01');
 const wrap=R.periodRange('month',-12,'2026-12-04');assert.deepEqual([wrap.from,wrap.to],['2025-12-01','2025-12-31']);
 const q=R.periodRange('quarter',0,'2026-12-04');assert.deepEqual([q.from,q.to,q.label],['2026-10-01','2026-12-31','Quý 4/2026']);
 assert.equal(R.periodRange('quarter',-1,'2026-12-04').from,'2026-07-01');assert.equal(R.periodRange('quarter',-4,'2026-02-10').from,'2025-01-01');
 const y=R.periodRange('year',-1,'2026-12-04');assert.deepEqual([y.from,y.to],['2025-01-01','2025-12-31']);
 assert.deepEqual([R.periodRange('all',0).from,R.periodRange('all',0).to],['','']);
 const ctx={fuel:context.fuelIntervals(),elec:context.electricCostIntervals()},nov=R.periodRange('month',0,'2026-11-30');
 const ev=R.carStats(context.data.cars[1],nov,ctx);
 assert.equal(ev.total,880000);assert.equal(ev.byGroup.energy,540000);assert.equal(ev.byGroup.service,280000);assert.equal(ev.byGroup.other,60000);
 assert.equal(ev.distance,785);assert.equal(Math.round(ev.costPerKm),1121);assert.equal(ev.ev.items.length,3);assert.equal(ev.ev.used,193);
 assert.ok(Math.abs(ev.ev.kmPerPercent-785/193)<1e-9);assert.ok(Math.abs(ev.ev.pctPer100-24.59)<0.01);
 const fu=R.carStats(context.data.cars[0],nov,ctx);
 assert.equal(fu.total,534000+595000+614000+451000+350000);assert.equal(fu.fuel.items.length,3);assert.equal(fu.fuel.distance,860);assert.ok(Math.abs(fu.fuel.liters-62.2)<1e-9);assert.ok(Math.abs(fu.fuel.rate-7.2326)<0.001);
 const empty=R.carStats(context.data.cars[2],nov,ctx);assert.equal(empty.total,0);assert.equal(empty.distance,0);assert.equal(empty.costPerKm,null);assert.equal(empty.fuel.rate,null);assert.equal(empty.ev.kmPerPercent,null);
 const none=R.carStats(context.data.cars[1],{from:'1',to:'0'},ctx);assert.equal(none.total,0);assert.equal(none.distance,0);
 const all=R.carStats(context.data.cars[1],R.periodRange('all',0),ctx);assert.equal(all.distance,12575-11790);
 assert.match(R.rateDelta(7.2,7.6,true),/rv-good.*▼ 0,4/);assert.match(R.rateDelta(4.1,3.9,false),/rv-good.*▲ 0,2/);assert.match(R.rateDelta(7.6,7.2,true),/rv-bad/);assert.equal(R.rateDelta(7.2,7.2,true),'');assert.equal(R.rateDelta(null,7.2,true),'');
 assert.match(R.costDelta(3010,2900),/rv-bad.*▲ 3,8%/);assert.match(R.costDelta(90,100),/rv-good.*▼ 10,0%/);assert.equal(R.costDelta(5,0),'');
 const series=R.monthSeries(context.data.cars[1],'2026-11');assert.equal(series.length,6);assert.equal(series[5].key,'2026-11');assert.equal(series[5].total,880000);assert.equal(series[4].total,170000);assert.equal(series[0].key,'2026-06');
 const html=host.innerHTML;assert.equal((html.match(/class="rv-card"/g)||[]).length,3);assert.ok(html.includes('data-rv-car="e"'));assert.ok(html.includes('Vios &lt;b&gt;')&&!html.includes('Vios <b>'));
 assert.ok(html.includes('4,1 km/1% pin'));assert.ok(html.includes('7,2 L/100 km'));assert.ok(html.includes('880.000 ₫'));assert.ok(html.includes('aria-pressed="true"'));assert.ok(html.includes('data-rv-nav="1" aria-label="Xem kỳ sau" disabled'));
 const dEv=R.detailHtml(context.data.cars[1]);assert.ok(dEv.includes('Kỳ gần nhất'));assert.ok(dEv.includes('257 km'));assert.ok(dEv.includes('58%'));assert.ok(dEv.includes('14/11/26 → 24/11/26'));assert.ok(dEv.includes('Sạc 25% → 88%, sạc lại khi còn 30%'));assert.ok(!dEv.includes('Các lần đổ xăng'));
 const dFu=R.detailHtml(context.data.cars[0]);assert.ok(dFu.includes('7,04')&&dFu.includes('7,42')&&dFu.includes('7,19'));assert.ok(dFu.includes('dưới trung bình')&&dFu.includes('trên trung bình'));assert.ok(!dFu.includes('Các kỳ sạc gần đây'));assert.ok(dFu.includes('Vios &lt;b&gt;'));
 const dHy=R.detailHtml(context.data.cars[2]);assert.ok(dHy.includes('Các lần đổ xăng')&&dHy.includes('Các kỳ sạc gần đây')&&dHy.includes('Cần ít nhất hai lần'));
 console.log(dir+'report-v2.js: periods, per-vehicle cost/consumption, deltas, overview and detail PASS');
}
