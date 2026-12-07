import { createFileRoute } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { BookOpen, MessageCircle, Bookmark, Search, X, Sparkles } from 'lucide-react';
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
  const [filter, setFilter] = useState<'WOD' | 'POD' | 'favorites'>('WOD');
  const [searchOpen, setSearchOpen] = useState(false); const [searches, setSearches] = useState({ WOD: '', POD: '', favorites: '' });
  const [favoriteCategory, setFavoriteCategory] = useState('');
  useEffect(() => { const requested = posts.find(p => p.id === postId); if (requested) setFilter(requested.category); }, [postId]);
  useEffect(() => { if (!postId) return; const timer = setTimeout(() => document.getElementById(`post-${postId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150); return () => clearTimeout(timer); }, [postId, filter]);
  const query = searches[filter];
  const feed = chronological(posts.filter(p => p.status === 'Published' && (filter === 'favorites' ? p.favorite && (!favoriteCategory || p.category === favoriteCategory) : p.category === filter) && `${p.content} ${p.definition} ${p.example}`.toLowerCase().includes(query.toLowerCase())));
  return <EmployeeLayout><section className="confidence-heading"><span className="hero-accent-leaf" aria-hidden="true" /><span className="hero-accent-corner" aria-hidden="true" /><span className="hero-accent-ring" aria-hidden="true" /><div className="hero-copy"><p className="hero-greeting">Hello, Su Myat Noe <span aria-hidden="true">☀</span></p><h1>My English Day,<br />Your Everyday Confidence.</h1><p className="hero-tagline">One word. One phrase. Countless ways to grow.</p></div><div className="hero-visual"><span className="hero-spark" aria-hidden="true">✦</span><span className="hero-dot" aria-hidden="true" /><img src={dice.url} alt="THRIVE red and white dice" /></div></section><LittleWins /><section className="discoveries"><div className="discovery-toolbar"><h2><Sparkles />{filter === 'favorites' ? 'Your favorites' : filter === 'WOD' ? 'Words to grow with' : 'A fresh way to say it'}</h2><div className="corner-controls" aria-label="Learning filters"><Button variant={filter === 'favorites' ? 'default' : 'outline'} size="icon" title="Favorites" aria-label="Favorites" aria-pressed={filter === 'favorites'} onClick={() => setFilter('favorites')}><Bookmark /></Button><Button variant={filter === 'WOD' ? 'mint' : 'outline'} size="icon" title="Words" aria-label="Words" aria-pressed={filter === 'WOD'} onClick={() => setFilter('WOD')}><BookOpen /></Button><Button variant={filter === 'POD' ? 'orange' : 'outline'} size="icon" title="Phrases" aria-label="Phrases" aria-pressed={filter === 'POD'} onClick={() => setFilter('POD')}><MessageCircle /></Button><Button variant={searchOpen ? 'dark' : 'outline'} size="icon" title="Search" aria-label="Search discoveries" aria-expanded={searchOpen} onClick={() => setSearchOpen(v => !v)}>{searchOpen ? <X /> : <Search />}</Button></div></div>{searchOpen && <div className="feed-search-panel"><SearchBar value={query} onChange={value => setSearches(s => ({ ...s, [filter]: value }))} placeholder={filter === 'favorites' ? 'Search your favorites…' : 'Search words and phrases…'} /></div>}{filter === 'favorites' && <div className="favorite-filters" aria-label="Favorite categories">{[['', 'All'], ['WOD', 'Words'], ['POD', 'Phrases']].map(([value, label]) => <Button key={value} variant={favoriteCategory === value ? 'dark' : 'ghost'} size="sm" onClick={() => setFavoriteCategory(value ?? '')}>{label}</Button>)}</div>}{!searchOpen && query && <Button variant="ghost" size="sm" onClick={() => setSearches(s => ({ ...s, [filter]: '' }))}><X />Clear search: {query}</Button>}<div className="discovery-list">{feed.map(p => <LearningCard key={p.id} post={p} />)}{!feed.length && <EmptyState title={filter === 'favorites' ? 'Your next favorite is waiting' : 'No discoveries found'} description={filter === 'favorites' ? 'Save a word or phrase to keep it close.' : 'Try another search or category.'} />}</div></section></EmployeeLayout>;
}
