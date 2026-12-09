import { createFileRoute } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { BookOpen, MessageCircle, Bookmark, Search, X, Sparkles, Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmployeeLayout, SearchBar, EmptyState } from '@/components/thrive/shared';
import { LittleWins, LearningCard } from '@/components/thrive/learning';
import { useThrive } from '@/components/thrive/provider';
import { chronological } from '@/services/thrive-api';
import { pageHead } from '@/services/metadata';
import dice from '@/assets/thrive-dice.png.asset.json';
export const Route = createFileRoute('/')({
  head: () => pageHead('My English Day', 'My English Day, Your Everyday Confidence. Discover words and phrases, save favorites, and share your sentences.'),
  validateSearch: (search: Record<string, unknown>): { post?: string } => typeof search['post'] === 'string' ? { post: search['post'] } : {},
  component: Index,
});
function Index() {
  const { posts } = useThrive(); const { post: postId } = Route.useSearch();
  const [filter, setFilter] = useState<'All' | 'WOD' | 'POD' | 'favorites'>('All');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searches, setSearches] = useState({ All: '', WOD: '', POD: '', favorites: '' });
  useEffect(() => { const requested = posts.find(p => p.id === postId); if (requested) setFilter(requested.category); }, [postId, posts]);
  useEffect(() => { if (!postId) return; const timer = setTimeout(() => document.getElementById(`post-${postId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150); return () => clearTimeout(timer); }, [postId, filter]);
  const query = searches[filter];
  const feed = chronological(posts.filter(p =>
    p.status === 'Published'
    && (filter === 'All' || (filter === 'favorites' ? p.favorite : p.category === filter))
    && `${p.content} ${p.definition} ${p.example}`.toLowerCase().includes(query.toLowerCase())
  ));
  const setCategory = (category: 'All' | 'WOD' | 'POD' | 'favorites') => setFilter(category);
  const clearSearch = () => setSearches(s => ({ ...s, [filter]: '' }));
  return <EmployeeLayout><section className="confidence-heading"><span className="hero-accent-leaf" aria-hidden="true" /><span className="hero-accent-corner" aria-hidden="true" /><span className="hero-accent-ring" aria-hidden="true" /><div className="hero-copy"><p className="hero-greeting">Hello, Su Myat Noe <span aria-hidden="true">☀</span></p><h1>My English Day,<br />Your Everyday Confidence.</h1><p className="hero-tagline">One word. One phrase. Countless ways to grow.</p></div><div className="hero-visual"><span className="hero-spark" aria-hidden="true">✦</span><span className="hero-dot" aria-hidden="true" /><img src={dice.url} alt="THRIVE red and white dice" /></div></section><LittleWins /><section className={`discoveries ${searchOpen ? 'mobile-search-open' : ''}`}><div className="discovery-toolbar"><h2><Sparkles />{filter === 'All' ? 'All discoveries' : filter === 'favorites' ? 'Your favorites' : filter === 'WOD' ? 'Words to grow with' : 'A fresh way to say it'}</h2><div className="desktop-learning-controls"><div className="corner-controls" role="group" aria-label="Learning filters">{([['All', 'All'], ['favorites', 'Saved'], ['WOD', 'Words'], ['POD', 'Phrases']] as const).map(([category, label]) => <Button key={category} type="button" variant={filter === category ? 'mint' : 'ghost'} size="sm" className="desktop-category-button" aria-pressed={filter === category} onClick={() => setCategory(category)}>{category === 'All' && <Sparkles />}{category === 'favorites' && <Bookmark />}{category === 'WOD' && <BookOpen />}{category === 'POD' && <MessageCircle />}<span>{label}</span></Button>)}</div>{searchOpen ? <div className="desktop-search-expanded"><SearchBar value={query} onChange={value => setSearches(s => ({ ...s, [filter]: value }))} placeholder={filter === 'favorites' ? 'Search saved content…' : filter === 'WOD' ? 'Search words…' : filter === 'POD' ? 'Search phrases…' : 'Search all discoveries…'} /><Button type="button" variant="ghost" size="icon" className="desktop-search-close" aria-label="Close search" onClick={() => setSearchOpen(false)}><X /></Button></div> : <Button type="button" variant="outline" size="icon" className="desktop-search-button" aria-label="Open search" aria-expanded={false} onClick={() => setSearchOpen(true)}><Search /></Button>}</div></div><div className="discovery-list">{feed.map(p => <LearningCard key={p.id} post={p} />)}{!feed.length && <EmptyState title={filter === 'favorites' ? 'Your next favorite is waiting' : 'No discoveries found'} description={filter === 'favorites' ? 'Save a word or phrase to keep it close.' : 'Try another search or category.'} />}</div></section>  <nav className={`mobile-category-nav ${searchOpen ? 'is-hidden' : ''}`} aria-label="Learning categories">{([['All', 'All'], ['WOD', 'Words'], ['POD', 'Phrases'], ['favorites', 'Saved']] as const).map(([category, label]) => <button key={category} type="button" className={filter === category ? 'active' : ''} aria-label={label} title={label} aria-pressed={filter === category} onClick={() => setCategory(category)}>{category === 'All' && <Layers />}{category === 'favorites' && <Bookmark />}{category === 'WOD' && <BookOpen />}{category === 'POD' && <MessageCircle />}</button>)}</nav>{searchOpen ? <div className="mobile-search-dock"><SearchBar value={query} onChange={value => setSearches(s => ({ ...s, [filter]: value }))} placeholder={filter === 'favorites' ? 'Search saved content…' : filter === 'WOD' ? 'Search words…' : filter === 'POD' ? 'Search phrases…' : 'Search all discoveries…'} /><Button type="button" variant="ghost" size="icon" className="mobile-search-close" aria-label="Close search" onClick={() => setSearchOpen(false)}><X /></Button></div> : <Button className="mobile-search-button" variant="dark" size="icon" aria-label="Open search" aria-expanded={false} onClick={() => setSearchOpen(true)}><Search /></Button>}</EmployeeLayout>;
}
