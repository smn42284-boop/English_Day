import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Activity, CommunityComment, EmployeeIdentity, LearningContent, DisplayConfiguration, DisplayResponse, DisplayComment } from '../domain/types.js';
import type { ContentFilters, Page, ThriveRepository } from './repository.js';
import { validateCommentSentence } from '../comments/comment-validation.js';

interface RelationStore {
  postLikes: Set<string>;
  commentLikes: Set<string>;
  favorites: Set<string>;
}

function relationKey(employeeId: string, targetId: string) {
  return `${employeeId}:${targetId}`;
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).map(part => part[0]).join('').slice(0, 2).toUpperCase();
}

export class InMemoryRepository implements ThriveRepository {
  private readonly storageFile: string | null;
  private displayConfigurations: DisplayConfiguration[] = [];
  private contents: LearningContent[] = [
    { id:'w1', content:'Plausible', category:'WOD', pronunciation:'/ˈplɔː.zə.bəl/', partOfSpeech:'Adjective', definition:'Seeming reasonable or likely to be true.', example:'That’s a plausible explanation for the delay.', date:'2026-12-03', status:'Published', publishedAt:'2026-12-03T02:30:00.000Z', likes:42, liked:false, favorite:false, createdAt:'2026-12-03T02:30:00.000Z', updatedAt:'2026-12-03T02:30:00.000Z' },
    { id:'p1', content:'Think outside the box', category:'POD', pronunciation:'', partOfSpeech:'', definition:'To think creatively and come up with ideas beyond the usual ways of doing things.', example:'Let’s think outside the box to find a better solution.', date:'2026-12-03', status:'Published', publishedAt:'2026-12-03T02:30:00.000Z', likes:38, liked:false, favorite:true, createdAt:'2026-12-03T02:30:00.000Z', updatedAt:'2026-12-03T02:30:00.000Z' },
    { id:'w2', content:'Resilient', category:'WOD', pronunciation:'/rɪˈzɪl.i.ənt/', partOfSpeech:'Adjective', definition:'Able to recover quickly from challenges or difficult situations.', example:'Our resilient team found a way forward together.', date:'2026-12-02', status:'Published', publishedAt:'2026-12-02T02:30:00.000Z', likes:36, liked:false, favorite:true, createdAt:'2026-12-02T02:30:00.000Z', updatedAt:'2026-12-02T02:30:00.000Z' },
    { id:'p2', content:'On the same page', category:'POD', pronunciation:'', partOfSpeech:'', definition:'To share the same understanding or agree on a plan.', example:'Let’s make sure we’re on the same page before the meeting.', date:'2026-12-02', status:'Published', publishedAt:'2026-12-02T02:30:00.000Z', likes:29, liked:false, favorite:false, createdAt:'2026-12-02T02:30:00.000Z', updatedAt:'2026-12-02T02:30:00.000Z' },
    { id:'w3', content:'Collaborate', category:'WOD', pronunciation:'/kəˈlæb.ə.reɪt/', partOfSpeech:'Verb', definition:'To work together with someone to achieve a shared goal.', example:'We collaborate across teams to make great things happen.', date:'2026-12-01', status:'Published', publishedAt:'2026-12-01T02:30:00.000Z', likes:31, liked:false, favorite:false, createdAt:'2026-12-01T02:30:00.000Z', updatedAt:'2026-12-01T02:30:00.000Z' },
    { id:'p3', content:'Go the extra mile', category:'POD', pronunciation:'', partOfSpeech:'', definition:'To make more effort than is expected.', example:'Our team will go the extra mile for our customers.', date:'2026-12-01', status:'Published', publishedAt:'2026-12-01T02:30:00.000Z', likes:24, liked:false, favorite:false, createdAt:'2026-12-01T02:30:00.000Z', updatedAt:'2026-12-01T02:30:00.000Z' },
    { id:'w4', content:'Initiative', category:'WOD', pronunciation:'/ɪˈnɪʃ.ə.tɪv/', partOfSpeech:'Noun', definition:'The ability to act and make decisions without being told what to do.', example:'She showed initiative by organizing the team discussion.', date:'2026-11-30', status:'Published', publishedAt:'2026-11-30T02:30:00.000Z', likes:27, liked:false, favorite:false, createdAt:'2026-11-30T02:30:00.000Z', updatedAt:'2026-11-30T02:30:00.000Z' },
    { id:'p4', content:'Break the ice', category:'POD', pronunciation:'', partOfSpeech:'', definition:'To make people feel more relaxed in a new situation.', example:'A friendly question can break the ice at a meeting.', date:'2026-11-30', status:'Published', publishedAt:'2026-11-30T02:30:00.000Z', likes:20, liked:false, favorite:false, createdAt:'2026-11-30T02:30:00.000Z', updatedAt:'2026-11-30T02:30:00.000Z' },
    { id:'w5', content:'Empower', category:'WOD', pronunciation:'/ɪmˈpaʊ.ər/', partOfSpeech:'Verb', definition:'To give someone the confidence or authority to do something.', example:'We empower our colleagues to share new ideas.', date:'2026-12-04', status:'Scheduled', scheduledAt:'2026-12-04T08:30:00.000Z', likes:0, liked:false, favorite:false, createdAt:'2026-12-03T02:30:00.000Z', updatedAt:'2026-12-03T02:30:00.000Z' },
    { id:'p5', content:'A fresh perspective', category:'POD', pronunciation:'', partOfSpeech:'', definition:'A new way of looking at a situation.', example:'Your idea gives us a fresh perspective.', date:'2026-12-04', status:'Draft', likes:0, liked:false, favorite:false, createdAt:'2026-12-03T02:30:00.000Z', updatedAt:'2026-12-03T02:30:00.000Z' },
  ];
  private comments: CommunityComment[] = [
    { id:'c1', postId:'w1', name:'May Thiri', department:'Commercial', initials:'MT', text:'The proposal sounds plausible after reviewing the numbers.', date:'2026-12-03T08:00:00Z', likes:24, liked:false, hidden:false },
    { id:'c2', postId:'w1', name:'Ko Aung', department:'Supply Chain', initials:'KA', text:'It’s plausible that a small change can make a big difference.', date:'2026-12-03T07:50:00Z', likes:18, liked:false, hidden:false },
    { id:'c3', postId:'w1', name:'Su Su', department:'People Team', initials:'SS', text:'It’s a plausible idea. Let’s explore it further!', date:'2026-12-03T07:45:00Z', likes:12, liked:false, hidden:false },
    { id:'c4', postId:'p1', name:'Nay Lin', department:'Operations', initials:'NL', text:'We need to think outside the box to improve our process.', date:'2026-12-03T07:30:00Z', likes:22, liked:false, hidden:false },
    { id:'c5', postId:'w2', name:'May Thiri', department:'Commercial', initials:'MT', text:'A resilient team turns every challenge into an opportunity.', date:'2026-12-02T08:00:00Z', likes:16, liked:false, hidden:false },
  ];
  private activities = new Map<string, Activity[]>();
  private relations: RelationStore = { postLikes:new Set(), commentLikes:new Set(), favorites:new Set() };

