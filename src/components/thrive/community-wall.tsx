import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Heart, MessageCircle } from 'lucide-react';
import { Avatar, Highlight, relativeDate } from './shared';
import { communityFrames, type WallFrame } from '@/services/community-slides';
import { tvComments } from '@/services/thrive-api';
import type { CommunityComment, LearningContent } from '@/types/thrive';

export function CommunityWall({ comments, posts }: { comments: CommunityComment[]; posts: LearningContent[] }) {
  const container = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLParagraphElement>(null);
  const [frames, setFrames] = useState<WallFrame[]>([]);
  const [index, setIndex] = useState(0);
  const signature = JSON.stringify([comments, posts]);
  useLayoutEffect(() => {
    const element = container.current, measure = probe.current;
    if (!element || !measure) return;
    const update = () => {
      const styles = getComputedStyle(element);
      const width = element.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight);
      const height = element.clientHeight - parseFloat(styles.paddingTop) - parseFloat(styles.paddingBottom);
      // Header, footer, continuation label, margins and padding are reserved.
      const unit = element.closest('.tv-stage')?.clientWidth ?? width;
      const reserve = unit * .070 + 8;
      const fits = (text: string, columns: number) => {
        measure.style.width = `${(width - (columns - 1) * width * .013) / columns - unit * .018}px`;
        measure.textContent = `“${text}”`;
        return measure.getBoundingClientRect().height <= Math.max(20, height - reserve);
      };
      const eligible = tvComments(comments).filter(c => posts.some(p => p.id === c.postId && p.status === 'Published'));
      setFrames(communityFrames(eligible, fits));

    };
    const observer = new ResizeObserver(update);
    observer.observe(element);
    void document.fonts.ready.then(update);
    update();
    return () => observer.disconnect();
  }, [signature]);
  const frame = frames[index % Math.max(1, frames.length)];
  useEffect(() => {
    if (!frame || frames.length < 2) return;
    const timer = setTimeout(() => setIndex(v => (v + 1) % frames.length), frame.duration);
    return () => clearTimeout(timer);
  }, [frame, frames.length]);
  return <div className="tv-wall"><h2 className="tv-wall-heading"><MessageCircle />COMMUNITY WALL<span>● COMMUNITY FEED</span></h2><div ref={container} className={`tv-wall-comments wall-columns-${frame?.slides.length ?? 1}`}>
    <p ref={probe} className="tv-text-probe" aria-hidden="true" />
    {frame?.slides.map(slide => {
      const c = slide.comment, post = posts.find(p => p.id === c.postId);
      if (!post) return null;
      return <div key={`${index}-${c.id}-${slide.part}`} className="tv-comment"><div className="flex items-center gap-2"><Avatar initials={c.initials} tone={c.initials === 'MT' ? 'red' : 'mint'} /><div className="min-w-0"><div className="comment-name">{c.name}</div><div className="comment-meta">{c.department} · {relativeDate(c.date)}</div></div></div>{slide.parts > 1 && <span className="tv-continuation">{slide.part > 1 ? 'Continued…' : '1st part'} · {slide.part} / {slide.parts}</span>}<p className="comment-text">“<Highlight text={slide.text} target={post.content} category={post.category} partOfSpeech={post.partOfSpeech} />”</p><div className="tv-comment-footer"><span className={`tiny-category ${post.category === 'POD' ? 'pod' : ''}`}>{post.category === 'WOD' ? 'Word' : 'Phrase'} of the Day</span><span className="heart"><Heart />{c.likes}</span></div></div>;
    })}
    {!frame && <p className="text-foreground">Be the first to share a sentence today.</p>}
  </div></div>;
}