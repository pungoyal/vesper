import type { QuestionTier } from "./types";

export const QUESTION_DECK: Record<QuestionTier, readonly string[]> = {
  spark: [
    "What is the smallest thing that quietly made your week better?",
    "If you could teleport to any street corner right now for one hour, where would you stand?",
    "What sound immediately makes you feel at home?",
    "What is a harmless habit you have that nobody else knows about?",
    "What song feels like 2:00 AM to you?",
    "If your mood today were weather, what would the forecast say?",
  ],
  deeper: [
    "What is a truth you only feel comfortable telling a stranger?",
    "What part of your life right now would your younger self be most surprised by?",
    "When was the last time you genuinely changed your mind about something important?",
    "What is something you have been putting off because you are slightly afraid of what happens if it works?",
    "What kind of kindness from a stranger has stayed with you the longest?",
    "What are you currently outgrowing?",
  ],
  midnight: [
    "If you could relive one ordinary evening from your past, which one would it be?",
    "What question do you wish someone would ask you tonight?",
    "What version of yourself do you miss the most?",
    "If you could leave a single sentence on a billboard in your city tomorrow, what would it say?",
    "What keeps you awake when everything else is finally quiet?",
    "What feels unfinished in your story right now?",
  ],
};

export interface DilemmaPrompt {
  optionA: string;
  optionB: string;
}

export const DILEMMA_DECK: readonly DilemmaPrompt[] = [
  { optionA: "Know the exact date you will die", optionB: "Know how you will die" },
  { optionA: "Live 100 years in the past", optionB: "Live 100 years in the future" },
  { optionA: "Never need sleep again", optionB: "Design and remember every dream" },
  { optionA: "Speak every language fluently", optionB: "Play every instrument effortlessly" },
  { optionA: "Read minds within 10 meters", optionB: "Become invisible for 1 hour a day" },
  { optionA: "Always know when someone is lying", optionB: "Always know when someone needs help" },
  { optionA: "Delete one painful memory forever", optionB: "Replay one joyful day on demand" },
  { optionA: "Live by the ocean forever", optionB: "Live in the mountains forever" },
  { optionA: "Pause time for everyone else", optionB: "Rewind your own life by 5 minutes" },
  {
    optionA: "Have a quiet life nobody knows",
    optionB: "Leave a masterpiece remembered for centuries",
  },
  { optionA: "Always arrive 10 minutes early", optionB: "Never hit a single red light again" },
  { optionA: "Explore the deepest ocean floor", optionB: "Orbit Earth for a quiet week" },
];

export const STORY_SEEDS: readonly string[] = [
  "At 2:14 AM,",
  "The last train",
  "Outside the window,",
  "A forgotten key",
  "Two strangers met",
  "The city lights",
  "Behind the door,",
  "Before sunrise came,",
];

export const CANVAS_PROMPTS: readonly string[] = [
  "Draw the view outside your window",
  "Sketch your mood as weather",
  "Connect a constellation together",
  "Draw a cozy room in the dark",
  "Finish each other's creature",
  "Map an imaginary island",
  "Draw the last thing that made you smile",
  "Free nocturnal sketch",
];

export function pickNextItem<T>(list: readonly T[], exclude?: T): T {
  if (list.length <= 1) return list[0]!;
  const pool = exclude !== undefined ? list.filter((item) => item !== exclude) : list;
  const source = pool.length > 0 ? pool : list;
  const idx = Math.floor(Math.random() * source.length);
  return source[idx]!;
}
