import { ENGINE_VERSION } from '@crypt-brawl/engine';

/** Bump whenever a card changes (see the balance log in docs/CARD_CATALOG.md). */
export const CARD_SET_VERSION = 'v3';

/**
 * The rules a match was played under. Stored with every match: a match only replays
 * exactly under the same rules version.
 */
export const RULES_VERSION = `engine-${ENGINE_VERSION}+cards-${CARD_SET_VERSION}`;
