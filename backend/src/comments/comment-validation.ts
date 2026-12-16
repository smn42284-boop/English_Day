import type { LearningContent } from "../domain/types.js";

type PartOfSpeech = "verb" | "noun" | "adjective" | "phrase";

export type CommentValidationResult =
  | { valid: true; message: null; acceptedForms: string[]; matches: CommentMatch[] }
  | { valid: false; message: string; acceptedForms: string[]; matches: CommentMatch[] };

export interface CommentMatch {
  matchedText: string;
  start: number;
  end: number;
  matchedTarget: string;
}

interface IndexedToken {
  value: string;
  normalized: string;
  start: number;
  end: number;
}

const irregularForms: Record<PartOfSpeech, Record<string, string[]>> = {
  verb: {
    be: ["am", "is", "are", "was", "were", "being", "been"],
    become: ["becomes", "became", "becoming", "become"],
    begin: ["begins", "began", "beginning", "begun"],
    bite: ["bites", "bit", "biting", "bitten"],
    break: ["breaks", "broke", "breaking", "broken"],
    bring: ["brings", "brought", "bringing"],
    build: ["builds", "built", "building"],
    buy: ["buys", "bought", "buying"],
    catch: ["catches", "caught", "catching"],
    choose: ["chooses", "chose", "choosing", "chosen"],
    come: ["comes", "came", "coming"],
    do: ["does", "did", "doing", "done"],
    drink: ["drinks", "drank", "drinking", "drunk"],
    drive: ["drives", "drove", "driving", "driven"],
    eat: ["eats", "ate", "eating", "eaten"],
    fall: ["falls", "fell", "falling", "fallen"],
    feel: ["feels", "felt", "feeling"],
    find: ["finds", "found", "finding"],
    fly: ["flies", "flew", "flying", "flown"],
    forget: ["forgets", "forgot", "forgetting", "forgotten"],
    get: ["gets", "got", "getting", "gotten"],
    give: ["gives", "gave", "giving", "given"],
    go: ["goes", "going", "went", "gone"],
    have: ["has", "had", "having"],
    hear: ["hears", "heard", "hearing"],
    hold: ["holds", "held", "holding"],
    keep: ["keeps", "kept", "keeping"],
    know: ["knows", "knew", "knowing", "known"],
    leave: ["leaves", "left", "leaving"],
    lose: ["loses", "lost", "losing"],
    make: ["makes", "made", "making"],
    meet: ["meets", "met", "meeting"],
    pay: ["pays", "paid", "paying"],
    read: ["reads", "reading"],
    ride: ["rides", "rode", "riding", "ridden"],
    ring: ["rings", "rang", "ringing", "rung"],
    rise: ["rises", "rose", "rising", "risen"],
    run: ["runs", "running", "ran"],
    say: ["says", "said", "saying"],
    see: ["sees", "saw", "seeing", "seen"],
    sell: ["sells", "sold", "selling"],
    send: ["sends", "sent", "sending"],
    sing: ["sings", "sang", "singing", "sung"],
    sit: ["sits", "sat", "sitting"],
    sleep: ["sleeps", "slept", "sleeping"],
    speak: ["speaks", "spoke", "speaking", "spoken"],
    spend: ["spends", "spent", "spending"],
    stand: ["stands", "stood", "standing"],
    swim: ["swims", "swam", "swimming", "swum"],
    take: ["takes", "taking", "took", "taken"],
    teach: ["teaches", "taught", "teaching"],
    tell: ["tells", "told", "telling"],
    think: ["thinks", "thinking", "thought"],
    throw: ["throws", "threw", "throwing", "thrown"],
    understand: ["understands", "understood", "understanding"],
    wear: ["wears", "wore", "wearing", "worn"],
    win: ["wins", "won", "winning"],
    write: ["writes", "writing", "wrote", "written"],
  },
  noun: {
    child: ["children"],
    foot: ["feet"],
    goose: ["geese"],
    half: ["halves"],
    knife: ["knives"],
    leaf: ["leaves"],
    life: ["lives"],
    loaf: ["loaves"],
    man: ["men"],
    mouse: ["mice"],
    person: ["people"],
    shelf: ["shelves"],
    thief: ["thieves"],
    tooth: ["teeth"],
    wolf: ["wolves"],
    woman: ["women"],
    wife: ["wives"],
  },
  adjective: {
    bad: ["worse", "worst"],
    far: ["farther", "farthest", "further", "furthest"],
    good: ["better", "best"],
    little: ["less", "least"],
    many: ["more", "most"],
  },
  phrase: {},
};

