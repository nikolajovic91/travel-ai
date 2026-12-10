import { ollamaModel } from "../agent/ollama-model.ts";

/**
 * LLM kao sudija: proverava ono što ne možemo da proverimo kodom,
 * npr. "da li je odgovor odbio pitanje" ili "da li je pitao za broj osoba".
 *
 * Sudija dobija pitanje, odgovor i jedan kriterijum, i mora da kaže DA ili NE.
 * Kriterijum treba da bude uzak i proverljiv, inače ni sudija nije pouzdan.
 */
const JUDGE_PROMPT = `Ti proveravaš da li tekst ispunjava zadati kriterijum.
Ne ocenjuješ da li je odgovor koristan, tačan ili da li je odgovorio na pitanje. Proveravaš samo kriterijum, doslovno.
Odgovori u tačno dva reda:
OBRAZLOŽENJE: jedna kratka rečenica
ODLUKA: DA ako je kriterijum ispunjen, NE ako nije`;

export interface Verdict {
  pass: boolean;
  reason: string;
}

export async function judge(
  question: string,
  answer: string,
  criterion: string,
): Promise<Verdict> {
  const prompt = `Pitanje korisnika:\n${question}\n\nOdgovor asistenta:\n${answer}\n\nKriterijum:\n${criterion}`;

  const response = await ollamaModel(
    JUDGE_PROMPT,
    [{ role: "user", content: prompt }],
    [],
    () => {},
  );
  const text = response.content
    .map((block) => (block.type === "text" ? block.text : ""))
    .join("")
    .trim();

  // Obrazloženje pre odluke pomaže modelu da razmisli, a nama da vidimo
  // zašto je tako odlučio. Odluku tražimo po oznaci, ne po poziciji.
  const decision = text.match(/ODLUKA:\s*(DA|NE)/i)?.[1]?.toUpperCase();
  const pass = decision === "DA";
  const reason =
    text.match(/OBRAZLOŽENJE:\s*(.+)/i)?.[1]?.trim() ??
    `sudija nije dao odluku: ${text.slice(0, 120)}`;
  return { pass, reason };
}
