import { createContext, useContext, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { demoPosts, demoComments, thriveApi } from '@/services/thrive-api';
import { applyContentInput, preparePublication } from '@/services/publishing';
import type { LearningContent, CommunityComment, Activity, ContentInput, ActivityType } from '@/types/thrive';
interface AppState { posts: LearningContent[]; comments: CommunityComment[]; activities: Activity[]; favorite: (id:string)=>void; likePost: (id:string)=>void; likeComment:(id:string)=>void; addComment:(id:string,text:string)=>Promise<void>; saveContent:(input:ContentInput,id?:string)=>Promise<string>; deleteContent:(id:string)=>void; publish:(id:string)=>void; moderate:(id:string,action:'hide'|'restore'|'delete')=>void; }
const AppContext=createContext<AppState|null>(null);
export function ThriveProvider({children}:{children:ReactNode}) {
 const [posts,setPosts]=useState(demoPosts); const [comments,setComments]=useState(demoComments); const [activities,setActivities]=useState<Activity[]>([{id:'a1',postId:'w2',type:'Favorites Added',date:'2026-12-02T09:00:00Z',text:'Saved Resilient to your favorites.'},{id:'a2',postId:'p1',type:'Favorites Added',date:'2026-12-03T08:00:00Z',text:'Saved Think outside the box to your favorites.'}]);
 const record=(postId:string,type:ActivityType,text:string)=>setActivities(a=>[{id:crypto.randomUUID(),postId,type,date:new Date().toISOString(),text},...a]);
 const favorite=(id:string)=>{const post=posts.find(p=>p.id===id); if(!post)return; setPosts(ps=>ps.map(p=>p.id===id?{...p,favorite:!p.favorite}:p)); if(!post.favorite)record(id,'Favorites Added',`Saved ${post.content} to your favorites.`); toast.success(post.favorite?'Removed from favorites':'Added to favorites');};
 const likePost=(id:string)=>{ const post=posts.find(p=>p.id===id); if(!post)return; setPosts(ps=>ps.map(p=>p.id===id?{...p,liked:!p.liked,likes:p.likes+(p.liked?-1:1)}:p)); if(!post.liked)record(id,'Likes Given',`Liked ${post.content}.`); };
 const likeComment=(id:string)=>{const comment=comments.find(c=>c.id===id); if(!comment)return; setComments(cs=>cs.map(c=>c.id===id?{...c,liked:!c.liked,likes:c.likes+(c.liked?-1:1)}:c)); if(!comment.liked)record(comment.postId,'Likes Given',`Liked ${comment.name}’s sentence.`);};
 const addComment=async(id:string,text:string)=>{const post=posts.find(p=>p.id===id); if(!post)throw new Error('Content is no longer available.'); await thriveApi.addComment(text,post.content); setComments(cs=>[{id:crypto.randomUUID(),postId:id,name:'Su Myat Noe',department:'People Team',initials:'SN',text,date:new Date().toISOString(),likes:0,liked:false,hidden:false},...cs]); record(id,'Comments',text); toast.success('Your sentence has been shared!');};
 const saveContent=async(input:ContentInput,id?:string)=>{await thriveApi.saveContent(input,posts,id); const savedId=id??crypto.randomUUID(); setPosts(ps=>id?ps.map(p=>p.id===id?applyContentInput(p,input):p):[{...input,id:savedId,likes:0,liked:false,favorite:false},...ps]); toast.success(input.status==='Draft'?'Draft saved':'Content saved'); return savedId;};
 const deleteContent=(id:string)=>{setPosts(ps=>ps.filter(p=>p.id!==id));setComments(cs=>cs.filter(c=>c.postId!==id));toast.success('Content deleted');};
 const publish=(id:string)=>{setPosts(ps=>ps.map(p=>p.id===id?applyContentInput(p,preparePublication(p,'now','')):p));toast.success('Publication confirmed');};
 const moderate=(id:string,action:'hide'|'restore'|'delete')=>{setComments(cs=>action==='delete'?cs.filter(c=>c.id!==id):cs.map(c=>c.id===id?{...c,hidden:action==='hide'}:c));toast.success(action==='delete'?'Comment deleted':action==='hide'?'Comment hidden':'Comment restored');};
 return <AppContext.Provider value={{posts,comments,activities,favorite,likePost,likeComment,addComment,saveContent,deleteContent,publish,moderate}}>{children}</AppContext.Provider>;
}
export function useThrive(){const context=useContext(AppContext);if(!context)throw new Error('THRIVE provider is required');return context;}