  constructor(storageFile?: string) {
    this.storageFile = storageFile ? resolve(storageFile) : null;
    if (this.storageFile && existsSync(this.storageFile)) {
      try {
        const saved = JSON.parse(readFileSync(this.storageFile, 'utf8')) as {
          contents?: LearningContent[];
          comments?: CommunityComment[];
          activities?: Record<string, Activity[]>;
          relations?: { postLikes:string[]; commentLikes:string[]; favorites:string[] };
          displayConfigurations?: DisplayConfiguration[];
        };
        if (saved.contents) this.contents = saved.contents;
        if (saved.comments) this.comments = saved.comments;
        if (saved.activities) this.activities = new Map(Object.entries(saved.activities));
        if (saved.relations) this.relations = {
          postLikes:new Set(saved.relations.postLikes),
          commentLikes:new Set(saved.relations.commentLikes),
          favorites:new Set(saved.relations.favorites),
        };
        if (saved.displayConfigurations) this.displayConfigurations = saved.displayConfigurations;
        return;
      } catch (error) {
        console.error('Unable to load THRIVE storage; seeding repository defaults.', error);
      }
    }
  }

  private persist() {
    if (!this.storageFile) return;
    mkdirSync(dirname(this.storageFile), { recursive:true });
    writeFileSync(this.storageFile, JSON.stringify({
      contents:this.contents,
      comments:this.comments,
      activities:Object.fromEntries(this.activities),
      relations:{
        postLikes:[...this.relations.postLikes],
        commentLikes:[...this.relations.commentLikes],
        favorites:[...this.relations.favorites],
      },
      displayConfigurations:this.displayConfigurations,
    }, null, 2), 'utf8');
  }

