import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { Eye, Monitor, RotateCcw, Save, Search } from 'lucide-react';
import { AdminLayout, EmptyState, PageHeading, SearchBar, formatDate } from '@/components/thrive/shared';
import { LearningBody } from '@/components/thrive/learning';
import { Button } from '@/components/ui/button';
import { thriveApiClient } from '@/services/api-client';
import { pageHead } from '@/services/metadata';
import type { LearningContent } from '@/types/thrive';
import { toast } from 'sonner';

export const Route = createFileRoute('/admin/display')({
  head: () => pageHead('Display Management', 'Choose the Word and Phrase of the Day shown on the THRIVE TV display.'),
  component: DisplayManagement,
});

type Selection = { mode:'automatic'|'manual'; contentId?:string; fallback?:boolean };

function yangonDate() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone:'Asia/Yangon',
    year:'numeric',
    month:'2-digit',
    day:'2-digit',
  }).formatToParts(new Date());
  const get = (type:string) => parts.find(part => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function DisplayManagement() {
  const [displayDate,setDisplayDate] = useState(yangonDate());
  const [wordSelection,setWordSelection] = useState<Selection>({ mode:'automatic' });
  const [phraseSelection,setPhraseSelection] = useState<Selection>({ mode:'automatic' });
  const [word,setWord] = useState<LearningContent|null>(null);
  const [phrase,setPhrase] = useState<LearningContent|null>(null);
  const [words,setWords] = useState<LearningContent[]>([]);
  const [phrases,setPhrases] = useState<LearningContent[]>([]);
  const [wordSearch,setWordSearch] = useState('');
  const [phraseSearch,setPhraseSearch] = useState('');
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [configuration,wordAvailable,phraseAvailable] = await Promise.all([
        thriveApiClient.getAdminDisplay(displayDate),
        thriveApiClient.getAvailableDisplayContent('WOD'),
        thriveApiClient.getAvailableDisplayContent('POD'),
      ]);
      setWordSelection(configuration.configuration.wordSelection);
      setPhraseSelection(configuration.configuration.phraseSelection);
      setWord(configuration.word);
      setPhrase(configuration.phrase);
      setWords(wordAvailable.items);
      setPhrases(phraseAvailable.items);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unable to load display management.';
      setError(message);
      console.error('THRIVE display management load failed', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [displayDate]);

  const previewWord = useMemo(() => {
    if (wordSelection.mode === 'automatic') return word;
    return words.find(item => item.id === wordSelection.contentId) ?? null;
  }, [wordSelection,word,words]);

  const previewPhrase = useMemo(() => {
    if (phraseSelection.mode === 'automatic') return phrase;
    return phrases.find(item => item.id === phraseSelection.contentId) ?? null;
  }, [phraseSelection,phrase,phrases]);

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await thriveApiClient.saveDisplayConfiguration(displayDate,wordSelection,phraseSelection);
      await load();
      toast.success('Display selection saved');
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unable to save display selection.';
      setError(message);
      toast.error(message);
      console.error('THRIVE display configuration save failed', e);
    } finally {
      setSaving(false);
    }
  };

  const filteredWords = words.filter(item => `${item.content} ${item.definition}`.toLowerCase().includes(wordSearch.toLowerCase()));
  const filteredPhrases = phrases.filter(item => `${item.content} ${item.definition}`.toLowerCase().includes(phraseSearch.toLowerCase()));

  return (
    <AdminLayout title="Display Management">
      <PageHeading
        title="Display Management"
        description="Control the Word and Phrase of the Day shown on the TV Community Display."
        action={<Button variant="dark" onClick={() => void save()} disabled={saving || loading}><Save />{saving ? 'Saving…' : 'Save selections'}</Button>}
      />
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <label className="form-field">
          Display date
          <input type="date" value={displayDate} onChange={e => setDisplayDate(e.target.value)} />
        </label>
        <span className="text-xs text-muted-foreground mt-5">Myanmar time · Asia/Yangon</span>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? <EmptyState title="Loading display configuration" /> : (
        <div className="grid gap-6 xl:grid-cols-2">
          <section className="editor-section">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2>Today's Word of the Day</h2>
                <p className="text-xs text-muted-foreground mt-1">Mode: <strong>{wordSelection.mode === 'manual' ? 'Manual' : 'Automatic'}</strong>{wordSelection.fallback && ' · Fallback: latest eligible WOD'}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setWordSelection({ mode:'automatic' })}><RotateCcw />Automatic</Button>
            </div>
            <div className="mb-4">
              <SearchBar value={wordSearch} onChange={setWordSearch} placeholder="Search words…" />
            </div>
            <div className="grid gap-2 max-h-64 overflow-y-auto pr-1">
              {filteredWords.map(item => (
                <button
                  type="button"
                  key={item.id}
                  className={`text-left border rounded-lg p-3 ${wordSelection.mode === 'manual' && wordSelection.contentId === item.id ? 'border-mint bg-mint-soft' : 'border-border bg-card'}`}
                  onClick={() => setWordSelection({ mode:'manual', contentId:item.id })}
                >
                  <strong className="block">{item.content}</strong>
                  <span className="text-xs text-muted-foreground">{item.partOfSpeech} · Published {formatDate(item.date)}</span>
                </button>
              ))}
              {filteredWords.length === 0 && <EmptyState title="No published words" description="Publish a WOD before selecting it." />}
            </div>
            <div className="mt-5">
              <h3 className="text-sm font-semibold mb-2 flex items-center gap-2"><Eye />Preview</h3>
              {previewWord ? <div className="learning-card"><div className="learning-card-top"><strong>WORD OF THE DAY</strong></div><LearningBody post={previewWord} tv /></div> : <EmptyState title="No Word of the Day" description="No eligible published WOD is available." />}
            </div>
          </section>

          <section className="editor-section">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2>Today's Phrase of the Day</h2>
                <p className="text-xs text-muted-foreground mt-1">Mode: <strong>{phraseSelection.mode === 'manual' ? 'Manual' : 'Automatic'}</strong>{phraseSelection.fallback && ' · Fallback: latest eligible POD'}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setPhraseSelection({ mode:'automatic' })}><RotateCcw />Automatic</Button>
            </div>
            <div className="mb-4">
              <SearchBar value={phraseSearch} onChange={setPhraseSearch} placeholder="Search phrases…" />
            </div>
            <div className="grid gap-2 max-h-64 overflow-y-auto pr-1">
              {filteredPhrases.map(item => (
                <button
                  type="button"
                  key={item.id}
                  className={`text-left border rounded-lg p-3 ${phraseSelection.mode === 'manual' && phraseSelection.contentId === item.id ? 'border-mint bg-mint-soft' : 'border-border bg-card'}`}
                  onClick={() => setPhraseSelection({ mode:'manual', contentId:item.id })}
                >
                  <strong className="block">{item.content}</strong>
                  <span className="text-xs text-muted-foreground">Published {formatDate(item.date)}</span>
                </button>
              ))}
              {filteredPhrases.length === 0 && <EmptyState title="No published phrases" description="Publish a POD before selecting it." />}
            </div>
            <div className="mt-5">
              <h3 className="text-sm font-semibold mb-2 flex items-center gap-2"><Eye />Preview</h3>
              {previewPhrase ? <div className="learning-card pod"><div className="learning-card-top"><strong>PHRASE OF THE DAY</strong></div><LearningBody post={previewPhrase} tv /></div> : <EmptyState title="No Phrase of the Day" description="No eligible published POD is available." />}
            </div>
          </section>
        </div>
      )}
    </AdminLayout>
  );
}
