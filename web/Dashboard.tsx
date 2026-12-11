import {useState} from 'react'
import {Car,ChevronRight,CircleDollarSign,Coffee,Ellipsis,Film,Info,PiggyBank,ReceiptText,ShoppingBag,Utensils,RotateCcw} from 'lucide-react-native'
import type {Transaction} from '../types'
import {money, dateLabel,moveDay} from '../lib/budget'
import {metrics,month,kind,type Stats,type Ledger} from './ledger'

export const short=(date:string)=>dateLabel(date,{month:'short',day:'numeric'})
export const long=(date:string)=>dateLabel(date,{month:'long',year:'numeric'})
export const label=(date:string,today:string)=>date===today?'Today':date===moveDay(today,-1)?'Yesterday':short(date)
export const categories={Food:Utensils,Shopping:ShoppingBag,Transport:Car,Entertainment:Film,Other:Ellipsis,Bills:ReceiptText,Savings:PiggyBank,Income:CircleDollarSign}
export function SymbolIcon({x}:{x:Transaction}){
  const Icon=kind(x)==='Refund'?RotateCcw:x.category==='Food'&&/coffee|latte|café|starbucks/i.test(x.note||'')?Coffee:categories[x.category]||Ellipsis
  return <span className={'symbol '+(x.amount>0?'Income':x.category)}><Icon size={20}/></span>
}
export function Rows({items,today,edit,add}:{items:Transaction[],today:string,edit:(x:Transaction)=>void,add?:()=>void}){
  return items.length?<div>{items.map(x=><button className="entry" key={x.id} onClick={()=>edit(x)}>
    <SymbolIcon x={x}/><span className="entryName">{x.note||x.category}<small>{x.pending?'Pending · ':''}{kind(x)==='Refund'?'Refund · ':''}{x.category} · {label(x.date,today)}</small></span>
    <b className={x.pending?'muted':x.amount>0?'positive':''}>{x.amount>0?'+':''}{money(x.amount)}</b>
  </button>)}</div>:<div className="empty"><ReceiptText size={27}/><b>{add?'No entries yet':'No matching entries'}</b>{add&&<button className="link" onClick={add}>Log a purchase</button>}</div>
}
export const tone=(left:number,total:number)=>left<0?'red':(total<=0||left<=total*.2)?'amber':'green'
function Dial({left,total}:{left:number,total:number}){
  const ratio=total>0?Math.min(1,Math.max(0,left/total)):0
  const count=64, steps=Math.round(count*ratio)
  return <div className="dial" aria-hidden="true">
    <svg viewBox="0 0 160 160">
      {Array.from({length:count},(_,i)=><line key={i} x1="80" x2="80" y1="7" y2="22" strokeWidth="3.8" strokeLinecap="round"
        transform={'rotate('+(i*360/count)+' 80 80)'} stroke={i<steps||left<0?'currentColor':'#ffffff20'} opacity={i<steps ? .64+.36*(i/count):1}/>)}
    </svg>
    <div><strong>{left<0?'Over':total>0?Math.round(100*ratio)+'%':'—'}</strong><small>{left<0?'limit':total>0?'left':'no target'}</small></div>
  </div>
}
export function Balance({stats:s,date,today,go,info,setup}:{stats:Stats,date:string,today:string,go:()=>void,info:()=>void,setup:()=>void}){
  const used=s.monthBudget>0?Math.min(100,Math.max(0,100*s.monthSpent/s.monthBudget)):s.monthSpent>0?100:0
  const unplanned=!s.plan.income
  const dayTone=unplanned?'neutral':tone(s.available,s.daily)
  return <section className={'card balance '+dayTone}>
    <div className="row">
      <div className="numbers">
        <button className="heroLabel" onClick={info}>{unplanned?(date===today?'Net spent today':'Net spent on '+short(date)):s.available<0?'Over budget':date===today?'Available today':'Available on '+short(date)} <Info size={16}/></button>
        {unplanned?<div className={'amount '+(Math.abs(s.daySpent)>=1000?'large':'')}>{money(s.daySpent)}</div>:<div className={'amount '+(Math.abs(s.available)>=1000?'large':'')}>{money(Math.abs(s.available))}</div>}
        {unplanned?<button className="heroLink" onClick={setup}>Set daily allowance</button>:<div className="caption">{money(Math.abs(s.daySpent))} {s.daySpent<0?'net refund':'spent'}{!unplanned&&<> of <b>{money(s.daily)}</b></>}</div>}
      </div>
      <Dial left={unplanned?0:s.available} total={unplanned?0:s.daily}/>
    </div>
    <button onClick={go} className={'monthly '+(unplanned?'neutral':tone(s.monthLeft,s.monthBudget))}>
      <div className="row"><strong>{dateLabel(date,{month:'long'})} budget</strong><span className="inline">{!unplanned&&<b>{money(Math.abs(s.monthLeft))} {s.monthLeft<0?'over':'left'}</b>}<ChevronRight size={16}/></span></div>
      <div className="meter"><div style={{width:(unplanned?0:used)+'%'}}/></div>
      <div className="row caption"><span>{money(s.monthSpent)} spent</span><span>{unplanned?money(s.plan.bills)+' in bills':money(s.monthBudget)+' budget'}</span></div>
    </button>
  </section>
}
export function Chart({data,date,today,select}:{data:Ledger,date:string,today:string,select:(date:string)=>void}){
  const [full,setFull]=useState(false)
  const [focus,setFocus]=useState('')
  const start=full?month(date)+'-01':moveDay(date,-6)
  const count=full?metrics(data,date).days:7
  const values=Array.from({length:count},(_,i)=>{
    const d=moveDay(start,i), v=metrics(data,d)
    return {d,x:d>today?0:v.daySpent,budget:v.daily}
  })
  const active=values.find(v=>v.d===focus)||values.find(v=>v.d===date)!
  const high=Math.max(1,...values.map(v=>Math.max(v.x,v.budget)))
  const total=values.reduce((a,b)=>a+b.x,0)
  return <section className="card chart">
    <div className="row"><h2>Spending</h2><div className="segments" aria-label="Chart range">{['7 days','Month'].map((t,i)=><button key={t} aria-pressed={full===!!i} onClick={()=>{setFull(!!i);setFocus('')}}>{t}</button>)}</div></div>
    <div className="row chartSum"><strong>{money(focus?active.x:total)}</strong><small>{focus?short(active.d):full?long(date):short(start)+' – '+short(date)}</small></div>
    <div className={'bars '+(full?'dense':'')} onPointerLeave={()=>setFocus('')}>
      {active.budget>0&&<div className="guide" style={{bottom:active.budget/high*100+'%'}}/>}
      {values.map(({d,x,budget},i)=><button key={d} onFocus={()=>setFocus(d)} onBlur={()=>setFocus('')} onPointerEnter={()=>setFocus(d)}
        disabled={d>today} onClick={()=>{setFocus('');select(d)}} aria-label={short(d)+' spent '+money(x)} className={(d===active.d?'active ':'')+(x<=0||budget<=0?'neutral':tone(budget-x,budget))}>
        <span style={{height:Math.max(2,x/high*100)+'%'}}/><small>{full?i%5===0&&i<count-1?i+1:'':dateLabel(d,{weekday:'short'})}</small>
      </button>)}
    </div>
    <div className="legend"><i/> {active.budget>0?'Daily target '+money(active.budget):'No daily target'}</div>
  </section>
}
export function Breakdown({stats:s,filter}:{stats:Stats,filter:(key:string)=>void}){
  const cats=s.categories.filter(x=>x.amount!==0).sort((a,b)=>b.amount-a.amount)
  const high=Math.max(...cats.map(x=>Math.abs(x.amount)),1)
  return <section className="card"><h2>By category</h2>{cats.length?cats.map(x=><button className="category" key={x.category} onClick={()=>filter(x.category)}>
    <div className="row"><span>{x.category}</span><b>{money(x.amount)}</b></div>
    <div className="meter"><div style={{width:Math.abs(x.amount)/high*100+'%'}}/></div></button>):<p>Posted spending will appear here.</p>}</section>
}
export function Summary({stats:s}:{stats:Stats}){
  return <section className="card"><h2>Monthly totals</h2>
    <Line text="Purchases & extra outflows" value={s.purchases}/><Line text="Refunds" value={s.refunds} positive/>
    <Line text="Net spending" value={s.monthSpent}/><Line text="Extra income" value={s.earned} positive/>
    {s.plan.income?<><Line text="Flexible budget" value={s.monthBudget}/><Line text={s.monthLeft<0?'Over budget':'Remaining'} value={Math.abs(s.monthLeft)} color={tone(s.monthLeft,s.monthBudget)}/></>:<p>Set take-home pay to see your remaining budget.</p>}
    {!!s.pending&&<p>{money(s.pending)} pending outflows excluded</p>}
  </section>
}
export function Line({text,value,positive,color}:{text:string,value:number,positive?:boolean,color?:string}){
  return <div className="row line"><span>{text}</span><b className={color|| (positive&&value?'positive':'')}>{positive&&value>0?'+':''}{money(value)}</b></div>
}