  private withEmployee(content: LearningContent, employeeId?: string): LearningContent {
    return employeeId ? { ...content, liked:this.relations.postLikes.has(relationKey(employeeId, content.id)), favorite:this.relations.favorites.has(relationKey(employeeId, content.id)) } : { ...content, liked:false, favorite:false };
  }

  private recordActivity(employeeId: string, postId: string, type: Activity['type'], text: string) {
    const items = this.activities.get(employeeId) ?? [];
    items.unshift({ id:randomUUID(), postId, type, date:new Date().toISOString(), text });
    this.activities.set(employeeId, items);
  }

  private paginate<T>(items: T[], limit: number, cursor?: string): Page<T> {
    const start = cursor ? Number(cursor) : 0;
    const safeStart = Number.isInteger(start) && start >= 0 ? start : 0;
    const page = items.slice(safeStart, safeStart + limit);
    return { items:page, nextCursor:safeStart + limit < items.length ? String(safeStart + limit) : null };
  }

  async listContent(filters: ContentFilters): Promise<Page<LearningContent>> {
    let items = [...this.contents];
    if (filters.status) items = items.filter(item => item.status === filters.status);
    if (filters.category) items = items.filter(item => item.category === filters.category);
    if (filters.search) {
      const search = filters.search.toLowerCase();
      items = items.filter(item => `${item.content} ${item.definition} ${item.example}`.toLowerCase().includes(search));
    }
    if (filters.start) items = items.filter(item => item.date >= filters.start!);
    if (filters.end) items = items.filter(item => item.date <= filters.end!);
    if (filters.favorite && filters.employeeId) items = items.filter(item => this.relations.favorites.has(relationKey(filters.employeeId!, item.id)));
    items.sort((a,b) => b.date.localeCompare(a.date) || (b.publishedAt ?? b.scheduledAt ?? '').localeCompare(a.publishedAt ?? a.scheduledAt ?? ''));
    const page = this.paginate(items, filters.limit, filters.cursor);
    return { items:page.items.map(item => this.withEmployee(item, filters.employeeId)), nextCursor:page.nextCursor };
  }

  async getContent(id: string, employeeId?: string): Promise<LearningContent | null> {
    const content = this.contents.find(item => item.id === id);
    return content ? this.withEmployee(content, employeeId) : null;
  }

  async createContent(input: Omit<LearningContent, 'id' | 'likes' | 'liked' | 'favorite' | 'createdAt' | 'updatedAt'> & { scheduledAt?: string; publishedAt?: string }, actor: EmployeeIdentity): Promise<LearningContent> {
    const now = new Date().toISOString();
    const content: LearningContent = { ...input, id:randomUUID(), likes:0, liked:false, favorite:false, pronunciation:input.category === 'WOD' ? input.pronunciation : '', partOfSpeech:input.category === 'WOD' ? input.partOfSpeech : '', createdAt:now, updatedAt:now };
    this.contents.unshift(content);
    this.persist();
    return content;
  }

