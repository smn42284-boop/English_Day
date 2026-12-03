import { describe,it,expect } from 'vitest';
import { demoPosts, demoComments, chronological, validateSentence, validateContent, tvComments, PAGE_SIZE, filterContent } from '@/services/thrive-api';
import type { ContentInput } from '@/types/thrive';
const input:ContentInput={content:'Test',category:'WOD',pronunciation:'',partOfSpeech:'Noun',definition:'A test definition.',example:'A test sentence.',date:'2026-12-03',status:'Draft'};
describe('THRIVE learning rules',()=>{
 it('allows only one word per publication date',()=>{expect(validateContent(input,demoPosts)).toContain('A WOD already exists');});
 it('allows only one phrase per publication date',()=>{expect(validateContent({...input,category:'POD'},demoPosts)).toContain('A POD already exists');});
 it('allows a word and a phrase on the same date',()=>{expect(validateContent({...input,category:'POD'},demoPosts.filter(p=>p.category==='WOD'))).toBeNull();});
 it('allows an existing item to retain its date while being edited',()=>{expect(validateContent(input,demoPosts,'w1')).toBeNull();});
 it('validates a target word without modifying the original sentence',()=>{const sentence='That is PLAUSIBLE. Plausible, indeed!';expect(validateSentence(sentence,'Plausible')).toBeNull();expect(sentence).toBe('That is PLAUSIBLE. Plausible, indeed!');});
 it('returns the required validation error for an invalid sentence',()=>{expect(validateSentence('Hello team.','Plausible')).toBe("Your sentence doesn't include the word or phrase. Please try again.");});
 it('orders the feed by publication date, newest first',()=>{expect(chronological(demoPosts.filter(p=>p.status==='Published')).map(p=>p.date)).toEqual(['2026-12-03','2026-12-03','2026-12-02','2026-12-02','2026-12-01','2026-12-01','2026-11-30','2026-11-30']);});
 it('excludes hidden sentences from the TV wall',()=>{const first=demoComments[0];if(!first)throw new Error('Missing fixture');expect(tvComments([{...first,hidden:true},...demoComments.slice(1)]).map(c=>c.id)).not.toContain('c1');});
 it('prioritizes TV comments by likes and then recency',()=>{const first=demoComments[0];if(!first)throw new Error('Missing fixture');expect(tvComments([{...first,id:'old',likes:10,date:'2026-12-02T08:00:00Z'},{...first,id:'recent',likes:10,date:'2026-12-03T08:00:00Z'},{...first,id:'popular',likes:20}]).map(c=>c.id)).toEqual(['popular','recent','old']);});
 it('uses 15 content rows per page',()=>{expect(PAGE_SIZE).toBe(15);});
 it('keeps WOD and POD searches independent',()=>{expect(filterContent(demoPosts,{search:'',category:'WOD',status:'Published',start:'',end:''}).map(p=>p.category)).toEqual(['WOD','WOD','WOD','WOD']);});
});
