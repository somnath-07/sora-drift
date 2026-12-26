// What the sky map needs to know about the rest of the game. main.js puts the renderer, the camera and the riders in here;
// whatever changes during the game is asked for by calling it.
export const stage = { R: null, C: null, me: () => null, foe: () => null, pack: () => [], game: () => null, things: () => null, world: () => null, mode: () => 'load', paused: () => false, shop: () => null, pop() { }, lite: false, calm: false, coarse: false };