  async updateContent(id: string, input: Partial<Omit<LearningContent, 'id' | 'likes' | 'liked' | 'favorite' | 'createdAt' | 'updatedAt'>>, actor: EmployeeIdentity): Promise<LearningContent | null> {
    const index = this.contents.findIndex(item => item.id === id);
    if (index < 0) return null;
    const old = this.contents[index]!;
    const normalized = { ...input, ...(input.category ? { pronunciation:input.category === 'WOD' ? input.pronunciation ?? old.pronunciation : '', partOfSpeech:input.category === 'WOD' ? input.partOfSpeech ?? old.partOfSpeech : '' } : {}) };
    const updated = { ...old, ...normalized, updatedAt:new Date().toISOString() };
    this.contents[index] = updated;
    this.persist();
    return updated;
  }

  async publishContent(id: string, actor: EmployeeIdentity): Promise<LearningContent | null> {
    const index = this.contents.findIndex(item => item.id === id);
    if (index < 0) return null;
    const now = new Date();
    const date = new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Yangon', year:'numeric', month:'2-digit', day:'2-digit' }).format(now);
    const { scheduledAt: _scheduledAt, ...current } = this.contents[index]!;
    this.contents[index] = { ...current, status:'Published', date, publishedAt:now.toISOString(), updatedAt:now.toISOString() };
    this.persist();
    return this.contents[index]!;
  }

  async deleteContent(id: string, actor: EmployeeIdentity): Promise<boolean> {
    const before = this.contents.length;
    this.contents = this.contents.filter(item => item.id !== id);
    if (before !== this.contents.length) this.comments = this.comments.filter(comment => comment.postId !== id);
    this.persist();
    return before !== this.contents.length;
  }

  async listComments(contentId: string, employeeId: string, sort: 'relevant' | 'newest', limit: number, cursor?: string): Promise<Page<CommunityComment>> {
    let items = this.comments.filter(comment => comment.postId === contentId && !comment.hidden).map(comment => ({ ...comment, liked:this.relations.commentLikes.has(relationKey(employeeId, comment.id)) }));
    items.sort((a,b) => sort === 'newest' ? b.date.localeCompare(a.date) : b.likes-a.likes || b.date.localeCompare(a.date));
    return this.paginate(items, limit, cursor);
  }

  async createComment(contentId: string, text: string, employee: EmployeeIdentity): Promise<CommunityComment | null> {
    const content = this.contents.find(item => item.id === contentId && item.status === 'Published');
    if (!content) return null;
    if (!validateCommentSentence(text, content).valid) return null;
    const comment: CommunityComment = { id:randomUUID(), postId:contentId, name:employee.displayName, department:employee.department, initials:initials(employee.displayName), text, date:new Date().toISOString(), likes:0, liked:false, hidden:false };
    this.comments.unshift(comment);
    this.recordActivity(employee.employeeId, contentId, 'Comments', text);
    this.persist();
    return comment;
  }

  async moderateComment(id: string, hidden: boolean, reason: string | undefined, actor: EmployeeIdentity): Promise<CommunityComment | null> {
    const index = this.comments.findIndex(comment => comment.id === id);
    if (index < 0) return null;
    this.comments[index] = { ...this.comments[index]!, hidden };
    this.persist();
    return this.comments[index]!;
  }

  async deleteComment(id: string, actor: EmployeeIdentity): Promise<boolean> {
    const before = this.comments.length;
    this.comments = this.comments.filter(comment => comment.id !== id);
    this.persist();
    return before !== this.comments.length;
  }

  async setPostLike(contentId: string, employeeId: string, liked: boolean): Promise<{ liked:boolean; likes:number } | null> {
    const content = this.contents.find(item => item.id === contentId);
    if (!content) return null;
    const key = relationKey(employeeId, contentId);
    const had = this.relations.postLikes.has(key);
    if (liked && !had) { this.relations.postLikes.add(key); content.likes += 1; this.recordActivity(employeeId, contentId, 'Likes Given', `Liked ${content.content}.`); }
    if (!liked && had) { this.relations.postLikes.delete(key); content.likes = Math.max(0, content.likes - 1); }
    this.persist();
    return { liked:this.relations.postLikes.has(key), likes:content.likes };
  }

