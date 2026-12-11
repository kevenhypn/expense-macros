import {test} from 'node:test'
import assert from 'node:assert/strict'
import {changePlan,metrics,reconcile,read,write,validate,type Ledger} from '../web/ledger.ts'
import {parseTransactionImport} from '../lib/transactionImport.ts'
import {amountValue} from '../lib/budget.ts'
const day='2026-06-12'
const data:Ledger={config:{monthlyIncome:3000,startDate:day,bills:[],savingsGoal:{mode:'percent',percent:10}},transactions:[],history:{}}
const row=day+'|-2.99|Food|Cafe|Checking|posted'
const parse=(s:string)=>parseTransactionImport(s,day)
test('two identical purchases, posted replay, changed punctuation, and pending upgrade',()=>{
  const rows=parse(row+'\n'+row)
  const pending=parse(row.replace('posted','pending'))
  const merge=reconcile(pending,rows)
  assert.equal(merge.cleared.length,1)
  assert.equal(merge.additions.length,1)
  assert.equal(merge.next.length,2)
  assert.equal(reconcile(merge.next,rows).skipped,2)
  assert.equal(reconcile(merge.next,parse(row.replace('Cafe','Café!'))).skipped,1)
  assert.equal(reconcile(merge.next,pending).next.filter(x=>x.pending).length,0)
  assert.equal(metrics({...data,transactions:merge.next},day).monthSpent,5.98)
})
test('pending exclusion, income and refunds, percentages, fixed and adaptive rates',()=>{
  const transactions=parse([row,row.replace('-2.99','+1.25'),row.replace('-2.99|Food','+300|Income'),row.replace('posted','pending')].join('\n'))
  const m=metrics({...data,transactions},day)
  assert.deepEqual([m.monthBudget,m.purchases,m.refunds,m.monthSpent,m.monthLeft,m.daily,m.available],[3000,2.99,1.25,1.74,2998.26,100,98.26])
  assert.equal(metrics({...data,config:{...data.config!,rolloverUnspent:true},transactions},day).daily,157.89)
  assert.equal(metrics({...data,transactions:parse(row.replace('-2.99','-2950').replace(day,'2026-06-01'))},day).available,-250)
})
test('monthly edits preserve older months and validation rejects malformed data',()=>{
  const next=changePlan(data,{...data.config!,monthlyIncome:4000},day)
  assert.equal(metrics(next,'2026-05-01').monthBudget,2700)
  assert.equal(metrics(next,'2026-07-01').monthBudget,3600)
  assert.throws(()=>validate({...data,transactions:[...parse(row),...parse(row)]}))
  assert.throws(()=>parse(row+'\ninvalid'))
  assert.equal(amountValue('4,4'),null)
})
test('legacy keys, pre-write snapshot, stale writes, rollback on quota errors',()=>{
  const db=new Map<string,string>()
  let block=false
  const legacy=JSON.stringify(data.config)
  db.set('expense_macros_budget_config',legacy)
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:(k:string)=>db.get(k)??null,removeItem:(k:string)=>db.delete(k),
    setItem:(k:string,v:string)=>{if(block&&k.includes('transactions'))throw Error('quota');db.set(k,v)}
  }})
  const old=read()
  assert.deepEqual(old.data,data)
  const next=write({...data,transactions:parse(row)},old.raw)
  assert.equal(JSON.parse(db.get('expense_macros_before_v3')!)[0],legacy)
  assert.throws(()=>write(data,old.raw))
  block=true
  assert.throws(()=>write({...data,config:{...data.config!,monthlyIncome:1234}},next.raw))
  assert.deepEqual(read(),next)
})
test('backup round trip leaves historical plans and imported ids intact',()=>{
  const existing={...data,transactions:parse(row)}
  const next=changePlan(existing,{...data.config!,monthlyIncome:5000},day)
  const restored=validate(JSON.parse(JSON.stringify(next)))
  assert.deepEqual(restored,next)
  assert.equal(reconcile(existing.transactions,restored.transactions).skipped,1)
  assert.throws(()=>validate({...next,history:{"2026-13":next.config!}}))
})
test('two months, same merchant, different cards and pending amounts',()=>{
  const more=[row,row.replace('Checking','Savings'),row.replace(day,'2026-05-12'),row.replace('-2.99','-3.00').replace('posted','pending')].join('\n')
  const list=parse(more)
  const merge=reconcile(parse(row),list)
  assert.equal(merge.additions.length,3)
  assert.equal(metrics({...data,transactions:merge.next},day).monthSpent,5.98)
  assert.equal(metrics({...data,transactions:merge.next},day).pending,3)
  assert.equal(metrics({...data,transactions:merge.next},'2026-05-15').monthSpent,2.99)
})