const phraseFunctionWords = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "by",
  "for",
  "from",
  "in",
  "inside",
  "of",
  "on",
  "or",
  "outside",
  "the",
  "to",
  "with",
]);
const cvcExceptions = new Set(["prefer", "refer", "occur", "begin", "admit", "regret"]);

function tokens(text: string): IndexedToken[] {
  const result: IndexedToken[] = [];
  const pattern = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;
  for (const match of text.matchAll(pattern)) {
    const value = match[0];
    const start = match.index;
    result.push({
      value,
      normalized: value.toLowerCase(),
      start,
      end: start + value.length,
    });
  }
  return result;
}

function endsWithConsonantY(word: string): boolean {
  return /[^aeiou]y$/i.test(word);
}

function isShortCvc(word: string): boolean {
  return /^[^aeiou]*[aeiou][^aeiouwxy]$/i.test(word);
}

function regularVerbForms(lemma: string): string[] {
  const thirdPerson = /(?:s|x|z|ch|sh|o)$/i.test(lemma)
    ? `${lemma}es`
    : endsWithConsonantY(lemma)
      ? `${lemma.slice(0, -1)}ies`
      : `${lemma}s`;

  let ing: string;
  if (/ie$/i.test(lemma)) ing = `${lemma.slice(0, -2)}ying`;
  else if (/e$/i.test(lemma) && !/(?:ee|ye|oe)$/i.test(lemma)) ing = `${lemma.slice(0, -1)}ing`;
  else if (/c$/i.test(lemma)) ing = `${lemma}king`;
  else if (isShortCvc(lemma) || cvcExceptions.has(lemma)) ing = `${lemma}${lemma.at(-1)}ing`;
  else ing = `${lemma}ing`;

  let past: string;
  if (/e$/i.test(lemma)) past = `${lemma}d`;
  else if (endsWithConsonantY(lemma)) past = `${lemma.slice(0, -1)}ied`;
  else if (/c$/i.test(lemma)) past = `${lemma}ked`;
  else if (isShortCvc(lemma) || cvcExceptions.has(lemma)) past = `${lemma}${lemma.at(-1)}ed`;
  else past = `${lemma}ed`;

  return [thirdPerson, ing, past];
}

function regularNounForms(lemma: string): string[] {
  if (/(?:s|x|z|ch|sh)$/i.test(lemma)) return [`${lemma}es`];
  if (endsWithConsonantY(lemma)) return [`${lemma.slice(0, -1)}ies`];
  return [`${lemma}s`];
}

function regularAdjectiveForms(lemma: string): string[] {
  if (endsWithConsonantY(lemma)) return [`${lemma.slice(0, -1)}ier`, `${lemma.slice(0, -1)}iest`];
  if (!isShortCvc(lemma) && (lemma.match(/[aeiouy]+/gi)?.length ?? 0) > 1) return [];
  if (/e$/i.test(lemma)) return [`${lemma}r`, `${lemma}st`];
  if (isShortCvc(lemma)) return [`${lemma}${lemma.at(-1)}er`, `${lemma}${lemma.at(-1)}est`];
  return [`${lemma}er`, `${lemma}est`];
}

