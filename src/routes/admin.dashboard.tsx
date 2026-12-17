import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Users, MessageCircle, Heart, Bookmark, Dice5, BookOpen, Download, CalendarDays } from 'lucide-react';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend, PieChart, Pie, Cell } from 'recharts';
import { Button } from '@/components/ui/button';
import { AdminLayout, PageHeading, EmptyState } from '@/components/thrive/shared';
import { useThrive } from '@/components/thrive/provider';
import { exportCsv } from '@/services/thrive-api';
import { analyticsForRange, dateRange, demoDepartments } from '@/services/analytics';
import { pageHead } from '@/services/metadata';
import { toast } from 'sonner';
import { thriveApiClient } from '@/services/api-client';
export const Route = createFileRoute('/admin/dashboard')({ head: () => pageHead('Engagement Dashboard', 'Explore illustrative participation, learning engagement, and department reports for THRIVE.'), component: Dashboard });
const chartColors = ['var(--mint)', 'var(--orange)', 'var(--primary)', 'var(--ink)', 'var(--muted-foreground)'];
function Dashboard() {
    const { posts, comments } = useThrive();
    const [preset, setPreset] = useState('This Week');
    const [range, setRange] = useState(dateRange('This Week'));
    const [backendDashboard, setBackendDashboard] = useState<Record<string, unknown> | null>(null);
    useEffect(() => {
        void thriveApiClient.getDashboard(range.start, range.end).catch(() => null).then(data => setBackendDashboard(data));

    }, [range]);
    const fallbackSeries = analyticsForRange(range.start, range.end);
    const series = backendDashboard?.series ? backendDashboard.series as Array<{
        date: string; participants: number; comments: number;
        reactions: number; favorites: number
    }> : fallbackSeries;
    const totals = backendDashboard?.totals ? backendDashboard.totals as {
        participants: number;
        comments: number; reactions: number; favorites: number
    } : series.reduce((a, d) => ({ participants: a.participants + d.participants, comments: a.comments + d.comments, reactions: a.reactions + d.reactions, favorites: a.favorites + d.favorites }), { participants: 0, comments: 0, reactions: 0, favorites: 0 });
    const published = posts.filter(p => p.status === 'Published' && p.date >= range.start && p.date <= range.end);
    const kpis = [{ label: 'Total Participants', value: totals.participants, icon: Users }, { label: 'Total Comments', value: totals.comments, icon: MessageCircle }, { label: 'Total Reactions', value: totals.reactions, icon: Heart }, { label: 'Total Favorites', value: totals.favorites, icon: Bookmark }, { label: 'Published Words', value: published.filter(p => p.category === 'WOD').length, icon: Dice5 }, { label: 'Published Phrases', value: published.filter(p => p.category === 'POD').length, icon: BookOpen }]; const engagement = ['WOD', 'POD'].map(category => ({ name: category === 'WOD' ? 'Words' : 'Phrases', value: published.filter(p => p.category === category).reduce((v, p) => v + p.likes + comments.filter(c => c.postId === p.id && !c.hidden).length, 0) })); const departments = backendDashboard?.departments ? backendDashboard.departments as Array<{ name: string; value: number }> : demoDepartments.map(d => ({ ...d, value: Math.round(d.value * series.length / 4) })); const sorted = [...published].sort((a, b) => b.likes - a.likes).slice(0, 5); const topComments = comments.filter(c => !c.hidden && c.date.slice(0, 10) >= range.start && c.date.slice(0, 10) <= range.end).sort((a, b) => b.likes - a.likes).slice(0, 5); const csv = (kind: string) => {
        let rows: (string | number)[][] = []; if (kind === 'Engagement Summary') rows = [['Date', 'Participants', 'Comments', 'Reactions', 'Favorites'], ...series.map(s => [s.date, s.participants, s.comments, s.reactions, s.favorites])]; if (kind === 'Comment Records') rows = [['Name', 'Content', 'Sentence', 'Likes', 'Date', 'Hidden'], ...comments.filter(c => c.date.slice(0, 10) >= range.start && c.date.slice(0, 10) <= range.end).map(c => [c.name, posts.find(p => p.id === c.postId)?.content ?? '', c.text, c.likes, c.date, String(c.hidden)])]; if (kind === 'Word/Phrase Performance') rows = [['Content', 'Category', 'Date', 'Likes', 'Comments'], ...published.map(p => [p.content, p.category, p.date, p.likes, comments.filter(c => c.postId === p.id && !c.hidden).length])];
        if (kind === 'Department Participation') rows = [['Department', 'Illustrative participants'], ...departments.map(d => [d.name, d.value])]; exportCsv(kind.toLowerCase().replaceAll('/', '-').replaceAll(' ', '-'), rows); toast.success('Sample report exported');
    };
    const axis = { fontSize: 10, fill: 'var(--muted-foreground)' };
    return <AdminLayout title="Report / Dashboard">
        
        <PageHeading title="A little progress, together." description="Engagement Dashboard · Statistics come from stored THRIVE repository data." /><div className="date-control">{['This Week', 'This Month', 'This Year', 'Custom Date Range'].map(v => <Button key={v} variant={preset === v ? 'dark' : 'outline'} size="sm" onClick={() => { setPreset(v); if (v !== 'Custom Date Range') setRange(dateRange(v)); }}>{v === 'Custom Date Range' && <CalendarDays />}{v}</Button>)}{preset === 'Custom Date Range' && <><input type="date" aria-label="Report start date" value={range.start} onChange={e => setRange(r => ({ ...r, start: e.target.value }))} /><span className="text-xs text-muted-foreground">to</span><input type="date" aria-label="Report end date" min={range.start} value={range.end} onChange={e => setRange(r => ({ ...r, end: e.target.value }))} /></>}<span className="ml-auto text-[10px] text-muted-foreground">{range.start} — {range.end}</span></div><div className="kpi-grid">{kpis.map(k => <div key={k.label} className="kpi-card"><div className="kpi-icon"><k.icon /></div><strong>{k.value.toLocaleString()}</strong><p>{k.label}</p></div>)}</div><div className="chart-grid"><section className="chart-panel"><h2>Participation Trend</h2><div className="chart-canvas"><ResponsiveContainer width="100%" height="100%"><AreaChart data={series} margin={{ left: -20, right: 10, top: 10, bottom: 0 }}><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="date" tick={axis} tickFormatter={d => String(d).slice(5)} axisLine={false} tickLine={false} /><YAxis tick={axis} axisLine={false} tickLine={false} /><Tooltip /><Area dataKey="participants" name="Participants" type="monotone" stroke="var(--mint)" fill="var(--mint-soft)" strokeWidth={3} /></AreaChart></ResponsiveContainer></div></section><section className="chart-panel"><h2>Comments and Reactions</h2><div className="chart-canvas"><ResponsiveContainer width="100%" height="100%"><BarChart data={series}
        margin={{ left: -20, right: 10, top: 10, bottom: 0 }}>
        <Legend wrapperStyle={{ fontSize: 10 }} />
        <Bar dataKey="comments" name="Comments" fill="var(--mint)" radius={[3, 3, 0, 0]} />
        <CartesianGrid stroke="var(--border)" vertical={false} />
        <XAxis dataKey="date" tick={axis} tickFormatter={d => String(d).slice(5)} axisLine={false} tickLine={false} />
        <YAxis tick={axis} axisLine={false} tickLine={false} />
        
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 10 }} /><Bar dataKey="comments" name="Comments" fill="var(--mint)" radius={[3, 3, 0, 0]} />
        <Bar dataKey="reactions" name="Reactions" fill="var(--primary)" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div></section>
        <section className="chart-panel"><h2>Word vs Phrase Engagement</h2>
        <div className="chart-canvas">{engagement.some(e => e.value > 0) ? 
            <ResponsiveContainer width="100%" height="100%">
                <PieChart><Pie data={engagement} dataKey="value" nameKey="name" innerRadius={58} outerRadius={86} paddingAngle={5}>{engagement.map((e, i) => 
                    <Cell key={e.name} fill={chartColors[i]} />)}</Pie><Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} /></PieChart></ResponsiveContainer> : <EmptyState title="No engagement in this range" description="Choose another date range." />}</div></section>
                    <section className="chart-panel"><h2>Participation by Department</h2>
                    <div className="chart-canvas">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={departments} layout="vertical" margin={{ left: 15, right: 20, top: 0, bottom: 0 }}>
                                <CartesianGrid stroke="var(--border)" horizontal={false} />
                                <XAxis type="number" tick={axis} axisLine={false} tickLine={false} />
                                <YAxis type="category" dataKey="name" tick={axis} width={85} axisLine={false} tickLine={false} /><Tooltip />
                        <Bar dataKey="value" name="Participants" fill="var(--mint)" barSize={18} radius={[0, 3, 3, 0]} /></BarChart>
                        </ResponsiveContainer></div></section></div>
                        <div className="rankings-grid">
                            <section className="chart-panel"><h2>Most engaging discoveries</h2>{sorted.map((p, i) => 
                                <div className="ranking-row" key={p.id}><span>{i + 1}</span><strong>{p.content} 
                                    <span className={`tiny-category ${p.category === 'POD' ? 'pod' : ''}`}>{p.category}</span></strong>
                                    <small>{p.likes} likes</small></div>)}{!sorted.length && <EmptyState title="No content in this range" />}</section>
                                    <section className="chart-panel"><h2>Most liked sentences</h2>{topComments.map((c, i) => <div className="ranking-row" key={c.id}>
                                        <span>{i + 1}</span><strong>{c.name}<small className="block text-[9px] truncate max-w-48">{c.text}</small></strong><small>{c.likes} likes</small></div>)}{!topComments.length && 
                                        <EmptyState title="No sentences in this range" />}</section>
                                        <section className="chart-panel">
                                            <h2>Most active departments</h2>{departments.sort((a, b) => b.value - a.value).map((d, i) => 
                                            <div className="ranking-row" key={d.name}><span>{i + 1}</span>
                                            <strong>{d.name}</strong><small>{d.value}</small></div>)}</section></div>
                                             <div className="export-actions">{['Engagement Summary', 'Comment Records', 'Word/Phrase Performance', 'Department Participation'].map(v => 
        <Button variant="outline" key={v} onClick={() => csv(v)}><Download />{v}</Button>)}</div>
                                            </AdminLayout>
}
