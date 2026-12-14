import { guarded, json, bad, body } from "@/lib/api";
import { QUESTIONS, adviceFromAnswers, completeness, nextQuestions, riskScore, validateAnswer } from "@/lib/interview";
import { getFactFind, saveFactFind } from "@/lib/digest";

const summarize = (a: Record<string, any>, profile: any) => {
  const { _prefs, ...answers } = a;
  return { answers, prefs: { emailReminders: _prefs?.emailReminders !== false }, completeness: completeness(answers), next: nextQuestions(answers, 3), risk: riskScore(answers), advice: adviceFromAnswers(profile, answers), questions: QUESTIONS };
};

export const GET = guarded(async (_req, { uid, profile }) => json(summarize(await getFactFind(uid), profile)));

/** PUT { id, value } answers one question. PUT { prefs: { emailReminders } } saves a preference. */
export const PUT = guarded(async (req, { uid, profile }) => {
  const b = await body(req);
  const data = await getFactFind(uid);
  if (b.prefs && typeof b.prefs === "object") {
    data._prefs = { ...(data._prefs ?? {}), emailReminders: b.prefs.emailReminders !== false };
  } else {
    const qn = QUESTIONS.find((x) => x.id === b.id);
    if (!qn) return bad("Unknown question");
    const v = validateAnswer(qn, b.value);
    if (v === null) return bad("That answer isn't valid for this question");
    data[qn.id] = v;
  }
  await saveFactFind(uid, data);
  return json({ ok: true, ...summarize(data, profile) });
});
