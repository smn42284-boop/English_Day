import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { ThriveRepository } from '../repositories/repository.js';
import { requireAdmin, requireEmployee } from '../auth/auth.middleware.js';
import { PowerAutomatePublisher } from '../publication/power-automate.js';
import { validateCommentSentence } from '../comments/comment-validation.js';
import type { EmployeeIdentity } from '../domain/types.js';
import type { Category, ContentStatus, LearningContent } from '../domain/types.js';
import { validate } from '../middleware/validate.js';

const contentSchema = z.object({
  content:z.string().trim().min(1).max(200),
  category:z.enum(['WOD','POD']),
  pronunciation:z.string().trim().max(200).default(''),
  partOfSpeech:z.string().trim().max(100).default(''),
  definition:z.string().trim().min(1).max(2000),
  example:z.string().trim().min(1).max(2000),
  date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status:z.enum(['Draft','Scheduled','Published','Archived']).optional(),
  scheduledAt:z.string().datetime().optional(),
  action:z.enum(['draft','publishNow','schedule']).optional(),
});

const createContentSchema = contentSchema.extend({ action:z.enum(['draft','publishNow','schedule']) });
const listSchema = z.object({ status:z.string().optional(), category:z.enum(['WOD','POD']).optional(), search:z.string().optional(), favorite:z.enum(['true','false']).optional(), start:z.string().optional(), end:z.string().optional(), limit:z.coerce.number().int().min(1).max(100).default(15), cursor:z.string().optional() });

function employee(request: Request): EmployeeIdentity {
  return request.identity!;
}

function pagination(request: Request) {
  return { limit:request.query.limit ? Number(request.query.limit) : 15, cursor:typeof request.query.cursor === 'string' ? request.query.cursor : undefined };
}

function routeParam(request: Request, name: string): string {
  const value = request.params[name];
  return typeof value === 'string' ? value : '';
}