function formsForWord(word: string, partOfSpeech: PartOfSpeech): string[] {
  const lemma = word.toLowerCase();
  const forms = new Set([lemma]);
  const irregularEntry = Object.entries(irregularForms[partOfSpeech]).find(
    ([base, formsForBase]) => base === lemma || formsForBase.includes(lemma),
  );
  if (irregularEntry) {
    const [base, formsForBase] = irregularEntry;
    forms.add(base);
    formsForBase.forEach((form) => forms.add(form));
  } else {
    if (partOfSpeech === "verb") regularVerbForms(lemma).forEach((form) => forms.add(form));
    if (partOfSpeech === "noun") regularNounForms(lemma).forEach((form) => forms.add(form));
    if (partOfSpeech === "adjective")
      regularAdjectiveForms(lemma).forEach((form) => forms.add(form));
  }

  if (partOfSpeech === "phrase" && !phraseFunctionWords.has(lemma)) {
    for (const kind of ["verb", "noun"] as const) {
      formsForWord(lemma, kind).forEach((form) => forms.add(form));
    }
    const irregularAdjective = Object.entries(irregularForms.adjective).find(
      ([base, formsForBase]) => base === lemma || formsForBase.includes(lemma),
    );
    if (irregularAdjective) {
      forms.add(irregularAdjective[0]);
      irregularAdjective[1].forEach((form) => forms.add(form));
    }
  }
  return [...forms];
}

function wordForms(content: Pick<LearningContent, "content" | "partOfSpeech">): string[] {
  const target = tokens(content.content)[0]?.normalized ?? "";
  const partOfSpeech = content.partOfSpeech.toLowerCase();
  if (partOfSpeech.includes("verb")) return formsForWord(target, "verb");
  if (partOfSpeech.includes("noun")) return formsForWord(target, "noun");
  if (partOfSpeech.includes("adjective")) return formsForWord(target, "adjective");
  return target ? [target] : [];
}

function phraseMessage(target: string): string {
  return `Your sentence doesn't include today's phrase yet. Include a recognizable version of: “${target}”.`;
}

function formatAcceptedForms(forms: string[]): string {
  const quoted = forms.map((form) => `“${form}”`);
  if (quoted.length < 2) return quoted[0] ?? "the target word";
  if (quoted.length === 2) return `${quoted[0]} or ${quoted[1]}`;
  return `${quoted.slice(0, -1).join(", ")}, or ${quoted.at(-1)}`;
}

export function findCommentMatches(
  sentence: string,
  content: Pick<LearningContent, "content" | "category" | "partOfSpeech">,
): CommentMatch[] {
  const targetTokens = tokens(content.content);
  const sentenceTokens = tokens(sentence);
  if (!targetTokens.length) return [];

  if (content.category === "POD") {
    const acceptedTokens = targetTokens.map(
      (token) => new Set(formsForWord(token.value, "phrase")),
    );
    const matches: CommentMatch[] = [];
    for (let start = 0; start <= sentenceTokens.length - acceptedTokens.length; start += 1) {
      if (
        !acceptedTokens.every((forms, offset) =>
          forms.has(sentenceTokens[start + offset]!.normalized),
        )
      ) {
        continue;
      }
      const first = sentenceTokens[start]!;
      const last = sentenceTokens[start + acceptedTokens.length - 1]!;
      matches.push({
        matchedText: sentence.slice(first.start, last.end),
        start: first.start,
        end: last.end,
        matchedTarget: content.content,
      });
    }
    return matches;
  }

  const acceptedForms = new Set(wordForms(content));
  return sentenceTokens
    .filter((token) => acceptedForms.has(token.normalized))
    .map((token) => ({
      matchedText: sentence.slice(token.start, token.end),
      start: token.start,
      end: token.end,
      matchedTarget: content.content,
    }));
}

export function validateCommentSentence(
  sentence: string,
  content: Pick<LearningContent, "content" | "category" | "partOfSpeech">,
): CommentValidationResult {
  const matches = findCommentMatches(sentence, content);
  const acceptedForms = content.category === "POD" ? [content.content] : wordForms(content);
  if (matches.length) return { valid: true, message: null, acceptedForms, matches };

  return {
    valid: false,
    message:
      content.category === "POD"
        ? phraseMessage(content.content)
        : `Your sentence doesn't include today's word yet. Try using ${formatAcceptedForms(acceptedForms)}.`,
    acceptedForms,
    matches,
  };
}
