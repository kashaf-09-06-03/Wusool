/** Standard instruments, worded as in their sources (SUS: Brooke 1996; NASA-TLX: Hart & Staveland 1988; UEQ-S: Schrepp et al. 2017; SEQ: Sauro & Dumas 2009). */

export const TLX = [
  { key: "mental", label: "Mental demand", hint: "How mentally demanding was the task?", left: "Very low", right: "Very high" },
  { key: "physical", label: "Physical demand", hint: "How physically demanding was the task?", left: "Very low", right: "Very high" },
  { key: "temporal", label: "Temporal demand", hint: "How hurried or rushed was the pace of the task?", left: "Very low", right: "Very high" },
  { key: "performance", label: "Performance", hint: "How successful were you in accomplishing what you were asked to do?", left: "Perfect", right: "Failure" },
  { key: "effort", label: "Effort", hint: "How hard did you have to work to accomplish your level of performance?", left: "Very low", right: "Very high" },
  { key: "frustration", label: "Frustration", hint: "How insecure, discouraged, irritated, stressed and annoyed were you?", left: "Very low", right: "Very high" },
] as const;

export const SUS = (x: string) => [
  `I think that I would like to use ${x} frequently.`,
  `I found ${x} unnecessarily complex.`,
  `I thought ${x} was easy to use.`,
  `I think that I would need the support of a technical person to be able to use ${x}.`,
  `I found the various functions in ${x} were well integrated.`,
  `I thought there was too much inconsistency in ${x}.`,
  `I would imagine that most people would learn to use ${x} very quickly.`,
  `I found ${x} very cumbersome to use.`,
  `I felt very confident using ${x}.`,
  `I needed to learn a lot of things before I could get going with ${x}.`,
];

/** UEQ-S: 4 pragmatic then 4 hedonic items, negative pole on the left, 7 points. */
export const UEQS = [
  ["obstructive", "supportive"],
  ["complicated", "easy"],
  ["inefficient", "efficient"],
  ["confusing", "clear"],
  ["boring", "exciting"],
  ["not interesting", "interesting"],
  ["conventional", "inventive"],
  ["usual", "leading edge"],
] as const;

export const RATINGS_BOTH = [
  { key: "q1", text: "I’m confident the amounts I ended up with are correct." },
  { key: "q2", text: "I understand how each person’s amount was worked out." },
  { key: "q3", text: "I felt in control of the result." },
  { key: "q4", text: "I’d be comfortable sending this result to the group." },
] as const;

export const RATINGS_WUSOOL = [
  { key: "q5", text: "I trusted what Wusool understood from the receipts and my story." },
  { key: "q6", text: "It was easy to spot and fix mistakes." },
  { key: "q7", text: "Wusool and Maaf would make asking friends for money less awkward." },
  { key: "q8", text: "I would use Wusool after a real outing." },
] as const;