  async setCommentLike(commentId: string, employeeId: string, liked: boolean): Promise<{ liked:boolean; likes:number } | null> {
    const comment = this.comments.find(item => item.id === commentId && !item.hidden);
    if (!comment) return null;
    const key = relationKey(employeeId, commentId);
    const had = this.relations.commentLikes.has(key);
    if (liked && !had) { this.relations.commentLikes.add(key); comment.likes += 1; this.recordActivity(employeeId, comment.postId, 'Likes Given', `Liked ${comment.name}’s sentence.`); }
    if (!liked && had) { this.relations.commentLikes.delete(key); comment.likes = Math.max(0, comment.likes - 1); }
    this.persist();
    return { liked:this.relations.commentLikes.has(key), likes:comment.likes };
  }

  async setFavorite(contentId: string, employeeId: string, favorite: boolean): Promise<{ favorite:boolean } | null> {
    const content = this.contents.find(item => item.id === contentId);
    if (!content) return null;
    const key = relationKey(employeeId, contentId);
    const had = this.relations.favorites.has(key);
    if (favorite && !had) { this.relations.favorites.add(key); this.recordActivity(employeeId, contentId, 'Favorites Added', `Saved ${content.content} to your favorites.`); }
    if (!favorite && had) this.relations.favorites.delete(key);
    content.favorite = this.relations.favorites.has(key);
    this.persist();
    return { favorite:content.favorite };
  }

  async listFavorites(employeeId: string, limit: number, cursor?: string): Promise<Page<LearningContent>> {
    const items = this.contents.filter(item => item.status === 'Published' && this.relations.favorites.has(relationKey(employeeId, item.id))).sort((a,b) => b.date.localeCompare(a.date));
    return { items:this.paginate(items, limit, cursor).items.map(item => this.withEmployee(item, employeeId)), nextCursor:this.paginate(items, limit, cursor).nextCursor };
  }

  async listActivities(employeeId: string, type: string | undefined, limit: number, cursor?: string): Promise<Page<Activity>> {
    let items = this.activities.get(employeeId) ?? [];
    if (type) items = items.filter(item => item.type === type);
    return this.paginate(items, limit, cursor);
  }

  async getDashboard(from?: string, to?: string): Promise<Record<string, unknown>> {
    const published = this.contents.filter(item => item.status === 'Published' && (!from || item.date >= from) && (!to || item.date <= to));
    const comments = this.comments.filter(comment => !comment.hidden && (!from || comment.date.slice(0,10) >= from) && (!to || comment.date.slice(0,10) <= to));
    const postReactions = published.reduce((sum,item) => sum + item.likes, 0);
    const commentReactions = comments.reduce((sum,item) => sum + item.likes, 0);
    const participants = new Set(comments.map(comment => `${comment.name}|${comment.department}`)).size;
    const dates = new Set<string>([
      ...published.map(item => item.date),
      ...comments.map(comment => comment.date.slice(0,10)),
    ]);
    const start = from ?? [...dates].sort()[0] ?? '';
    const end = to ?? [...dates].sort().at(-1) ?? '';
    const series: Array<{date:string;participants:number;comments:number;reactions:number;favorites:number}> = [];
    if (start && end) {
      const cursor = new Date(`${start}T12:00:00Z`);
      const final = new Date(`${end}T12:00:00Z`);
      for (; cursor <= final; cursor.setUTCDate(cursor.getUTCDate()+1)) {
        const date = cursor.toISOString().slice(0,10);
        const dayComments = comments.filter(comment => comment.date.slice(0,10) === date);
        const dayPosts = published.filter(item => item.date === date);
        series.push({
          date,
          participants:new Set(dayComments.map(comment => `${comment.name}|${comment.department}`)).size,
          comments:dayComments.length,
          reactions:dayPosts.reduce((sum,item)=>sum+item.likes,0)+dayComments.reduce((sum,item)=>sum+item.likes,0),
          favorites:[...this.relations.favorites].filter(key => published.some(item => key.endsWith(`:${item.id}`))).length,
        });
      }
    }
    const departmentMap = new Map<string, number>();
    for (const comment of comments) departmentMap.set(comment.department, (departmentMap.get(comment.department) ?? 0)+1);
    const departments = [...departmentMap.entries()].map(([name,value])=>({ name,value }));
    return {
      totals:{ participants, comments:comments.length, reactions:postReactions+commentReactions, favorites:[...this.relations.favorites].length },
      published:{ words:published.filter(item => item.category === 'WOD').length, phrases:published.filter(item => item.category === 'POD').length },
      series,
      departments,
      mostEngaging:published.sort((a,b) => b.likes-a.likes).slice(0,5).map(item => ({ id:item.id, content:item.content, category:item.category, likes:item.likes })),
      topComments:[...comments].sort((a,b) => b.likes-a.likes).slice(0,5),
    };
  }

