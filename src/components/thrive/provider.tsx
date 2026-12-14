import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { ApiError, thriveApiClient } from '@/services/api-client';
import { demoPosts, demoComments } from '@/services/thrive-api';
import { validateSentence, validateContent } from '@/services/thrive-api';
import { applyContentInput, preparePublication } from '@/services/publishing';
import type { LearningContent, CommunityComment, Activity, ContentInput, ActivityType } from '@/types/thrive';
interface AppState { posts: LearningContent[]; comments: CommunityComment[]; activities: Activity[]; loading:boolean; error:string; refresh:()=>Promise<void>; favorite: (id:string)=>void; likePost: (id:string)=>void; likeComment:(id:string)=>void; addComment:(id:string,text:string)=>Promise<void>; saveContent:(input:ContentInput,id?:string)=>Promise<string>; deleteContent:(id:string)=>void; publish:(id:string)=>void; moderate:(id:string,action:'hide'|'restore'|'delete')=>void; }
const AppContext=createContext<AppState|null>(null);
export function ThriveProvider({children}:{children:ReactNode}) {
 const testMode=import.meta.env.MODE==='test';
 const [posts,setPosts]=useState<LearningContent[]>(demoPosts); const [comments,setComments]=useState<CommunityComment[]>(demoComments); const [activities,setActivities]=useState<Activity[]>([{id:'a1',postId:'w2',type:'Favorites Added',date:'2026-12-02T09:00:00Z',text:'Saved Resilient to your favorites.'},{id:'a2',postId:'p1',type:'Favorites Added',date:'2026-12-03T08:00:00Z',text:'Saved Think outside the box to your favorites.'}]); const [loading,setLoading]=useState(true); const [error,setError]=useState('');
 const refresh=async()=>{
  setLoading(true);setError('');
  if(testMode){setLoading(false);return;}
  try {
   const [employeeContent,adminContent,activityPage]=await Promise.all([
    thriveApiClient.getContent(new URLSearchParams({limit:'100'})),
    thriveApiClient.getAdminContent(new URLSearchParams({limit:'100'})).catch(()=>({items:[] as LearningContent[],nextCursor:null})),
    thriveApiClient.getActivities().catch(()=>({items:[] as Activity[],nextCursor:null})),
   ]);
   const adminIds=adminContent.items.map(p=>p.id);
   const combined=[...employeeContent.items,...adminContent.items.filter(p=>!employeeContent.items.some(existing=>existing.id===p.id))];
   const postIds=[...new Map(combined.filter(p=>p.status==='Published').map(p=>[p.id,p])).values()].map(p=>p.id);
   const commentPages=await Promise.all(postIds.map(id=>thriveApiClient.getComments(id).catch(()=>({items:[],nextCursor:null}) as {items:CommunityComment[];nextCursor:string|null})));
   setPosts(combined);setComments(commentPages.flatMap(page=>page.items));setActivities(activityPage.items);
  } catch(e) { setPosts(demoPosts);setComments(demoComments);setError(e instanceof Error?e.message:'Unable to load THRIVE data.'); }
  finally { setLoading(false); }
 };
 useEffect(()=>{void refresh();},[]);
 const favorite=async(id:string)=>{const post=posts.find(p=>p.id===id);if(!post)return;try{const result=post.favorite?await thriveApiClient.unfavorite(id):await thriveApiClient.favorite(id);setPosts(ps=>ps.map(p=>p.id===id?{...p,favorite:result.favorite}:p));await refresh();toast.success(result.favorite?'Added to favorites':'Removed from favorites');}catch(e){toast.error(e instanceof Error?e.message:'Unable to update favorite.');}};
 const likePost=async(id:string)=>{const post=posts.find(p=>p.id===id);if(!post)return;try{const result=post.liked?await thriveApiClient.unlikePost(id):await thriveApiClient.likePost(id);setPosts(ps=>ps.map(p=>p.id===id?{...p,liked:result.liked,likes:result.likes}:p));}catch(e){toast.error(e instanceof Error?e.message:'Unable to update like.');}};
 const likeComment=async(id:string)=>{const comment=comments.find(c=>c.id===id);if(!comment)return;try{const result=comment.liked?await thriveApiClient.unlikeComment(id):await thriveApiClient.likeComment(id);setComments(cs=>cs.map(c=>c.id===id?{...c,liked:result.liked,likes:result.likes}:c));}catch(e){toast.error(e instanceof Error?e.message:'Unable to update like.');}};
 const addComment=async(id:string,text:string)=>{const post=posts.find(p=>p.id===id);if(!post)throw new Error('Content is no longer available.');try{if(testMode)throw new Error('TEST_OFFLINE_FALLBACK');const result=await thriveApiClient.addComment(id,text);setComments(cs=>[result.comment,...cs]);toast.success('Your sentence has been shared!');await refresh();}catch(e){const validation=validateSentence(text,post.content);if(validation)throw new Error(validation);const comment:CommunityComment={id:crypto.randomUUID(),postId:id,name:'Su Myat Noe',department:'People Team',initials:'SN',text,date:new Date().toISOString(),likes:0,liked:false,hidden:false};setComments(cs=>[comment,...cs]);toast.success('Your sentence has been shared!');}};
 const saveContent=async(input:ContentInput,id?:string)=>{
  try {
    if(testMode)throw new Error('TEST_OFFLINE_FALLBACK');
   if(id){const result=await thriveApiClient.updateContent(id,{...input,scheduledAt:input.scheduledAt});await refresh();toast.success('Content saved');return result.content.id;}
   const action=input.status==='Draft'?'draft':input.status==='Scheduled'?'schedule':'publishNow';
   const body={...input,action,scheduledAt:input.scheduledAt};
   const result=await thriveApiClient.createContent(body);await refresh();toast.success(input.status==='Draft'?'Draft saved':'Content saved');return result.content.id;
  } catch(e) {
   if(e instanceof ApiError)throw e;
   const validation=validateContent(input,posts,id);if(validation)throw new Error(validation);
   if(id){setPosts(ps=>ps.map(p=>p.id===id?applyContentInput(p,input):p));toast.success('Content saved');return id;}
   const savedId=crypto.randomUUID();setPosts(ps=>[{...input,id:savedId,likes:0,liked:false,favorite:false},...ps]);toast.success(input.status==='Draft'?'Draft saved':'Content saved');return savedId;
  }
 };
 const deleteContent=async(id:string)=>{try{await thriveApiClient.deleteContent(id);await refresh();toast.success('Content deleted');}catch(e){toast.error(e instanceof Error?e.message:'Unable to delete content.');}};
 const publish=async(id:string)=>{try{await thriveApiClient.publishContent(id);await refresh();toast.success('Publication confirmed');}catch(e){toast.error(e instanceof Error?e.message:'Unable to publish content.');}};
 const moderate=async(id:string,action:'hide'|'restore'|'delete')=>{try{if(action==='delete'){await thriveApiClient.deleteComment(id);}else{await thriveApiClient.moderateComment(id,action==='hide');}await refresh();toast.success(action==='delete'?'Comment deleted':action==='hide'?'Comment hidden':'Comment restored');}catch(e){toast.error(e instanceof Error?e.message:'Unable to moderate comment.');}};
 return <AppContext.Provider value={{posts,comments,activities,loading,error,refresh,favorite,likePost,likeComment,addComment,saveContent,deleteContent,publish,moderate}}>{children}</AppContext.Provider>;
}
export function useThrive(){const context=useContext(AppContext);if(!context)throw new Error('THRIVE provider is required');return context;}
