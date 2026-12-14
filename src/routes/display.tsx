import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Users, MessageCircle, Heart, Dice5, Rocket } from 'lucide-react';
import QRCode from 'qrcode';
import { Brand } from '@/components/thrive/shared';
import { LearningBody } from '@/components/thrive/learning';
import { CommunityWall } from '@/components/thrive/community-wall';
import { refreshDisplayPayload, type DisplayPayload } from '@/services/display-api';
import { pageHead } from '@/services/metadata';
import { API_BASE_URL } from '@/services/api-client';

export const Route = createFileRoute('/display')({
  head: () => pageHead('Live Community Display', 'THRIVE’s daily word, phrase, and shared community sentences in a public, read-only display.'),
  component: Display,
});

const displayEndpoint = import.meta.env['VITE_THRIVE_DISPLAY_API_URL'] ?? `${API_BASE_URL}/display`;

function Display() {
  const [loaded,setLoaded] = useState<DisplayPayload|null>(null);
  const [offline,setOffline] = useState(false);
  const [error,setError] = useState('');
  const [qr,setQr] = useState('');

  useEffect(() => {
    let active = true;
    let running = false;
    const refresh = async () => {
      if (running) return;
      running = true;
      try {
        if (!navigator.onLine) throw new Error('The device is offline.');
        const result = await refreshDisplayPayload(displayEndpoint, [], []);
        if (active) {
          setLoaded(result);
          setOffline(false);
          setError('');
        }
      } catch (e) {
        if (active) {
          const message = e instanceof Error ? e.message : 'Unable to load live display data.';
          setOffline(true);
          setError(message);
          console.error('THRIVE display refresh failed', e);
        }
      } finally {
        running = false;
      }
    };
    void refresh();
    const interval = setInterval(() => void refresh(), 30000);
    const lose = () => setOffline(true);
    window.addEventListener('online',refresh);
    window.addEventListener('offline',lose);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('online',refresh);
      window.removeEventListener('offline',lose);
    };
  }, []);

  useEffect(() => {
    void QRCode.toDataURL(window.location.origin+'/?source=tv',{width:256,margin:1,errorCorrectionLevel:'M'}).then(setQr);
  }, []);

  const updated = loaded ? new Date(loaded.updatedAt).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Yangon'}) : '';
  const published = (loaded?.posts ?? []).filter(post => post.status === 'Published');
  const word = published.find(post => post.category === 'WOD') ?? null;
  const phrase = published.find(post => post.category === 'POD') ?? null;

  return (
    <main className="tv-page">
      <div className="tv-stage">
        <header className="tv-header">
          <Brand />
          <div className="tv-live"><span className="live-dot" /><strong>THRIVE</strong><span> | LIVE DATA</span></div>
        </header>
        <section className="tv-intro">
          <div className="tv-intro-title"><h1>My English Day!</h1><p>A little English every day. A little more confidence every time.</p></div>
          <div className="tv-kpi mint"><Users /><strong>{loaded?.stats.participants ?? '—'}</strong><span>Conquerors joined</span></div>
          <div className="tv-kpi orange"><MessageCircle /><strong>{loaded?.stats.expressions ?? '—'}</strong><span>Shared expressions</span></div>
          <div className="tv-kpi red"><Heart /><strong>{loaded?.stats.reactions ?? '—'}</strong><span>Reactions</span></div>
        </section>
        <section className="tv-learning-grid">
          {[
            { post:word, category:'WOD' as const },
            { post:phrase, category:'POD' as const },
          ].map(({post,category}) => post ? (
            <div className={`tv-learning ${category === 'POD' ? 'pod' : ''}`} key={post.id}>
              <div className="tv-learning-label">
                {category === 'WOD' ? <Dice5 /> : <MessageCircle />}
                {category === 'WOD' ? 'WORD' : 'PHRASE'} OF THE DAY
                <span>{category === 'WOD' ? 'TODAY’S PICK' : 'SAY IT TODAY'}</span>
              </div>
              <LearningBody post={post} tv />
            </div>
          ) : (
            <div key={category} className="tv-learning">
              <div className="tv-learning-label">
                {category === 'WOD' ? 'No published Word of the Day yet.' : 'No published Phrase of the Day yet.'}
              </div>
            </div>
          ))}
        </section>
        <section className="tv-bottom">
          <CommunityWall comments={loaded?.comments ?? []} posts={published} />
          <div className="tv-qr">
            <h2 className="flex items-center gap-2"><Rocket />YOUR TURN!</h2>
            <div className="tv-qr-content">
              <p>Use today’s word or phrase in a sentence. Share it with your fellow Conquerors!</p>
              <div className="qr-row">{qr && <img src={qr} alt="QR code linking to the employee page" />}<strong>Scan.<br />Learn.<br />Share.</strong></div>
            </div>
          </div>
        </section>
        <footer className="tv-footer">
          <span>LIVE DATA</span>
          <div className="tv-motto">ONE WORD. ONE PHRASE. <em>COUNTLESS WAYS TO GROW.</em></div>
          <span className={offline ? 'tv-offline' : ''}>
            {offline ? `${error || 'Unable to load'}${loaded ? ' · Showing last update ' : ' · Retrying '}` : loaded ? 'Updated ' : 'Loading… '}
            {updated} · QR: employee page
          </span>
        </footer>
      </div>
    </main>
  );
}