export function apiRouter(repository: ThriveRepository, publisher: PowerAutomatePublisher) {
  const router = Router();

  router.get('/health', (_request, response) => {
    response.status(200).json({ status:'ok', service:'thrive-backend', repository:'in-memory', cosmosEnabled:false, entraEnabled:false, powerAutomateEnabled:false });
  });

  router.get('/me', requireEmployee, (request, response) => {
    response.status(200).json(employee(request));
  });

  router.get('/content', requireEmployee, validate(listSchema, 'query'), async (request, response, next) => {
    try {
      const query = request.query as unknown as z.infer<typeof listSchema>;
      const filters = {
        status:'Published',
        limit:typeof query.limit === 'number' ? query.limit : 15,
        employeeId:employee(request).employeeId,
        ...(query.category ? { category:query.category } : {}),
        ...(query.search ? { search:query.search } : {}),
        ...(query.favorite ? { favorite:query.favorite === 'true' } : {}),
        ...(query.start ? { start:query.start } : {}),
        ...(query.end ? { end:query.end } : {}),
        ...(query.cursor ? { cursor:query.cursor } : {}),
      };
      const page = await repository.listContent(filters);
      response.status(200).json(page);
    } catch (error) { next(error); }
  });

  router.get('/content/:id', requireEmployee, async (request, response, next) => {
    try {
      const content = await repository.getContent(routeParam(request,'id'), employee(request).employeeId);
      if (!content || content.status !== 'Published') {
        response.status(404).json({ error:{ code:'NOT_FOUND', message:'Published content not found.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      response.status(200).json(content);
    } catch (error) { next(error); }
  });

  router.put('/content/:id/like', requireEmployee, async (request, response, next) => {
    try {
      const result = await repository.setPostLike(routeParam(request,'id'), employee(request).employeeId, true);
      if (!result) {
        response.status(404).json({ error:{ code:'NOT_FOUND', message:'Content not found.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      response.status(200).json(result);
    } catch (error) { next(error); }
  });

  router.delete('/content/:id/like', requireEmployee, async (request, response, next) => {
    try {
      const result = await repository.setPostLike(routeParam(request,'id'), employee(request).employeeId, false);
      if (!result) {
        response.status(404).json({ error:{ code:'NOT_FOUND', message:'Content not found.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      response.status(200).json(result);
    } catch (error) { next(error); }
  });

  router.put('/favorites/:contentId', requireEmployee, async (request, response, next) => {
    try {
      const result = await repository.setFavorite(routeParam(request,'contentId'), employee(request).employeeId, true);
      if (!result) {
        response.status(404).json({ error:{ code:'NOT_FOUND', message:'Content not found.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      response.status(200).json(result);
    } catch (error) { next(error); }
  });

  router.delete('/favorites/:contentId', requireEmployee, async (request, response, next) => {
    try {
      const result = await repository.setFavorite(routeParam(request,'contentId'), employee(request).employeeId, false);
      if (!result) {
        response.status(404).json({ error:{ code:'NOT_FOUND', message:'Content not found.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      response.status(200).json(result);
    } catch (error) { next(error); }
  });

  router.get('/favorites', requireEmployee, async (request, response, next) => {
    try {
      const page = await repository.listFavorites(employee(request).employeeId, pagination(request).limit, pagination(request).cursor);
      response.status(200).json(page);
    } catch (error) { next(error); }
  });

  router.get('/me/activities', requireEmployee, async (request, response, next) => {
    try {
      const type = typeof request.query.type === 'string' ? request.query.type : undefined;
      const page = await repository.listActivities(employee(request).employeeId, type, pagination(request).limit, pagination(request).cursor);
      response.status(200).json(page);
    } catch (error) { next(error); }
  });

  router.get('/content/:id/comments', requireEmployee, async (request, response, next) => {
    try {
      const content = await repository.getContent(routeParam(request,'id'), employee(request).employeeId);
      if (!content || content.status !== 'Published') {
        response.status(404).json({ error:{ code:'NOT_FOUND', message:'Published content not found.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      const sort = request.query.sort === 'newest' ? 'newest' : 'relevant';
      const page = await repository.listComments(routeParam(request,'id'), employee(request).employeeId, sort, pagination(request).limit, pagination(request).cursor);
      response.status(200).json(page);
    } catch (error) { next(error); }
  });

  const commentSchema = z.object({ text:z.string().min(1).max(500).refine(text => text.trim().length > 0, 'Sentence is required.') });
  router.post('/content/:id/comments', requireEmployee, validate(commentSchema, 'body'), async (request, response, next) => {
    try {
      const body = request.body as z.infer<typeof commentSchema>;
      const id = routeParam(request,'id');
      const content = await repository.getContent(id, employee(request).employeeId);
      if (!content || content.status !== 'Published') {
        response.status(404).json({ error:{ code:'NOT_FOUND', message:'Published content not found.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      const validation = validateCommentSentence(body.text, content);
      if (!validation.valid) {
        response.status(422).json({ error:{ code:'COMMENT_TARGET_MISSING', message:validation.message, details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      const comment = await repository.createComment(id, body.text, employee(request));
      if (!comment) {
        response.status(409).json({ error:{ code:'COMMENT_NOT_SAVED', message:'Your sentence could not be saved. Please try again.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      response.status(201).json({ comment });
    } catch (error) { next(error); }
  });

  router.put('/comments/:id/like', requireEmployee, async (request, response, next) => {
    try {
      const result = await repository.setCommentLike(routeParam(request,'id'), employee(request).employeeId, true);
      if (!result) {
        response.status(404).json({ error:{ code:'NOT_FOUND', message:'Comment not found or not visible.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      response.status(200).json(result);
    } catch (error) { next(error); }
  });

  router.delete('/comments/:id/like', requireEmployee, async (request, response, next) => {
    try {
      const result = await repository.setCommentLike(routeParam(request,'id'), employee(request).employeeId, false);
      if (!result) {
        response.status(404).json({ error:{ code:'NOT_FOUND', message:'Comment not found or not visible.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      response.status(200).json(result);
    } catch (error) { next(error); }
  });

  router.get('/admin/content', requireAdmin, validate(listSchema, 'query'), async (request, response, next) => {
    try {
      const query = request.query as unknown as z.infer<typeof listSchema>;
      const filters = {
        limit:typeof query.limit === 'number' ? query.limit : 15,
        employeeId:employee(request).employeeId,
        ...(query.status ? { status:query.status } : {}),
        ...(query.category ? { category:query.category } : {}),
        ...(query.search ? { search:query.search } : {}),
        ...(query.start ? { start:query.start } : {}),
        ...(query.end ? { end:query.end } : {}),
        ...(query.cursor ? { cursor:query.cursor } : {}),
      };
      const page = await repository.listContent(filters);
      response.status(200).json(page);
    } catch (error) { next(error); }
  });

  router.post('/admin/content', requireAdmin, validate(createContentSchema, 'body'), async (request, response, next) => {
    try {
      const body = request.body as z.infer<typeof createContentSchema>;
      if (body.category === 'WOD' && !body.partOfSpeech.trim()) {
        response.status(422).json({ error:{ code:'VALIDATION_FAILED', message:'Part of speech is required for WOD content.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      if (body.action === 'schedule') {
        if (!body.scheduledAt) {
          response.status(422).json({ error:{ code:'VALIDATION_FAILED', message:'A future scheduledAt is required.', details:null, requestId:request.headers['x-request-id'] ?? null } });
          return;
        }
        if (new Date(body.scheduledAt).getTime() <= Date.now()) {
          response.status(422).json({ error:{ code:'VALIDATION_FAILED', message:'Choose a future publication date and time.', details:null, requestId:request.headers['x-request-id'] ?? null } });
          return;
        }
      }
      const status: ContentStatus = body.action === 'publishNow' ? 'Published' : body.action === 'schedule' ? 'Scheduled' : 'Draft';
      const now = new Date().toISOString();
      const input: Omit<LearningContent, 'id' | 'likes' | 'liked' | 'favorite' | 'createdAt' | 'updatedAt'> & { scheduledAt?: string; publishedAt?: string } = {
        content:body.content,
        category:body.category as Category,
        pronunciation:body.category === 'WOD' ? body.pronunciation : '',
        partOfSpeech:body.category === 'WOD' ? body.partOfSpeech : '',
        definition:body.definition,
        example:body.example,
        date:body.date,
        status,
        ...(body.action === 'schedule' && body.scheduledAt ? { scheduledAt:body.scheduledAt } : {}),
        ...(body.action === 'publishNow' ? { publishedAt:now } : {}),
      };
      const content = await repository.createContent(input, employee(request));
      if (body.action === 'publishNow') {
        await publisher.trigger({
          eventId:`publication:${content.id}:1`,
          contentId:content.id,
          category:content.category,
          content:content.content,
          definition:content.definition,
          example:content.example,
          publishedAt:content.publishedAt ?? now,
        });
      }
      response.status(201).json({ content });
    } catch (error) { next(error); }
  });

  const updateContentSchema = contentSchema.partial().omit({ status:true, scheduledAt:true }).extend({ scheduledAt:z.string().datetime().optional() });
  router.patch('/admin/content/:id', requireAdmin, validate(updateContentSchema, 'body'), async (request, response, next) => {
    try {
      const body = request.body as z.infer<typeof updateContentSchema>;
      const update = {
        ...(body.content !== undefined ? { content:body.content } : {}),
        ...(body.category !== undefined ? { category:body.category } : {}),
        ...(body.pronunciation !== undefined ? { pronunciation:body.pronunciation } : {}),
        ...(body.partOfSpeech !== undefined ? { partOfSpeech:body.partOfSpeech } : {}),
        ...(body.definition !== undefined ? { definition:body.definition } : {}),
        ...(body.example !== undefined ? { example:body.example } : {}),
        ...(body.date !== undefined ? { date:body.date } : {}),
        ...(body.scheduledAt !== undefined ? { scheduledAt:body.scheduledAt } : {}),
      };
      const content = await repository.updateContent(routeParam(request,'id'), update, employee(request));
      if (!content) {
        response.status(404).json({ error:{ code:'NOT_FOUND', message:'Content not found.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      response.status(200).json({ content });
    } catch (error) { next(error); }
  });

  router.delete('/admin/content/:id', requireAdmin, async (request, response, next) => {
    try {
      const deleted = await repository.deleteContent(routeParam(request,'id'), employee(request));
      if (!deleted) {
        response.status(404).json({ error:{ code:'NOT_FOUND', message:'Content not found.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      response.status(204).send();
    } catch (error) { next(error); }
  });

  router.post('/admin/content/:id/publish', requireAdmin, async (request, response, next) => {
    try {
      const id = routeParam(request,'id');
      const existing = await repository.getContent(id);
      if (existing?.status === 'Published') {
        response.status(409).json({ error:{ code:'ALREADY_PUBLISHED', message:'Content is already published.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      const content = await repository.publishContent(id, employee(request));
      if (!content) {
        response.status(404).json({ error:{ code:'NOT_FOUND', message:'Content not found.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      const publishedAt = content.publishedAt ?? new Date().toISOString();
      await publisher.trigger({ eventId:`publication:${content.id}:1`, contentId:content.id, category:content.category, content:content.content, definition:content.definition, example:content.example, publishedAt });
      response.status(200).json({ content });
    } catch (error) { next(error); }
  });

  router.patch('/admin/comments/:id/moderation', requireAdmin, validate(z.object({ hidden:z.boolean(), reason:z.string().max(500).optional() }), 'body'), async (request, response, next) => {
    try {
      const body = request.body as { hidden:boolean; reason?:string };
      const comment = await repository.moderateComment(routeParam(request,'id'), body.hidden, body.reason, employee(request));
      if (!comment) {
        response.status(404).json({ error:{ code:'NOT_FOUND', message:'Comment not found.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      response.status(200).json({ comment });
    } catch (error) { next(error); }
  });

  router.delete('/admin/comments/:id/moderation', requireAdmin, async (request, response, next) => {
    try {
      const deleted = await repository.deleteComment(routeParam(request,'id'), employee(request));
      if (!deleted) {
        response.status(404).json({ error:{ code:'NOT_FOUND', message:'Comment not found.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      response.status(204).send();
    } catch (error) { next(error); }
  });

  router.get('/admin/dashboard', requireAdmin, async (request, response, next) => {
    try {
      const from = typeof request.query.from === 'string' ? request.query.from : undefined;
      const to = typeof request.query.to === 'string' ? request.query.to : undefined;
      response.status(200).json(await repository.getDashboard(from, to));
    } catch (error) { next(error); }
  });

  router.get('/admin/display', requireAdmin, async (request, response, next) => {
    try {
      const displayDate = typeof request.query.displayDate === 'string' ? request.query.displayDate : undefined;
      response.status(200).json(await repository.getAdminDisplay(displayDate));
    } catch (error) { next(error); }
  });

  const displaySelectionSchema = z.object({
    mode:z.enum(['automatic','manual']),
    contentId:z.string().min(1).optional(),
  });
  const displayConfigSchema = z.object({
    displayDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    wordSelection:displaySelectionSchema,
    phraseSelection:displaySelectionSchema,
  });
  router.put('/admin/display', requireAdmin, validate(displayConfigSchema, 'body'), async (request, response, next) => {
    try {
      const body = request.body as z.infer<typeof displayConfigSchema>;
      const wordSelection = body.wordSelection.mode === 'manual'
        ? body.wordSelection.contentId ? { mode:'manual' as const, contentId:body.wordSelection.contentId } : { mode:'manual' as const }
        : { mode:'automatic' as const };
      const phraseSelection = body.phraseSelection.mode === 'manual'
        ? body.phraseSelection.contentId ? { mode:'manual' as const, contentId:body.phraseSelection.contentId } : { mode:'manual' as const }
        : { mode:'automatic' as const };
      const configuration = await repository.saveDisplayConfiguration(body.displayDate, wordSelection, phraseSelection, employee(request));
      response.status(200).json({ configuration });
    } catch (error) {
      if (error instanceof Error) {
        response.status(422).json({ error:{ code:'DISPLAY_SELECTION_INVALID', message:error.message, details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      next(error);
    }
  });

  router.get('/admin/display/available-content', requireAdmin, async (request, response, next) => {
    try {
      const category = request.query.category;
      if (category !== 'WOD' && category !== 'POD') {
        response.status(400).json({ error:{ code:'INVALID_REQUEST', message:'category must be WOD or POD.', details:null, requestId:request.headers['x-request-id'] ?? null } });
        return;
      }
      const search = typeof request.query.search === 'string' ? request.query.search : undefined;
      response.status(200).json({ items:await repository.getAvailableDisplayContent(category, search) });
    } catch (error) { next(error); }
  });

  router.get('/display', async (request, response, next) => {
    try {
      const displayDate = typeof request.query.displayDate === 'string' ? request.query.displayDate : undefined;
      response.status(200).json(await repository.getDisplayPayload(displayDate));
    } catch (error) { next(error); }
  });

  return router;
}
