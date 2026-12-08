import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState, useRef } from 'react';
import { Users, MessageCircle, Heart, Dice5, Rocket } from 'lucide-react';
import QRCode from 'qrcode';
import { Brand } from '@/components/thrive/shared';
import { LearningBody } from '@/components/thrive/learning';
import { useThrive } from '@/components/thrive/provider';
import { chronological } from '@/services/thrive-api';
import { CommunityWall } from '@/components/thrive/community-wall';
import { refreshDisplayPayload, demoDisplay, type DisplayPayload } from '@/services/display-api';
import { pageHead } from '@/services/metadata';
export const Route=createFileRoute('/display')({head:()=>pageHead('Live Community Display','THRIVE’s daily word, phrase, and shared community sentences in a public, read-only display.'),component:Display});
const displayEndpoint = import.meta.env['VITE_THRIVE_DISPLAY_API_URL'] ?? '';
function Display(){
const {posts,comments}=useThrive();
const dataRef=useRef({posts,comments});
const [loaded,setLoaded]=useState<DisplayPayload|null>(null);
const [offline,setOffline]=useState(false);const [qr,setQr]=useState('');
useEffect(()=>{dataRef.current={posts,comments};if(!displayEndpoint)setLoaded(demoDisplay(posts,comments));},[posts,comments]);
useEffect(()=>{let active=true;let running=false;
const refresh=async()=>{if(running)return;running=true;try{if(!navigator.onLine)throw new Error('Offline');const result=await refreshDisplayPayload(displayEndpoint,dataRef.current.posts,dataRef.current.comments);if(active){setLoaded(result);setOffline(false);}}catch{if(active)setOffline(true);}finally{running=false;}};
void refresh();const interval=setInterval(()=>void refresh(),30000);const lose=()=>setOffline(true);
window.addEventListener('online',refresh);window.addEventListener('offline',lose);
return()=>{active=false;clearInterval(interval);window.removeEventListener('online',refresh);window.removeEventListener('offline',lose);};},[]);
useEffect(()=>{void QRCode.toDataURL(window.location.origin+'/?source=tv-demo',{width:256,margin:1,errorCorrectionLevel:'M'}).then(setQr);},[]);
const updated=loaded?new Date(loaded.updatedAt).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Yangon'}):'';
const published=chronological((loaded?.posts ?? []).filter(p=>p.status==='Published'));const word=published.find(p=>p.category==='WOD');const phrase=published.find(p=>p.category==='POD');return <main className="tv-page"><div className="tv-stage"><header className="tv-header"><Brand/><div className="tv-live"><span className="live-dot"/><strong>THRIVE</strong><span> | {displayEndpoint?'LIVE DATA':'SAMPLE DATA'}</span></div></header><section className="tv-intro"><div className="tv-intro-title"><h1>My English Day!</h1><p>A little English every day. A little more confidence every time.</p></div><div className="tv-kpi mint"><Users/><strong>{loaded?.stats.participants ?? '—'}</strong><span>Conquerors joined</span></div><div className="tv-kpi orange"><MessageCircle/><strong>{loaded?.stats.expressions ?? '—'}</strong><span>Shared expressions</span></div><div className="tv-kpi red"><Heart/><strong>{loaded?.stats.reactions ?? '—'}</strong><span>Reactions</span></div></section><section className="tv-learning-grid">{[word,phrase].map((post,i)=>post?<div className={`tv-learning ${post.category==='POD'?'pod':''}`} key={post.id}><div className="tv-learning-label">{post.category==='WOD'?<Dice5/>:<MessageCircle/>}{post.category==='WOD'?'WORD':'PHRASE'} OF THE DAY<span>{post.category==='WOD'?'TODAY’S PICK':'SAY IT TODAY'}</span></div><LearningBody post={post} tv/></div>:<div key={i} className="tv-learning"><div className="tv-learning-label">Today’s discovery is coming soon.</div></div>)}</section><section className="tv-bottom"><CommunityWall comments={loaded?.comments ?? []} posts={published}/><div className="tv-qr"><h2 className="flex items-center gap-2"><Rocket/>YOUR TURN!</h2><div className="tv-qr-content"><p>Use today’s word or phrase in a sentence. Share it with your fellow Conquerors!</p><div className="qr-row">{qr&&<img src={qr} alt="QR code linking to the demo employee page"/>}<strong>Scan.<br/>Learn.<br/>Share.</strong></div></div></div></section><footer className="tv-footer"><span>{displayEndpoint?'LIVE DATA':'DEMO DATA · Illustrative values'}</span><div className="tv-motto">ONE WORD. ONE PHRASE. <em>COUNTLESS WAYS TO GROW.</em></div><span className={offline?'tv-offline':''}>{offline?(loaded?'Connection interrupted · Last update ':'Unable to load · Retrying '):loaded?'Updated ':'Loading… '}{updated} · QR: demo employee page</span></footer></div></main>}
