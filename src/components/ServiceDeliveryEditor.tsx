import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Plus, Trash2 } from 'lucide-react';
import { calculationFields, configFor, sourceFor } from '@/lib/service-rules';
export function ServiceDeliveryEditor({form,setForm}:{form:any;setForm:(v:any)=>void}) {
 const c=configFor(form); const set=(patch:any)=>setForm({...form,delivery_config:{...c,...patch}});
 const selectClass='w-full rounded-md border border-border bg-background p-2 text-sm';
 return <div className="space-y-3 md:col-span-6">
 <div className="grid gap-3 sm:grid-cols-3"><div><Label>Calculation field</Label><select className={selectClass} value={sourceFor(form)} onChange={e=>setForm({...form,calculation_field:e.target.value,required_fields:e.target.value.endsWith('_upload')?[...new Set([...(form.required_fields||[]),e.target.value])]:form.required_fields,optional_fields:(form.optional_fields||[]).filter((f:string)=>f!==e.target.value)})}>{calculationFields.map(f=><option key={f} value={f}>{f.replaceAll('_',' ')}</option>)}</select></div>
 <div><Label>Delivery</Label><select className={selectClass} value={c.mode} onChange={e=>set({mode:e.target.value,tiers:c.tiers.length?c.tiers:[{from:1,to:5000,days:c.days}]})}>{['fixed','dynamic','special'].map(m=><option key={m}>{m}</option>)}</select></div>
 <div><Label>Unit</Label><select className={selectClass} value={c.unit} onChange={e=>set({unit:e.target.value})}>{['words','pages','minutes','uploaded pages','slides','emails','designs','design concepts','months'].map(u=><option key={u}>{u}</option>)}</select></div></div>
 {c.mode!=='dynamic' && <div><Label>{c.mode==='special'?'Days per selected unit':'Delivery days'}</Label><Input type="number" min={1} value={c.days} onChange={e=>set({days:Number(e.target.value)})}/></div>}
 {c.mode==='dynamic' && <div className="space-y-2"><p className="text-xs text-muted-foreground">Set the first few ranges only. Larger orders keep following the same pattern automatically.</p>{c.tiers.map((t,i)=><div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2">{(['from','to','days'] as const).map(k=><div key={k}><Label>{k}</Label><Input type="number" min={1} value={t[k]} onChange={e=>set({tiers:c.tiers.map((row,j)=>i===j?{...row,[k]:Number(e.target.value)}:row)})}/></div>)}<Button className="self-end" variant="ghost" size="icon" aria-label="Remove delivery range" onClick={()=>set({tiers:c.tiers.filter((_,j)=>j!==i)})}><Trash2 className="h-4 w-4"/></Button></div>)}<Button variant="outline" size="icon" aria-label="Add delivery range" onClick={()=>{const last=c.tiers.at(-1);const prev=c.tiers.at(-2);const size=last?last.to-last.from+1:10;const step=last&&prev?Math.max(1,last.days-prev.days):c.days;set({tiers:[...c.tiers,{from:(last?.to||0)+1,to:(last?.to||0)+size,days:(last?.days||0)+step}]});}}><Plus className="h-4 w-4"/></Button></div>}
 <div><Label>Maximum order size</Label><Input type="number" min={1} value={c.max??''} onChange={e=>set({max:e.target.value?Number(e.target.value):null})}/></div>
 </div>;
}
