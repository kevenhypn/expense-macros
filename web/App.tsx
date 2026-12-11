import {useRef,useEffect,useState} from 'react'
import {CalendarDays,ChartNoAxesCombined,ChevronLeft,ChevronRight,Plus,SlidersHorizontal,Wallet,Download,Upload,LockKeyhole,X,ReceiptText,House,Search,Settings2,Check,History} from 'lucide-react-native'
import {GlassTabBar} from '../components/GlassTabBar'
import {dateLabel,moveMonth,moveDay,isoDate,expenseCategories,money,planTotals} from '../lib/budget'
import {sampleData} from '../lib/demo'
import type {Transaction} from '../types'
import {Balance,Chart,Rows,Summary,Breakdown,Line,short,long,label,tone} from './Dashboard'
import {Entry,PlanEditor,Importer,Sheet,draftKey} from './Forms'
import {type Ledger,metrics,empty,month,kind,changePlan,read,write,planAt} from './ledger'
import './theme.css'

const tabs=[{name:'Today',icon:House},{name:'Activity',icon:ReceiptText},{name:'Plan',icon:Wallet}] as const
type Tab=typeof tabs[number]['name']
type Dialog='log'|'plan'|'history'|'data'|'import'|'details'|'day'|'start'
type Notice={message:string,undo?:Ledger}
const names={log:'New transaction',plan:'Monthly plan',history:'Monthly history',data:'Data & backup',import:'Import',details:'Your allowance',day:'Daily activity',start:'Expense Macros'}
const sortRows=(rows:Transaction[])=>[...rows].sort((a,b)=>b.date.localeCompare(a.date))