  async getDisplay(): Promise<{ posts:LearningContent[]; comments:CommunityComment[]; stats:{ participants:number; expressions:number; reactions:number }; updatedAt:string }> {
    const payload = await this.getDisplayPayload();
    const posts = [payload.word, payload.phrase].filter((item): item is LearningContent => item !== null).map(item => ({ ...item, liked:false, favorite:false }));
    return { posts, comments:payload.comments, stats:{ participants:payload.statistics.participants, expressions:payload.statistics.sharedExpressions, reactions:payload.statistics.reactions }, updatedAt:payload.updatedAt };
  }

  private yangonDisplayDate(date = new Date()) {
    return new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Yangon', year:'numeric', month:'2-digit', day:'2-digit' }).format(date);
  }

  private latestPublished(category: 'WOD'|'POD') {
    return this.contents
      .filter(item => item.status === 'Published' && item.category === category && item.deletedAt === undefined)
      .sort((a,b) => {
        const aTime = a.publishedAt ? Date.parse(a.publishedAt) : 0;
        const bTime = b.publishedAt ? Date.parse(b.publishedAt) : 0;
        if (bTime !== aTime) return bTime-aTime;
        return b.id.localeCompare(a.id);
      })[0] ?? null;
  }

  private resolveSelection(category: 'WOD'|'POD', selection: DisplayConfiguration['wordSelection'], displayDate: string) {
    if (selection.mode === 'manual' && selection.contentId) {
      const selected = this.contents.find(item => item.id === selection.contentId && item.category === category && item.status === 'Published');
      if (selected) return { item:selected, selection, fallback:false };
    }
    const latest = this.latestPublished(category);
    const fallbackSelection: DisplayConfiguration['wordSelection'] = selection.mode === 'manual'
      ? { mode:'manual', ...(latest ? { contentId:latest.id } : {}), fallback:true }
      : { mode:'automatic' };
    return { item:latest, selection:fallbackSelection, fallback:selection.mode === 'manual' };
  }

  async getAdminDisplay(displayDate?: string): Promise<{displayDate:string;configuration:DisplayConfiguration;word:LearningContent|null;phrase:LearningContent|null}> {
    const date = displayDate ?? this.yangonDisplayDate();
    const existing = this.displayConfigurations.find(item => item.displayDate === date);
    const configuration: DisplayConfiguration = existing ?? {
      id:`display:${date}`,
      displayDate:date,
      wordSelection:{ mode:'automatic' },
      phraseSelection:{ mode:'automatic' },
      updatedAt:new Date().toISOString(),
    };
    const wordResolved = this.resolveSelection('WOD', configuration.wordSelection, date);
    const phraseResolved = this.resolveSelection('POD', configuration.phraseSelection, date);
    const resolvedConfiguration: DisplayConfiguration = {
      ...configuration,
      wordSelection:wordResolved.selection,
      phraseSelection:phraseResolved.selection,
    };
    return { displayDate:date, configuration:resolvedConfiguration, word:wordResolved.item, phrase:phraseResolved.item };
  }

