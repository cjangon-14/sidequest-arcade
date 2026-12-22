// Word Quest rules: find a five-letter word in six guesses.
export const LENGTH = 5;
export const TRIES = 6;

/**
 * Marks each letter of a guess: "correct", "present" or "absent".
 * A letter is only marked as often as it appears in the answer.
 */
export function scoreGuess(guess, answer) {
  const marks = Array(LENGTH).fill("absent");
  const unused = [];
  for (let i = 0; i < LENGTH; i++) {
    if (guess[i] === answer[i]) marks[i] = "correct";
    else unused.push(answer[i]);
  }
  for (let i = 0; i < LENGTH; i++) {
    const at = unused.indexOf(guess[i]);
    if (marks[i] === "correct" || at === -1) continue;
    marks[i] = "present";
    unused.splice(at, 1);
  }
  return marks;
}

/** The best mark each guessed letter has earned, for colouring the keyboard. */
export function keyMarks(guesses, answer) {
  const rank = { absent: 0, present: 1, correct: 2 };
  const keys = {};
  for (const guess of guesses) {
    scoreGuess(guess, answer).forEach((mark, i) => {
      const letter = guess[i];
      if (!(letter in keys) || rank[mark] > rank[keys[letter]]) keys[letter] = mark;
    });
  }
  return keys;
}

export const statusOf = (guesses, answer) =>
  (guesses.at(-1) === answer ? "won" : guesses.length >= TRIES ? "lost" : "playing");

/** Picks a word that hasn't come up recently. */
export function pickWord(words, recent = [], random = Math.random) {
  const fresh = words.filter((word) => !recent.includes(word));
  const pool = fresh.length ? fresh : words;
  return pool[Math.floor(random() * pool.length)];
}
