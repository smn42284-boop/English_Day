import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findCommentMatches, validateCommentSentence } from "./comment-validation.js";

const wod = (content: string, partOfSpeech = "Verb") => ({
  content,
  category: "WOD" as const,
  partOfSpeech,
});

describe("comment sentence validation", () => {
  it("accepts regular verb forms", () => {
    assert.equal(validateCommentSentence("She plays after work.", wod("play")).valid, true);
    assert.equal(validateCommentSentence("They are carrying the boxes.", wod("carry")).valid, true);
    assert.equal(validateCommentSentence("He visited the office.", wod("visit")).valid, true);
  });

  it("accepts the common irregular forms of think, go, write, run, and take", () => {
    const examples = [
      ["think", "I thought about something."],
      ["go", "She went home."],
      ["write", "He has written a note."],
      ["run", "They ran together."],
      ["take", "We took the train."],
    ];
    for (const [target, sentence] of examples) {
      assert.equal(
        validateCommentSentence(sentence!, wod(target!)).valid,
        true,
        `${target}: ${sentence}`,
      );
    }
  });

  it("accepts regular and irregular noun plurals", () => {
    assert.equal(
      validateCommentSentence("The cities were quiet.", wod("city", "Noun")).valid,
      true,
    );
    assert.equal(
      validateCommentSentence("The children arrived early.", wod("child", "Noun")).valid,
      true,
    );
    assert.equal(
      validateCommentSentence("The knives are sharp.", wod("knife", "Noun")).valid,
      true,
    );
  });

  it("ignores capitalization and punctuation but matches complete words only", () => {
    const content = wod("think");
    assert.equal(validateCommentSentence("THOUGHT!", content).valid, true);
    assert.equal(validateCommentSentence("I am a thinker.", content).valid, false);
    assert.equal(validateCommentSentence("I am rethinking this.", content).valid, false);
  });

  it("recognizes phrase word forms, punctuation, and extra spacing without loosening phrase order", () => {
    const phrase = { content: "Think outside the box", category: "POD" as const, partOfSpeech: "" };
    assert.equal(validateCommentSentence("We THOUGHT, outside   the box!", phrase).valid, true);
    assert.equal(validateCommentSentence("We think beyond the box.", phrase).valid, false);
    assert.equal(validateCommentSentence("We think very outside the box.", phrase).valid, false);
    assert.equal(validateCommentSentence("We thought outside the boxest.", phrase).valid, false);
  });

  it("returns helpful word feedback and does not alter the employee sentence", () => {
    const sentence = "I enjoyed the meeting.";
    const result = validateCommentSentence(sentence, wod("think"));
    assert.equal(result.valid, false);
    if (!result.valid) {
      assert.ok(result.message.includes("“think”, “thinks”, “thinking”, or “thought”"));
    }
    assert.equal(sentence, "I enjoyed the meeting.");
  });

  it("returns safe original-string offsets for every accepted WOD occurrence", () => {
    const sentence = "😀 I thought about it; then she thinks about it.";
    const content = wod("think");
    const matches = findCommentMatches(sentence, content);

    assert.deepEqual(
      matches.map(({ matchedText, start, end, matchedTarget }) => ({
        matchedText,
        start,
        end,
        matchedTarget,
      })),
      ["thought", "thinks"].map((form) => ({
        matchedText: form,
        start: sentence.indexOf(form),
        end: sentence.indexOf(form) + form.length,
        matchedTarget: "think",
      })),
    );
    assert.deepEqual(validateCommentSentence(sentence, content).matches, matches);
    for (const match of matches) {
      assert.equal(sentence.slice(match.start, match.end), match.matchedText);
    }
  });

  it("returns the complete original phrase span, including its internal punctuation", () => {
    const sentence = "Before we THOUGHT, outside   the box!";
    const content = {
      content: "Think outside the box",
      category: "POD" as const,
      partOfSpeech: "",
    };
    const [match] = findCommentMatches(sentence, content);

    assert.equal(match?.matchedText, "THOUGHT, outside   the box");
    assert.equal(match?.start, sentence.indexOf("THOUGHT"));
    assert.equal(match?.end, sentence.indexOf("box") + "box".length);
    assert.equal(validateCommentSentence(sentence, content).valid, true);
  });
});
