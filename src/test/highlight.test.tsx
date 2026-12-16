import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Highlight } from "@/components/thrive/shared";

describe("WOD/POD highlighting", () => {
  it("highlights complete accepted WOD forms and leaves unrelated text unchanged", () => {
    const text =
      "I think this is useful. I thought about it. She thinks differently. I am thinking about work. I enjoy programming.";
    const { container } = render(
      <Highlight text={text} target="think" category="WOD" partOfSpeech="Verb" />,
    );

    expect(
      [...container.querySelectorAll(".target-highlight")].map((element) => element.textContent),
    ).toEqual(["think", "thought", "thinks", "thinking"]);
    expect(container.textContent).toBe(text);
  });

  it("does not highlight partial matches inside unrelated words", () => {
    const text = "I am a thinker, rethinking the plan.";
    const { container } = render(
      <Highlight text={text} target="think" category="WOD" partOfSpeech="Verb" />,
    );

    expect(container.querySelector(".target-highlight")).toBeNull();
    expect(container.textContent).toBe(text);
  });

  it("highlights every listed irregular form for go and write", () => {
    const cases = [
      { target: "go", forms: ["go", "goes", "going", "went", "gone"] },
      { target: "write", forms: ["write", "writes", "writing", "wrote", "written"] },
    ];
    for (const { target, forms } of cases) {
      const text = forms.join(" ");
      const { container } = render(
        <Highlight text={text} target={target} category="WOD" partOfSpeech="Verb" />,
      );
      expect(
        [...container.querySelectorAll(".target-highlight")].map((element) => element.textContent),
      ).toEqual(forms);
      expect(container.textContent).toBe(text);
    }
  });

  it("preserves punctuation and highlights repeated whole-word matches", () => {
    const text = "THOUGHT, then thought!";
    const { container } = render(
      <Highlight text={text} target="think" category="WOD" partOfSpeech="Verb" />,
    );

    expect(
      [...container.querySelectorAll(".target-highlight")].map((element) => element.textContent),
    ).toEqual(["THOUGHT", "thought"]);
    expect(container.textContent).toBe(text);
  });

  it("highlights the full POD match with punctuation, spacing, and grammatical variation", () => {
    const text = "Before we THOUGHT, outside   the box! We did it again.";
    const { container } = render(
      <Highlight text={text} target="Think outside the box" category="POD" partOfSpeech="" />,
    );

    expect(container.querySelector(".target-highlight")?.textContent).toBe(
      "THOUGHT, outside   the box",
    );
    expect(container.textContent).toBe(text);
  });

  it("highlights phrase matches at the beginning, middle, and end, but not partial phrases", () => {
    const phrase = "think outside the box";
    const sentences = [
      "Think outside the box! We can do it.",
      "We can think outside the box, together.",
      "We need to think outside the box.",
    ];
    for (const text of sentences) {
      const { container } = render(
        <Highlight text={text} target={phrase} category="POD" partOfSpeech="" />,
      );
      expect(container.querySelector(".target-highlight")?.textContent?.toLowerCase()).toBe(phrase);
      expect(container.textContent).toBe(text);
    }

    const partial = render(
      <Highlight
        text="We thought beyond the box."
        target={phrase}
        category="POD"
        partOfSpeech=""
      />,
    );
    expect(partial.container.querySelector(".target-highlight")).toBeNull();
  });
});
