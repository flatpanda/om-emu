// The environment of a play server that a test starts. The caller's own variables name the user's cards: a file in
// either slot, which the server would open and save, and a new card's size, with which the session is another. None of
// them reaches the server: a variable of `env` with the value it has in this process's environment is the caller's (a
// copy of process.env), one with another value is the test's own and stays. Without a first card of the test's own the
// card is a blank one, OM_EMU_CARD=off (host/card.mjs).
export const CARD_VARIABLES = ['OM_EMU_CARD', 'OM_EMU_CARD_SIZE', 'OM_EMU_CARD2', 'OM_EMU_CARD2_SIZE'];
export function testCards(env = null, caller = process.env) {
  const own = { ...(env ?? caller) };
  for (const k of CARD_VARIABLES) if (own[k] === caller[k]) delete own[k];
  return { ...own, OM_EMU_CARD: own.OM_EMU_CARD || 'off' };
}