function download(data:unknown,name:string){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download=name+'.json';document.body.appendChild(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
export default function App(){
  const [storage,setStorage]=useState<ReturnType<typeof read>>()
  const [broken,setBroken]=useState(false)
  const [today,setToday]=useState(isoDate),[date,setDate]=useState(isoDate)
  const [tab,setTab]=useState<Tab>('Today'),[modal,setModal]=useState<Dialog>()
  const [edit,setEdit]=useState<Transaction>()
  const [preview,setPreview]=useState<Ledger>()
  const [draft,setDraft]=useState(''),[error,setError]=useState('')
  const [notice,notify]=useState<Notice>()
  const [filter,setFilter]=useState('All'),[search,setSearch]=useState('')
  const [page,setPage]=useState(1)
  const [year,setYear]=useState(Number(today.slice(0,4)))
  const scroller=useRef<HTMLDivElement>(null)
  const saving=useRef(false)
  useEffect(()=>{
    try{
      const current=read()
      const day=isoDate()
      setToday(day);setDate(day);setStorage(current);setDraft(localStorage.getItem(draftKey)||'')
      if(!current.data.config&&!current.data.transactions.length)setPreview({...sampleData(day),history:{}})
    }catch{setBroken(true)}
  },[])
  useEffect(()=>{
    const tick=()=>{const now=isoDate();if(today!==now){setToday(now);setDate(d=>d===today||d>now?now:d)}}
    const timer=setInterval(tick,30000)
    window.addEventListener('pageshow',tick);document.addEventListener('visibilitychange',tick)
    return ()=>{clearInterval(timer);window.removeEventListener('pageshow',tick);document.removeEventListener('visibilitychange',tick)}
  },[today])
  useEffect(()=>{if(notice){const timer=setTimeout(()=>notify(undefined),notice.undo?10000:3500);return ()=>clearTimeout(timer)}},[notice])
  if(broken)return <div className="app"><main><h1>Couldn’t open this budget</h1><p>The original data is untouched. Check browser storage and try again.</p><button className="primary" onClick={()=>location.reload()}>Retry</button></main></div>
  if(!storage)return <div className="app"/>
  const real=storage.data
  const data=preview||real
  const p=data.config||{monthlyIncome:0,startDate:today,bills:[],savingsGoal:{mode:'fixed' as const,amount:0}}
  const stats=metrics({...data,config:p},date)
  const isToday=today===date
  const rows=sortRows(stats.entries)
  const lastDay=(d:string)=>month(d)===month(today)?today:moveDay(moveMonth(d,1),-1)
  const filtered=rows.filter(x=>(filter==='All'||filter===kind(x)||filter===x.category||filter==='Pending'&&x.pending)&&
    [x.note,x.account,x.date,x.category,kind(x),money(Math.abs(x.amount))].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  function close(){setModal(undefined);setError('');setEdit(undefined)}
  function show(d:Dialog){setError('');setModal(d);notify(undefined);if(d==='history')setYear(Number(date.slice(0,4)))}
  function open(x?:Transaction){setEdit(x);show('log')}
  function jump(t:Tab,d=today){
    setTab(t);setDate(d);setPage(1);setSearch('');setFilter('All');close()
    if(scroller.current)scroller.current.scrollTop=0
  }
  function save(next:Ledger,message:string,undo=false,realSave=false){
    if(saving.current)return false
    saving.current=true
    try{
      if(preview&&!realSave)setPreview(next)
      else{setStorage(write(next,storage!.raw));setPreview(undefined)}
      notify({message,undo:undo?data:undefined});close();return true
    }catch(e){setError((e as Error).message);return false}
    finally{setTimeout(()=>{saving.current=false},240)}
  }
  function updateDraft(s:string){
    setDraft(s)
    try{if(s)localStorage.setItem(draftKey,s);else localStorage.removeItem(draftKey)}
    catch{setError('Draft could not be stored. Keep the editor open.')}
  }
  function changeDate(d:string){if(d<=today&&d>='1900-01-01'){setDate(d);setPage(1)}}
  const plan=planTotals(p)
  const add=()=>open()
  const prefs=()=>show('data')
  const setup=()=>show('plan')
  const history=()=>show('history')
  const go=(d=date)=>jump('Activity',d)
  const numBills=p.bills.length
  const listProps={today,edit:open}
  const daily=rows.filter(t=>t.date===date)
  const planSummary=<section className="card"><div className="row"><h2>Monthly plan</h2><button className="link" onClick={setup}>{draft?'Resume draft':preview?'Create plan':'Edit plan'}</button></div>
    <Line text="Take-home pay" value={plan.income}/>
    <Line text={'Bills ('+numBills+')'} value={-plan.bills}/>
    <Line text={'Savings'+(p.savingsGoal.mode==='percent'?' · '+p.savingsGoal.percent+'%':'')} value={-plan.savings}/>
    {!!plan.income&&<Line text="Flexible budget" value={plan.flex} color={plan.flex<0?'red':'green'}/>}
    <p>{!plan.income?'Income is unset. Bills and purchases are tracked separately.':p.rolloverUnspent?'Adaptive allowance spreads the remaining balance across the days left.':'Fixed allowance divides your flexible budget by the days in the month.'}</p></section>
  const logButton=<button className="primary log" aria-label="Log a transaction" onClick={add}><Plus size={22} strokeWidth={2.5}/><span>Log purchase</span></button>
  return <div className="app" ref={scroller}>
    <header><div className="row headerInner">
      <button className="brand" onClick={()=>jump('Today')}><span className="mark"><i/><i/><i/></span>Expense Macros</button>
      <nav>{tabs.map(({name,icon:Icon})=><button key={name} aria-current={name===tab?'page':undefined} onClick={()=>jump(name)}><Icon size={18}/>{name}</button>)}</nav>
      <div className="inline">{logButton}<button className="icon" aria-label="Data and settings" onClick={prefs}><Settings2 size={21}/></button></div>
    </div></header>
    <main>
      {preview&&<div className="row preview"><span>Sample budget · unsaved</span><button onClick={setup}>{draft?'Resume draft':'Set up my plan'}</button></div>}
      {!preview&&draft&&<div className="row preview"><span>{draft?'Unfinished monthly plan':'Take-home pay not set'}</span><button onClick={setup}>{draft?'Resume':'Set income'}</button></div>}
      <div className="row heading">
        <h1>{tab==='Today'?label(date,today):tab}</h1>
        {tab==='Plan'?<button className="link" onClick={history}><History size={18}/>History</button>:<div className="dateNav">
          <button className="icon" aria-label="Previous" onClick={()=>changeDate(tab==='Today'?moveDay(date,-1):lastDay(moveMonth(date,-1)))}><ChevronLeft size={19}/></button>
          {tab==='Today'?<label className="dateControl"><CalendarDays size={17}/>{dateLabel(date,{weekday:'short',month:'short',day:'numeric'})}<input type="date" aria-label="Select date" min="1900-01-01" max={today} value={date} onChange={e=>changeDate(e.target.value)}/></label>:
          <button className="dateControl" onClick={history}><CalendarDays size={17}/>{long(date)}</button>}
          <button className="icon" aria-label="Next" disabled={tab==='Today'?isToday:month(date)===month(today)} onClick={()=>changeDate(tab==='Today'?moveDay(date,1):lastDay(moveMonth(date,1)))}><ChevronRight size={19}/></button>
        </div>}
      </div>
      {tab==='Today'&&<div className="grid">
        <div className="stack">
          <Balance stats={stats} date={date} today={today} go={()=>go()} info={()=>show('details')} setup={setup}/>
          <Chart data={{...data,config:p}} date={date} today={today} select={d=>{setDate(d);show('day')}}/>
        </div>
        <div className="stack">
          <section className="card recent"><div className="row"><h2>{isToday?'Recent activity':'Daily activity'}</h2><button className="link" onClick={()=>go()}>See all</button></div>
            <Rows items={isToday?rows.slice(0,5):daily} {...listProps} add={add}/>
          </section>
          <section className="card mini"><div className="row"><h2>Monthly plan</h2><button className="link" onClick={()=>jump('Plan')}>View plan</button></div>
            <div className="miniGrid">{[['Income',plan.income],['Bills',plan.bills],['Savings',plan.savings]].map(([key,v])=><div key={key}><small>{key}</small><b>{!v&&key!=='Bills'?'Unset':money(+v)}</b></div>)}</div>
          </section>
        </div>
      </div>}
      {tab==='Activity'&&<div className="grid activity">
        <div className="stack"><Summary stats={stats}/><Breakdown stats={stats} filter={k=>{setFilter(k);setSearch('');setPage(1);document.getElementById('entries')?.scrollIntoView()}}/></div>
        <section className="card" id="entries"><div className="row"><h2>Transactions</h2><button className="link" onClick={()=>show('import')}><Upload size={16}/>Import</button></div>
          <input type="search" value={search} placeholder="Search this month" aria-label="Search transactions" onChange={e=>{setSearch(e.target.value);setPage(1)}}/>
          <div className="chips">{['All','Purchase','Refund','Income','Pending',...expenseCategories].map(k=><button key={k} aria-pressed={filter===k} onClick={()=>{setFilter(k);setPage(1)}}>{k}</button>)}</div>
          <small>{filtered.length} {filtered.length===1?'entry':'entries'}</small>
          <Rows items={filtered.slice(0,page*40)} {...listProps} add={rows.length?undefined:add}/>
          {filtered.length>page*40&&<button className="secondary" onClick={()=>setPage(page+1)}>Show more</button>}
        </section>
      </div>}
      {tab==='Plan'&&<div className="grid">
        <div className="stack">{planSummary}<section className="card stack"><h2>Manage data</h2><button className="secondary" onClick={prefs}><LockKeyhole size={17}/>Backup & import</button><small>Saved only in this browser or Home Screen installation.</small></section></div>
        <section className="card"><div className="row"><h2>Recurring bills</h2><button className="link" onClick={setup}>{preview?'Set up':'Edit'}</button></div>
          <p>Reserved once each month. Only log additional bills as transactions.</p>
          {p.bills.map(b=><Line key={b.id} text={b.name} value={b.amount}/>)}
          <Line text="Total reserved" value={plan.bills}/>
        </section>
      </div>}
      {error&&!modal&&<p role="alert" className="red">{error}</p>}
    </main>
    <footer><GlassTabBar tabs={tabs} active={tab} height={66} bottom={0} onSelect={t=>jump(t)}/>{logButton}</footer>
    {notice&&<div className="notice" role="status"><Check size={17}/>{notice.message}{notice.undo&&<button className="link" onClick={()=>save(notice.undo!,'Restored')}>Undo</button>}<button className="icon" onClick={()=>notify(undefined)} aria-label="Dismiss"><X size={16}/></button></div>}
    {modal&&<Sheet key={modal} title={edit?'Edit transaction':names[modal]} close={close} error={error}>
      {modal==='log'&&<Entry data={{...data,config:p}} entry={edit} date={date} today={today} save={x=>{
        const transactions=edit?data.transactions.map(t=>t.id===x.id?x:t):[x,...data.transactions]
        if(save({...data,transactions},edit?'Changes saved':kind(x)+' added',true)){setDate(x.date);setSearch('');setFilter('All')}
      }} remove={()=>save({...data,transactions:data.transactions.filter(t=>t.id!==edit?.id)},'Entry deleted',true)}/>}
      {modal==='plan'&&<PlanEditor draft={draft} update={updateDraft} plan={real.config} today={today} save={next=>{
        if(save(changePlan(real,next,today),'Plan saved',false,true)){updateDraft('');jump(real.config?'Plan':'Today')}
      }}/>}
      {modal==='day'&&<><h3>{short(date)} · {money(stats.daySpent)} net</h3><Rows items={daily} {...listProps} add={add}/><button className="primary" onClick={add}>Log for {short(date)}</button></>}
      {modal==='details'&&!stats.plan.income&&<><p>Enter your monthly take-home pay to calculate your allowance after bills and savings. You can keep logging purchases without a target.</p><button className="primary" onClick={setup}>Open monthly plan</button></>}
      {modal==='details'&&!!stats.plan.income&&<><Line text="Flexible budget" value={stats.plan.flex}/><Line text="Extra income" value={stats.earned}/><Line text="Net monthly spend" value={stats.monthSpent}/><Line text="Monthly balance" value={stats.monthLeft}/><p>{planAt({...data,config:p},date).rolloverUnspent?'The adaptive target spreads the balance before today’s purchases across the remaining days, including today.':'The fixed target divides your flexible budget and extra income to date across the month.'} The amount available is capped at the balance as of that day. Pending entries are excluded.</p><Line text="Day target" value={stats.daily}/><Line text="Net daily spend" value={stats.daySpent}/><Line text="Available" value={stats.available}/><button className="secondary" onClick={()=>show('day')}>Review day</button></>}
      {modal==='history'&&<><div className="row"><button className="icon" aria-label="Previous year" disabled={year<=1900} onClick={()=>setYear(year-1)}><ChevronLeft/></button><b>{year}</b><button className="icon" aria-label="Next year" disabled={year>=Number(today.slice(0,4))} onClick={()=>setYear(year+1)}><ChevronRight/></button></div>
        {Array.from({length:12},(_,i)=>year+'-'+String(12-i).padStart(2,'0')+'-01').filter(d=>d<=today).map(d=>{
          const s=metrics({...data,config:p},d)
          return <button key={d} className="entry" onClick={()=>go(lastDay(d))}><span className="entryName">{dateLabel(d,{month:'long'})}<small>{s.entries.length} entries</small></span><b>{money(s.monthSpent)} net</b><ChevronRight size={16}/></button>})}</>}
      {modal==='data'&&<div className="stack"><p>This installation stores your budget locally. Export a backup before changing devices or removing the app. Keep the file private.</p>
        <button className="secondary" disabled={!real.config} onClick={()=>download(real,'Expense-Macros-'+today)}><Download size={18}/>Export JSON backup</button>
        <button className="secondary" onClick={()=>show('import')}><Upload size={18}/>Import entries or backup</button>
        <button className="secondary" onClick={history}>Monthly history</button>
        <small>On iPhone, use Safari’s Share menu and choose Add to Home Screen. Keep using the same installation to access its saved data.</small></div>}
      {modal==='import'&&<><small>{preview?'Imports go to your own ledger. Sample entries are excluded.':'Matching entries are skipped. A posted match clears a pending entry.'}</small><Importer data={real} today={today} apply={(next,d)=>{if(save(next,'Import saved',!preview,true))go(d>today?today:d)}}/></>}
    </Sheet>}
  </div>
}