import type { LearningContent } from '@/types/thrive';

// Pure rendering only: the separate backend sends through Microsoft Graph.
// Colors are supplied by the sender's THRIVE brand configuration, not page styling.
export interface EmailPalette { background: string; card: string; ink: string; red: string; mint: string; orange: string; }
const escape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
export function learningEntryUrl(origin: string, id: string) {
  const base = new URL(origin);
  if (base.protocol !== 'https:') throw new Error('Use the deployed HTTPS THRIVE URL.');
  return new URL(`/posts/${encodeURIComponent(id)}`, base.origin).toString();
}
export function renderOutlookNotification(post: LearningContent, origin: string, palette: EmailPalette) {
  const link = learningEntryUrl(origin, post.id);
  const logo = new URL('/logo.png', origin).toString();
  const kind = post.category === 'WOD' ? 'Word' : 'Phrase';
  const accent = post.category === 'WOD' ? palette.mint : palette.orange;
  const safe = (color: string) => { if (!/^#[\da-f]{6}$/i.test(color)) throw new Error('Use a six-digit brand color.'); return color; };
  const background = safe(palette.background), card = safe(palette.card), ink = safe(palette.ink), red = safe(palette.red);
  return {
    subject: `THRIVE · New ${kind}: ${post.content}`,
    text: `THRIVE – MY ENGLISH DAY\nNew ${kind}: ${post.content}\n${post.category === 'WOD' ? `${post.pronunciation} · ${post.partOfSpeech}\n` : ''}${post.definition}\nExample: ${post.example}\nPublication date: ${post.date} (Myanmar time)\nOPEN THRIVE: ${link}`,
    html: `<!doctype html><html lang="en"><body style="margin:0;background:${background};color:${ink};font-family:Arial,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${card}"><tr><td style="padding:24px"><img src="${escape(logo)}" width="140" alt="THRIVE"><p style="font-weight:bold">MY ENGLISH DAY</p></td></tr><tr><td style="padding:16px 24px;background:${safe(accent)};font-weight:bold">NEW ${kind.toUpperCase()}</td></tr><tr><td style="padding:24px"><h1>${escape(post.content)}</h1>${post.category === 'WOD' ? `<p>${escape(post.pronunciation)} · ${escape(post.partOfSpeech)}</p>` : ''}<h2 style="font-size:14px">${post.category === 'WOD' ? 'DEFINITION' : 'MEANING'}</h2><p>${escape(post.definition)}</p><h2 style="font-size:14px">EXAMPLE</h2><p>${escape(post.example)}</p><p style="font-size:12px">${escape(post.date)} · Myanmar time</p><p style="padding-top:12px"><a href="${escape(link)}" style="display:inline-block;padding:14px 24px;background:${red};color:${card};font-weight:bold;text-decoration:none">OPEN THRIVE</a></p></td></tr></table></td></tr></table></body></html>`,
  };
}
