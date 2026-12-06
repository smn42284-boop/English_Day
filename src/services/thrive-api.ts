import type { LearningContent, CommunityComment, ContentInput, ContentFilters } from '@/types/thrive';
export const DEMO_DATE = '2026-12-03';
export const PAGE_SIZE = 15;
export const demoPosts: LearningContent[] = [
  { id:'w1', content:'Plausible', category:'WOD', pronunciation:'/ˈplɔː.zə.bəl/', partOfSpeech:'Adjective', definition:'Seeming reasonable or likely to be true.', example:'That’s a plausible explanation for the delay.', date:DEMO_DATE, status:'Published', likes:42, liked:false, favorite:false },
  { id:'p1', content:'Think outside the box', category:'POD', pronunciation:'', partOfSpeech:'', definition:'To think creatively and come up with ideas beyond the usual ways of doing things.', example:'Let’s think outside the box to find a better solution.', date:DEMO_DATE, status:'Published', likes:38, liked:false, favorite:true },
  { id:'w2', content:'Resilient', category:'WOD', pronunciation:'/rɪˈzɪl.i.ənt/', partOfSpeech:'Adjective', definition:'Able to recover quickly from challenges or difficult situations.', example:'Our resilient team found a way forward together.', date:'2026-12-02', status:'Published', likes:36, liked:false, favorite:true },
  { id:'p2', content:'On the same page', category:'POD', pronunciation:'', partOfSpeech:'', definition:'To share the same understanding or agree on a plan.', example:'Let’s make sure we’re on the same page before the meeting.', date:'2026-12-02', status:'Published', likes:29, liked:false, favorite:false },
  { id:'w3', content:'Collaborate', category:'WOD', pronunciation:'/kəˈlæb.ə.reɪt/', partOfSpeech:'Verb', definition:'To work together with someone to achieve a shared goal.', example:'We collaborate across teams to make great things happen.', date:'2026-12-01', status:'Published', likes:31, liked:false, favorite:false },
  { id:'p3', content:'Go the extra mile', category:'POD', pronunciation:'', partOfSpeech:'', definition:'To make more effort than is expected.', example:'Our team will go the extra mile for our customers.', date:'2026-12-01', status:'Published', likes:24, liked:false, favorite:false },
  { id:'w4', content:'Initiative', category:'WOD', pronunciation:'/ɪˈnɪʃ.ə.tɪv/', partOfSpeech:'Noun', definition:'The ability to act and make decisions without being told what to do.', example:'She showed initiative by organizing the team discussion.', date:'2026-11-30', status:'Published', likes:27, liked:false, favorite:false },
  { id:'p4', content:'Break the ice', category:'POD', pronunciation:'', partOfSpeech:'', definition:'To make people feel more relaxed in a new situation.', example:'A friendly question can break the ice at a meeting.', date:'2026-11-30', status:'Published', likes:20, liked:false, favorite:false },
  { id:'w5', content:'Empower', category:'WOD', pronunciation:'/ɪmˈpaʊ.ər/', partOfSpeech:'Verb', definition:'To give someone the confidence or authority to do something.', example:'We empower our colleagues to share new ideas.', date:'2026-12-04', status:'Scheduled', likes:0, liked:false, favorite:false },
  { id:'p5', content:'A fresh perspective', category:'POD', pronunciation:'', partOfSpeech:'', definition:'A new way of looking at a situation.', example:'Your idea gives us a fresh perspective.', date:'2026-12-04', status:'Draft', likes:0, liked:false, favorite:false },
];
export const demoComments: CommunityComment[] = [
  {id:'c1',postId:'w1',name:'May Thiri',department:'Commercial',initials:'MT',text:'The proposal sounds plausible after reviewing the numbers.',date:'2026-12-03T08:00:00Z',likes:24,liked:false,hidden:false},
  {id:'c2',postId:'w1',name:'Ko Aung',department:'Supply Chain',initials:'KA',text:'It’s plausible that a small change can make a big difference.',date:'2026-12-03T07:50:00Z',likes:18,liked:false,hidden:false},
  {id:'c3',postId:'w1',name:'Su Su',department:'People Team',initials:'SS',text:'It’s a plausible idea. Let’s explore it further!',date:'2026-12-03T07:45:00Z',likes:12,liked:false,hidden:false},
  {id:'c4',postId:'p1',name:'Nay Lin',department:'Operations',initials:'NL',text:'We need to think outside the box to improve our process.',date:'2026-12-03T07:30:00Z',likes:22,liked:false,hidden:false},
  {id:'c5',postId:'w2',name:'May Thiri',department:'Commercial',initials:'MT',text:'A resilient team turns every challenge into an opportunity.',date:'2026-12-02T08:00:00Z',likes:16,liked:false,hidden:false},
];
export function chronological(posts: LearningContent[]) { return [...posts].sort((a,b)=>b.date.localeCompare(a.date)); }
export function filterContent(posts: LearningContent[], filters: ContentFilters) { return chronological(posts).filter(p=>(!filters.search || `${p.content} ${p.definition}`.toLowerCase().includes(filters.search.toLowerCase())) && (!filters.category || p.category===filters.category) && (!filters.status || p.status===filters.status) && (!filters.start || p.date>=filters.start) && (!filters.end || p.date<=filters.end)); }
export function validateSentence(sentence: string, target: string) { return sentence.toLowerCase().includes(target.toLowerCase()) ? null : "Your sentence doesn't include the word or phrase. Please try again."; }
export function validateContent(input: ContentInput, posts: LearningContent[], editId?: string) { if(!input.content.trim() || !input.definition.trim() || !input.example.trim() || !input.date) return 'Please complete all required fields.'; if(posts.some(p=>p.id!==editId && p.category===input.category && p.date===input.date && p.status!=='Archived')) return `A ${input.category} already exists for this publication date. Choose another date.`; return null; }
export function tvComments(comments: CommunityComment[]) { return [...comments].filter(c=>!c.hidden).sort((a,b)=>b.likes-a.likes || b.date.localeCompare(a.date)); }
// Replace this adapter with the Node.js REST API. No network or persistence is implied.
export const thriveApi = {
  async addComment(text: string, target: string) { const error=validateSentence(text,target); if(error) throw new Error(error); return { text }; },
  async saveContent(input: ContentInput, posts: LearningContent[], editId?: string) { const error=validateContent(input,posts,editId); if(error) throw new Error(error); return input; },
  async refreshDisplay(posts: LearningContent[], comments: CommunityComment[]) { return {posts,comments}; },
};
export function exportCsv(name: string, rows: (string | number)[][]) { const csv=rows.map(row=>row.map(v=>`"${String(v).replaceAll('"','""')}"`).join(',')).join('\r\n'); const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'})); const link=document.createElement('a'); link.href=url; link.download=`thrive-demo-${name}.csv`; link.click(); URL.revokeObjectURL(url); }
