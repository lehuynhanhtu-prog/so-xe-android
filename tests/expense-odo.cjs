const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
for(const path of ['docs/app.js','app/src/main/assets/www/app.js']){
 const source=fs.readFileSync(path,'utf8');
 const names=['isBackdateOdoType','nearestOdoEntry','confirmOdoDifference','confirmLargeOdo'];
 const asked=[];let answer=true;
 const context={data:{cars:[{id:'c',plate:'30A',odo:0}],expenses:[]},dateVN:s=>s,confirm:m=>{asked.push(m);return answer}};
 vm.createContext(context);
 vm.runInContext("const ODO_JUMP_WARNING_KM=1000;const BACKDATE_ODO_TYPES=['batteryRental','parts','maintenance','insurance'];",context);
 vm.runInContext(source.split('\n').filter(l=>names.some(n=>l.startsWith('function '+n+'('))).join('\n'),context);
 assert.ok(source.includes("const BACKDATE_ODO_TYPES=['batteryRental','parts','maintenance','insurance'];"));
 assert.ok(source.includes('if(isBackdateOdoType(rec.type)){if(!confirmOdoDifference(rec,c))'));
 for(const t of ['batteryRental','parts','maintenance','insurance'])assert.equal(context.isBackdateOdoType(t),true);
 for(const t of ['fuel','charge','registration','roadFee','other'])assert.equal(context.isBackdateOdoType(t),false);
 const car=context.data.cars[0],E=(id,date,odo,carId='c')=>({id,carId,date,odo,type:'fuel',amount:1});
 context.data.expenses.push(E('a','2026-01-10',10000),E('b','2026-06-01',20000),E('x','2026-03-01',99999,'other'));
 const rec=(date,odo,id='new')=>({id,carId:'c',date,odo,type:'maintenance'});
 assert.equal(context.nearestOdoEntry(rec('2026-02-01',0)).id,'a');
 assert.equal(context.nearestOdoEntry(rec('2026-05-01',0)).id,'b');
 assert.equal(context.nearestOdoEntry(rec('2026-03-21',0)).id,'a');
 assert.equal(context.nearestOdoEntry(rec('2026-01-10',0,'a')).id,'b');
 assert.equal(context.nearestOdoEntry({id:'n',carId:'zzz',date:'2026-01-01',odo:1}),undefined);
 // Lower ODO than the previous entry and small differences are accepted without any question.
 assert.equal(context.confirmOdoDifference(rec('2026-02-01',9800),car),true);
 assert.equal(context.confirmOdoDifference(rec('2026-02-01',11000),car),true);
 assert.equal(asked.length,0);
 // More than 1,000 km apart: warn, and the answer decides, in either direction.
 assert.equal(context.confirmOdoDifference(rec('2026-02-01',12000),car),true);assert.equal(asked.length,1);
 assert.ok(asked[0].includes('12.000')&&asked[0].includes('10.000')&&asked[0].includes('2.000')&&asked[0].includes('2026-01-10'));
 answer=false;assert.equal(context.confirmOdoDifference(rec('2026-02-01',8000),car),false);assert.equal(asked.length,2);answer=true;
 // Exactly 1,000 km apart is still fine.
 assert.equal(context.confirmOdoDifference(rec('2026-02-01',11000),car),true);assert.equal(asked.length,2);
 // Editing an entry never compares it with itself.
 assert.equal(context.confirmOdoDifference({id:'a',carId:'c',date:'2026-01-10',odo:19500,type:'parts'},car),true);assert.equal(asked.length,2);
 // No other entry: fall back to the vehicle ODO, then to the absurd-value check only.
 context.data.expenses.length=0;car.odo=50000;
 assert.equal(context.confirmOdoDifference(rec('2026-02-01',50500),car),true);assert.equal(asked.length,2);
 assert.equal(context.confirmOdoDifference(rec('2026-02-01',52500),car),true);assert.equal(asked.length,3);assert.ok(asked[2].includes('ODO hiện tại'));
 car.odo=0;assert.equal(context.confirmOdoDifference(rec('2026-02-01',90000),car),true);assert.equal(asked.length,3);
 assert.equal(context.confirmOdoDifference(rec('2026-02-01',9000000),car),true);assert.equal(asked.length,4);
 console.log(path+': backdated types only warn above 1,000 km from the nearest entry PASS');
}
