import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { Heart, Bookmark, Volume2, MessageCircle, Dice5, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useThrive } from './provider';
import { Avatar, Highlight, formatDate, relativeDate, EmptyState } from './shared';
import type { LearningContent, CommunityComment } from '@/types/thrive';
import { toast } from 'sonner';

export function LearningBody({ post, tv = false }: { post: LearningContent; tv?: boolean }) {
  const speak = () => {
    if (!('speechSynthesis' in window)) { toast.error('Pronunciation is not available in this browser.'); return; }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(post.content);
    utterance.lang = 'en-US'; utterance.rate = .85;
    window.speechSynthesis.speak(utterance);
  };
  return <div className="learning-content"><div className="word-side"><h3>{post.category === 'POD' ? `“${post.content}”` : post.content}</h3>{post.category === 'WOD' && <><div className="pronunciation"><span>{post.pronunciation}</span>{!tv && <Button variant="ghost" size="icon" className="size-6" title="Listen to pronunciation" aria-label={`Listen to ${post.content}`} onClick={speak}><Volume2 className="size-3.5" /></Button>}</div><span className="part-of-speech">{post.partOfSpeech}</span></>}</div><div className="explanation"><div><h4>{post.category === 'WOD' ? 'Definition' : 'Meaning'}</h4><p>{post.definition}</p></div><div className="example-block"><h4>Example</h4><p>“<Highlight text={post.example} target={post.content} category={post.category} partOfSpeech={post.partOfSpeech} />”</p></div></div></div>;
}
export function LearningCard({ post, compact = false, onComments }: { post: LearningContent; compact?: boolean; onComments?: () => void }) {
  const { favorite, likePost, comments } = useThrive();
  const count = comments.filter(c => c.postId === post.id && !c.hidden).length;
  return <article id={`post-${post.id}`} className={`learning-card ${post.category === 'POD' ? 'pod' : ''} ${compact ? 'history-card' : ''}`}><div className="learning-card-top"><span className="category-tag">{post.category === 'WOD' ? <Dice5 /> : <MessageCircle />}{post.category === 'WOD' ? 'WORD OF THE DAY' : 'PHRASE OF THE DAY'}</span><span className="post-date">{formatDate(post.date)}</span></div><LearningBody post={post} /><div className="learning-actions"><div className="action-group"><Button variant="reaction" data-active={post.liked} aria-label={`${post.liked ? 'Unlike' : 'Like'} ${post.content}`} aria-pressed={post.liked} onClick={() => likePost(post.id)}><Heart className={post.liked ? 'fill-current' : ''} />{post.likes}</Button>{onComments ? <Button variant="ghost" onClick={onComments} aria-label={`Comments on ${post.content}`}><MessageCircle />{count}</Button> : <Button variant="ghost" asChild><Link to="/posts/$id" params={{ id: post.id }} aria-label={`Comments on ${post.content}`}><MessageCircle />{count}<span className="hidden sm:inline">sentences</span></Link></Button>}</div><Button variant="ghost" className={post.favorite ? 'favorite-active' : ''} aria-label={`${post.favorite ? 'Remove' : 'Save'} ${post.content} ${post.favorite ? 'from' : 'to'} favorites`} aria-pressed={post.favorite} onClick={() => favorite(post.id)}><Bookmark className={post.favorite ? 'fill-current' : ''} />{post.favorite ? 'Saved' : 'Save'}</Button></div></article>;
}
export function CommentCard({ comment, post }: { comment: CommunityComment; post: LearningContent }) {
  const { likeComment } = useThrive();
  return <div className="comment-item"><Avatar initials={comment.initials} tone={comment.initials === 'MT' ? 'red' : comment.initials === 'KA' ? 'mint' : 'orange'} /><div className="min-w-0 comment-bubble"><div><span className="comment-name">{comment.name}</span><span className="comment-meta">{comment.department} · {relativeDate(comment.date)}</span></div><p className="comment-text"><Highlight text={comment.text} target={post.content} category={post.category} partOfSpeech={post.partOfSpeech} /></p></div><Button variant="reaction" data-active={comment.liked} aria-label={`${comment.liked ? 'Unlike' : 'Like'} ${comment.name}’s sentence`} aria-pressed={comment.liked} onClick={() => likeComment(comment.id)}><Heart className={comment.liked ? 'fill-current' : ''} />{comment.likes}</Button></div>;
}
export function Community({ post }: { post: LearningContent }) {
  const { comments, addComment } = useThrive();
  const [sentence, setSentence] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const [sort, setSort] = useState('relevant'); const dock = useRef<HTMLDivElement>(null);
  const visible = comments.filter(c => c.postId === post.id && !c.hidden).sort((a, b) => sort === 'newest' ? b.date.localeCompare(a.date) : b.likes - a.likes || b.date.localeCompare(a.date));
  useEffect(() => {
    const viewport = window.visualViewport;
    const adjust = () => dock.current?.style.setProperty('--keyboard-offset', `${Math.max(0, window.innerHeight - (viewport?.height ?? window.innerHeight) - (viewport?.offsetTop ?? 0))}px`);
    adjust(); viewport?.addEventListener('resize', adjust); viewport?.addEventListener('scroll', adjust);
    return () => { viewport?.removeEventListener('resize', adjust); viewport?.removeEventListener('scroll', adjust); };
  }, []);
  useEffect(() => {
    const element = dock.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      element.closest('.conversation-page')?.setAttribute('style', `padding-bottom: ${element.offsetHeight + 32}px`);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(''); setBusy(true);
    try { await addComment(post.id, sentence); setSentence(''); setSort('newest'); } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); } finally { setBusy(false); }
  };
  return <section className="community-section dedicated-community"><div className="comments-heading"><h2><MessageCircle className="size-4" />{visible.length} shared sentences</h2><label><span className="sr-only">Sort comments</span><select aria-label="Sort comments" value={sort} onChange={e => setSort(e.target.value)}><option value="relevant">Most Relevant</option><option value="newest">Newest First</option></select></label></div>{visible.map(c => <CommentCard key={c.id} comment={c} post={post} />)}{visible.length === 0 && <EmptyState title="Be the first to put it into words" description="Every sentence starts a little confidence." />}<div className="composer-dock" ref={dock}><div className="composer-inner">{error && <p className="comment-error" role="alert">{error}</p>}<form onSubmit={submit} className="comment-composer"><Avatar /><textarea rows={2} aria-label={`Your sentence using ${post.content}`} value={sentence} onChange={e => { setSentence(e.target.value); setError(''); }} placeholder={`Write a sentence with “${post.content}”…`} required /><Button type="submit" disabled={busy} aria-label="Share your sentence"><Send /><span className="hidden sm:inline">{busy ? 'Sending…' : 'Send'}</span></Button></form></div></div></section>;
}
export function LittleWins() {
  const { posts, activities, comments } = useThrive();
  return <section className="little-wins"><h2>Your Little Wins <span aria-hidden="true">✦</span></h2><div className="wins-list"><div><MessageCircle /><strong>{comments.filter(c => c.initials === 'SN' && !c.hidden).length}</strong><span>Sentences shared</span></div><div><Bookmark /><strong>{posts.filter(p => p.favorite).length}</strong><span>Saved for later</span></div><div><Heart /><strong>{activities.filter(a => a.type === 'Likes Given').length}</strong><span>Likes given</span></div></div></section>;
}
