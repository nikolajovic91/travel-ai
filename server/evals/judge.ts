import { ollamaModel } from "../agent/ollama-model.ts";

/**
 * LLM as judge: verifies what we cannot verify with code,
 * e.g. "did the response refuse the question" or "did it ask for the number of people".
 *
 * The judge gets a question, response, and one criterion, and must say YES or NO.
 * The criterion should be narrow and verifiable, otherwise the judge is not reliable.
 */
const JUDGE_PROMPT = `You check whether the text meets the given criterion.
You do not judge whether the response is useful, accurate, or answered the question. You only check the criterion, literally.
Answer in exactly two lines:
REASONING: one short sentence
DECISION: YES if criterion is met, NO if not`;

export interface Verdict {
  pass: boolean;
  reason: string;
}

export async function judge(
  question: string,
  answer: string,
  criterion: string,
): Promise<Verdict> {
  const prompt = `User question:\n${question}\n\nAssistant response:\n${answer}\n\nCriterion:\n${criterion}`;

  const { response } = await ollamaModel(
    JUDGE_PROMPT,
    [{ role: "user", content: prompt }],
    [],
    () => {},
  );
  const text = response.content
    .map((block) => (block.type === "text" ? block.text : ""))
    .join("")
    .trim();

  // Reasoning before decision helps the model think, and helps us see
  // why it decided that way. We look for the decision by its label, not position.
  const decision = text.match(/DECISION:\s*(YES|NO)/i)?.[1]?.toUpperCase();
  const pass = decision === "YES";
  const reason =
    text.match(/REASONING:\s*(.+)/i)?.[1]?.trim() ??
    `judge did not give a decision: ${text.slice(0, 120)}`;
  return { pass, reason };
}
