import { createFileRoute } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { Dice5, MessageCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmployeeLayout, Welcome, SearchBar, EmptyState } from '@/components/thrive/shared';
import { FeedSidebar, PostWithCommunity } from '@/components/thrive/learning';
import { useThrive } from '@/components/thrive/provider';
import { chronological } from '@/services/thrive-api';
import { pageHead } from '@/services/metadata';
import type { Category } from '@/types/thrive';
import dice from '@/assets/thrive-dice.png.asset.json';

export const Route = createFileRoute('/')({
  head:()=>pageHead('My English Day', 'Learn today’s word and phrase, share a sentence, and grow together with your fellow Conquerors.'),
  validateSearch:(search:Record<string,unknown>):{post?:string}=>typeof search['post']==='string'?{post:search['post']}:{},
  component: Index,
});
function Index(){
 const {posts}=useThrive();const {post:postId}=Route.useSearch();const [category,setCategory]=useState<Category>('WOD');const [searches,setSearches]=useState({WOD:'',POD:''});
 useEffect(()=>{const requested=posts.find(p=>p.id===postId);if(requested)setCategory(requested.category);},[postId,posts]);
 useEffect(()=>{if(!postId)return;const timer=setTimeout(()=>document.getElementById(`post-${postId}`)?.scrollIntoView({behavior:'smooth',block:'center'}),150);return ()=>clearTimeout(timer);},[postId,category]);
 const feed=chronological(posts.filter(p=>p.category===category&&p.status==='Published'));const today=feed[0];const history=feed.slice(1).filter(p=>`${p.content} ${p.definition}`.toLowerCase().includes(searches[category].toLowerCase()));
 return <EmployeeLayout><Welcome/><section className="daily-banner"><div><div className="eyebrow">A LITTLE ENGLISH. A LITTLE MORE CONFIDENCE.</div><h2>My English Day.<br/>Your everyday advantage.</h2><p>Learn something new. Put it into words. Make it yours.</p></div><img className="banner-dice" src={dice.url} alt="A white die and a red die from the THRIVE artwork"/><span className="banner-spark" aria-hidden="true">✦</span><span className="banner-bottom">ONE WORD. ONE PHRASE. ENDLESS POSSIBILITIES.</span><span className="banner-corner" aria-hidden="true"/></section><div className="learning-tabs" role="tablist" aria-label="Learning category"><Button variant="ghost" role="tab" aria-selected={category==='WOD'} className={category==='WOD'?'tab-wod':''} onClick={()=>setCategory('WOD')}><Dice5/>Word of the Day{category==='WOD'&&<span className="tab-dot"/>}</Button><Button variant="ghost" role="tab" aria-selected={category==='POD'} className={category==='POD'?'tab-pod':''} onClick={()=>setCategory('POD')}><MessageCircle/>Phrase of the Day{category==='POD'&&<span className="tab-dot"/>}</Button></div><div className={`feed-grid ${category==='POD'?'pod':''}`}><div className="min-w-0"><div className="section-heading"><h2><Sparkles className="size-4"/>Today’s little discovery</h2><span className="pick-label">{category==='WOD'?'TODAY’S PICK':'SAY IT TODAY'}</span></div>{today?<PostWithCommunity key={today.id} post={today}/>:<EmptyState title="A new discovery is on its way"/>}<div className="historical-heading"><h2>Keep the learning going</h2><span>Previous {category==='WOD'?'words':'phrases'}</span></div><SearchBar value={searches[category]} onChange={value=>setSearches(s=>({...s,[category]:value}))} placeholder={`Search previous ${category==='WOD'?'words':'phrases'}…`}/><div className="history-list">{history.map(p=><PostWithCommunity post={p} key={p.id} compact={p.id!==postId}/>)}{history.length===0&&<EmptyState title="No discoveries found" description="Try a different word or clear your search."/>}</div></div><FeedSidebar/></div></EmployeeLayout>;
}
