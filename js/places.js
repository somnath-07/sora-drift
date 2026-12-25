// Which classes build a road: the three painted roads on the ground use the old ones, a course of kind 'sky' has its own.
// main.js asks for World, Path, Game and so on by their old names and gets whatever fits the course.
import * as path from './path.js';
import * as sky from './sky.js';
import * as trees from './trees.js';
import * as world from './world.js';
import * as game from './game.js';
import * as fx from './fx.js';
import { SkyPath, SkyEndless } from './skypath.js';
import { bakeAir, sheets } from './skycloud.js';
import { bakeNight } from './night.js';
import { SkyCity } from './skycity.js';
import { SkyThings } from './skything.js';
import { SkyGame } from './power.js';
export { WORDS } from './power.js';
export { stage } from './stage.js';

const up = c => c.kind === 'sky';
// each of these is called with `new`, and hands back an object of the right class
export function Path(c) { return new (up(c) ? SkyPath : path.Path)(c); }
export function Endless(c) { return new (up(c) ? SkyEndless : path.Endless)(c); }
export function World(R, p, c, ...a) { return new (up(c) ? SkyCity : world.World)(R, p, c, ...a); }
export function Game(p, c) { document.body.toggleAttribute('data-sky', up(c)); return new (up(c) ? SkyGame : game.Game)(p, c); }
export function Things(g, p) { return new (up(g.course) ? SkyThings : fx.Things)(g, p); }
export const bakeSky = (R, c, w) => (up(c) ? bakeAir : c.dark ? bakeNight : sky.bakeSky)(R, c, w);
// up there the leaves come from a picture of their own, so nothing is painted for them
export const bakePlants = (R, c) => up(c) ? { texture: null, dispose() { } } : trees.bakeLeaves(R, c);
// what has to be fetched before a course can be built
export async function prepare(c) { if (up(c)) try { await sheets(); } catch (e) { const t = document.getElementById('loadt'); if (t) t.textContent = 'A file could not be loaded. Check the connection and reload the page.'; throw e; } }
