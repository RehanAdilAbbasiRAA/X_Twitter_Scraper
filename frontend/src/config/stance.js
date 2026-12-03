/**
 * The three stance labels. The words you see on screen come from here (rename freely).
 * `Hostile / Friendly / Neutral` on the left are the values the server stores. Do not change those.
 * A stance is how the AUTHOR of a tweet speaks TO the account it is aimed at.
 */
export const STANCE = {
  Hostile: { label: 'Hostile', hint: 'Attacks, insults, mocks, threatens or aggressively disagrees.' },
  Friendly: { label: 'Friendly', hint: 'Agrees, supports, praises, thanks or defends.' },
  Neutral: { label: 'Neutral', hint: 'Facts, questions, unrelated or unclear. Reposts are always neutral.' },
}

export const stanceLabel = (value) => STANCE[value]?.label || value