  async saveDisplayConfiguration(displayDate: string, wordSelection: {mode:'automatic'|'manual';contentId?:string}, phraseSelection: {mode:'automatic'|'manual';contentId?:string}, actor: EmployeeIdentity): Promise<DisplayConfiguration> {
    for (const [category, selection] of [['WOD',wordSelection],['POD',phraseSelection]] as const) {
      if (selection.mode === 'manual') {
        if (!selection.contentId) throw new Error(`Choose a published ${category} before saving.`);
        const content = this.contents.find(item => item.id === selection.contentId);
        if (!content || content.category !== category || content.status !== 'Published') throw new Error(`The selected ${category} is not published and eligible.`);
      }
    }
    const configuration: DisplayConfiguration = {
      id:`display:${displayDate}`,
      displayDate,
      wordSelection:{ ...wordSelection, ...(wordSelection.contentId ? { contentId:wordSelection.contentId } : {}) },
      phraseSelection:{ ...phraseSelection, ...(phraseSelection.contentId ? { contentId:phraseSelection.contentId } : {}) },
      updatedBy:actor.employeeId,
      updatedAt:new Date().toISOString(),
    };
    if (configuration.wordSelection.mode === 'automatic') delete configuration.wordSelection.contentId;
    if (configuration.phraseSelection.mode === 'automatic') delete configuration.phraseSelection.contentId;
    const index = this.displayConfigurations.findIndex(item => item.displayDate === displayDate);
    if (index >= 0) this.displayConfigurations[index] = configuration; else this.displayConfigurations.push(configuration);
    this.persist();
    return configuration;
  }

  async getAvailableDisplayContent(category: 'WOD'|'POD', search?: string): Promise<LearningContent[]> {
    let items = this.contents.filter(item => item.status === 'Published' && item.category === category);
    if (search?.trim()) {
      const needle = search.trim().toLowerCase();
      items = items.filter(item => `${item.content} ${item.definition} ${item.example}`.toLowerCase().includes(needle));
    }
    return [...items].sort((a,b) => {
      const time = (b.publishedAt ? Date.parse(b.publishedAt) : 0)-(a.publishedAt ? Date.parse(a.publishedAt) : 0);
      return time || b.id.localeCompare(a.id);
    }).map(item => ({ ...item, liked:false, favorite:false }));
  }

  async getDisplayPayload(displayDate?: string): Promise<DisplayResponse> {
    const date = displayDate ?? this.yangonDisplayDate();
    const existing = this.displayConfigurations.find(item => item.displayDate === date);
    const configuration: DisplayConfiguration = existing ?? {
      id:`display:${date}`,
      displayDate:date,
      wordSelection:{ mode:'automatic' },
      phraseSelection:{ mode:'automatic' },
      updatedAt:new Date().toISOString(),
    };
    const wordResolved = this.resolveSelection('WOD', configuration.wordSelection, date);
    const phraseResolved = this.resolveSelection('POD', configuration.phraseSelection, date);
    const selectedIds = [wordResolved.item?.id, phraseResolved.item?.id].filter((id): id is string => Boolean(id));
    const comments: DisplayComment[] = this.comments
      .filter(comment => !comment.hidden && selectedIds.includes(comment.postId))
      .sort((a,b) => b.likes-a.likes || b.date.localeCompare(a.date))
      .map(comment => ({ ...comment, contentId:comment.postId, liked:false }));
    const participants = new Set(comments.map(comment => `${comment.name}|${comment.department}`)).size;
    const reactions = (wordResolved.item?.likes ?? 0)+(phraseResolved.item?.likes ?? 0)+comments.reduce((sum, comment) => sum+comment.likes,0);
    return {
      displayDate:date,
      word:wordResolved.item ? { ...wordResolved.item, liked:false, favorite:false } : null,
      phrase:phraseResolved.item ? { ...phraseResolved.item, liked:false, favorite:false } : null,
      wordSelection:wordResolved.selection,
      phraseSelection:phraseResolved.selection,
      comments,
      statistics:{ participants, sharedExpressions:comments.length, reactions },
      updatedAt:new Date().toISOString(),
    };
  }
}
