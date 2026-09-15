import { z } from 'zod';
import { DELIVERY_RULES } from './delivery';
import { UPLOADED_PAGES_SLUGS, countWords } from './pricing';
export const calculationFields = ['fixed','length','input_text','document_upload','file_upload','spreadsheet_upload','audio_upload','video_upload','pages_selected','plan_duration'] as const;
export const deliverySchema = z.object({
  mode: z.enum(['fixed','dynamic','special']), unit: z.string().min(1),
  days: z.number().int().positive(), max: z.number().int().positive().nullable(),
  tiers: z.array(z.object({ from: z.number().int().positive(), to: z.number().int().positive(), days: z.number().int().positive() })),
}).superRefine((v, ctx) => {
  if (v.mode !== 'dynamic') return;
  let next = 1;
  for (const t of v.tiers) { if(t.from !== next || t.to < t.from) ctx.addIssue({code:'custom',message:'Delivery ranges must be consecutive and non-overlapping'}); next=t.to+1; }
  // Only the opening ranges are stored. Anything larger follows the same pattern.
  if(!v.tiers.length) ctx.addIssue({code:'custom',message:'Add at least one delivery range'});
});
export type DeliveryConfig = z.infer<typeof deliverySchema>;
type Service = {slug:string; pricing_model:string; required_fields?:string[]; calculation_field?:string|null; delivery_days:number; delivery_config?:unknown};
export function sourceFor(s: Service): string {
 if(s.calculation_field) return s.calculation_field;
 if(s.pricing_model==='per_project') return 'fixed';
 if(UPLOADED_PAGES_SLUGS.has(s.slug)) return s.required_fields?.find(f=>['document_upload','file_upload','spreadsheet_upload'].includes(f)) ?? 'document_upload';
 if(s.pricing_model==='per_minute') return s.required_fields?.find(f=>['video_upload','audio_upload'].includes(f)) ?? 'length';
 if(s.pricing_model==='per_word' && !s.required_fields?.includes('length')) return 'input_text';
 return s.required_fields?.includes('length') ? 'length' : 'fixed';
}
// Only the first few ranges are stored. They set the pattern (range size and the
// days step) and everything above the last range follows that same pattern.
export const TIER_PREVIEW_COUNT = 5;
export function configFor(s: Service): DeliveryConfig {
 const parsed=deliverySchema.safeParse(s.delivery_config); if(parsed.success) return parsed.data;
 const r=DELIVERY_RULES[s.slug];
 if(!r) return {mode:'fixed',unit:'pages',days:s.delivery_days,max:null,tiers:[]};
 const count=Math.min(TIER_PREVIEW_COUNT,Math.ceil(r.max/r.step));
 return {mode:'dynamic',unit:r.unit,days:r.baseDays,max:r.max,tiers:Array.from({length:count},(_,i)=>({from:i*r.step+1,to:Math.min((i+1)*r.step,r.max),days:r.baseDays+i*r.incrementDays}))};
}
/** Days for a quantity past the last stored range, by continuing its pattern. */
function extrapolateDays(tiers:DeliveryConfig['tiers'],q:number,fallback:number):number {
 const last=tiers.at(-1); if(!last) return fallback;
 const previous=tiers.at(-2);
 const size=Math.max(1,last.to-last.from+1);
 const step=previous?Math.max(1,last.days-previous.days):Math.max(1,last.days);
 return last.days+Math.ceil((q-last.to)/size)*step;
}
export function selectedPages(raw?:string): string[] { try {const a=JSON.parse(raw||'[]'); return Array.isArray(a)? [...new Set(a.filter((v:unknown)=>typeof v==='string'&&v.trim()).map((v:string)=>v.trim()))] as string[]:[];} catch{return [];} }
export function serviceQuantity(s:Service, input:{length?:number;inputText?:string;extras?:Record<string,string>;attachments?:{field:string;durationMinutes?:number;pageCount?:number}[]}):number {
 const source=sourceFor(s);
 if(source==='fixed') return 1;
 if(source==='pages_selected') return selectedPages(input.extras?.pages_selected).length;
 if(source==='plan_duration') { const n=parseInt(input.extras?.plan_duration||'0'); return n>=1&&n<=6?n:0; }
 if(source==='length') return Math.max(0,Math.round(input.length||0));
 if(source==='input_text') return countWords((input.inputText||'').replace(/<[^>]*>/g,' '));
 const files=(input.attachments||[]).filter(a=>a.field===source);
 if(files.length!==1) return 0;
 return source==='audio_upload'||source==='video_upload' ? files[0].durationMinutes||0 : files[0].pageCount||0;
}
export function serviceDays(s:Service,q:number) {
 const c=configFor(s);
 if(c.mode==='fixed') return c.days;
 if(c.mode==='special') return c.days*q;
 return c.tiers.find(t=>q>=t.from&&q<=t.to)?.days ?? extrapolateDays(c.tiers,q,c.days);
}
export function serviceSizeError(s:Service,q:number) {const c=configFor(s);return c.max&&q>c.max?`Maximum order size is ${c.max} ${c.unit}`:null;}
