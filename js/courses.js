// The three roads. Each one takes its light from one of the reference pictures.
// turns: [length in metres, radius in metres (+ right, - left, 0 straight), slope]
// wild: the same road without an end. tight: its sharpest radius, once it has become hard; link: how many bends may follow each other without a straight
export const COURSES = [
  { id: 'ameagari', name: 'After the rain', jp: '雨上がり', say: 'Open bends on a road like a mirror', seed: 7, lay: 374, wet: .69, sunAz: 62, sunEl: 42, par: 82, wild: { tight: 58, link: 2.6 },
    turns: [[150, 0, .06], [90, -170, .06], [60, 150, .065], [80, 120, .065], [70, 0, .07], [100, -105, .07], [50, 0, .07], [90, 85, .065], [80, -90, .065], [120, 0, .075], [70, -75, .07], [60, 100, .07], [90, 160, .07], [80, 0, .075], [80, 66, .07], [40, 0, .07], [80, -62, .07], [90, 0, .075], [100, 95, .07], [70, -110, .07], [110, 0, .06]],
    props: { bush: 1, tree: .5, pine: .12, sakura: 0, city: 0, flowers: 1 },
    haze: '#86cfe6', hazeK: 1 / 520, shade: '#5268ae', light: '#fff4e2',
    grass: ['#24443f', '#3c6139', '#718f38', '#a6b44a'], asphalt: ['#666a7a', '#7d808c', '#94939a'], water: '#154a8e', line: '#ffa31f',
    sky: ['#06509e', '#0869b6', '#14a4de', '#5ad8f2'], cloud: ['#fcf3f0', '#ecd8de', '#bcc0e0', '#88a6da', '#5d8fd0'], fleck: '#eebfca', cirrus: '#4cc3f0',
    hills: ['#4ba3d8', '#2f80a8', '#2a7078', '#357256'], sea: ['#2f97d2', '#dff8fd'], turq: '#43c6cf', town: .85, woods: ['#1f5f78', '#2f8a5e', '#8cc45a'], mist: '#7cc6ea', high: .60, open: .8, flecks: .8, stars: 0, glow: ['#ffffff', 0], cloudBase: 1.6, hz: 7, land: [[-1.2, -2.9, -8.2, -12.4], [2.6, 2.4, 7.2, 8.4]] },
  { id: 'hanagumo', name: 'Petal dusk', jp: '花曇り', say: 'Linked bends into a lit-up city', seed: 21, lay: 6, wet: .47, sunAz: -6, sunEl: 11, par: 84, wild: { tight: 53, link: 3.6 },
    turns: [[130, 0, .06], [80, 120, .065], [80, -110, .065], [60, 90, .065], [70, -80, .07], [90, 0, .075], [80, 62, .07], [70, -66, .07], [60, 70, .065], [110, 0, .075], [90, -58, .07], [50, 0, .07], [90, 60, .07], [70, -90, .07], [100, 0, .075], [80, 54, .065], [70, -58, .065], [110, 130, .07], [80, -80, .07], [110, 0, .06]],
    props: { bush: .55, tree: .12, pine: .05, sakura: 1, city: 1, flowers: .3 },
    haze: '#b9a0cc', hazeK: 1 / 480, shade: '#4565ae', light: '#ffd6bc',
    grass: ['#20406f', '#386395', '#6b93b8', '#c4bfd2'], asphalt: ['#586b92', '#7284a4', '#a79bae'], water: '#2f519c', line: '#ffb45a',
    sky: ['#1b4b98', '#2f66b2', '#7f9bd8', '#ffc3a8'], cloud: ['#ffd0b2', '#f8b0a2', '#a896c8', '#6583c4', '#4170b4'], fleck: '#ffc3ae', cirrus: '#ffb59f',
    hills: ['#8f8fcf', '#6a78c2', '#4a62ae', '#3b5296'], sea: ['#6b82cc', '#ffd9c4'], turq: '#a9a4dc', town: .5, woods: ['#3a4c96', '#5a6cb4', '#a894cc'], mist: '#c0a4d6', high: .55, open: .8, flecks: .9, stars: .4, glow: ['#ffe2b0', 1], cloudBase: 3, cloudLight: .32, hz: 4, land: [[-.2, -1.2, -5, -7.4], [2.2, 2, 4, 4.2]] },
  { id: 'shiosai', name: 'Sea ridge', jp: '潮騒', say: 'Tight bends high above the bay', seed: 40, lay: 259, gap: 84, wet: .55, sunAz: 74, sunEl: 46, par: 94, wild: { tight: 48, link: 2.8 },
    turns: [[120, 0, .065], [80, -95, .07], [80, 80, .07], [70, 0, .075], [90, -52, .065], [40, 0, .065], [90, 50, .065], [80, 0, .08], [70, 70, .07], [70, -56, .07], [60, 64, .07], [100, 0, .08], [100, -47, .06], [50, 0, .065], [90, 48, .06], [80, -70, .07], [100, 0, .08], [80, 60, .07], [80, -50, .065], [60, 0, .07], [90, 90, .07], [110, 0, .06]],
    props: { bush: .6, tree: .1, pine: 1, sakura: 0, city: 0, flowers: .5 },
    haze: '#8fc0ea', hazeK: 1 / 600, shade: '#4660ac', light: '#fffaf0',
    grass: ['#1f4a4c', '#2f6e4c', '#5f9a4a', '#a9c46a'], asphalt: ['#5f6d88', '#7e8ba2', '#9ba7b6'], water: '#1d55a0', line: '#ffc23a',
    sky: ['#0d2f86', '#1c57bd', '#4f98e2', '#c8e8f8'], cloud: ['#ffffff', '#e9f1fb', '#b4cbea', '#7ea6da', '#5a88cb'], fleck: '#dfeefb', cirrus: '#a9d3f5',
    hills: ['#86aede', '#5583bd', '#35689a', '#2f6a5c'], sea: ['#2377c4', '#f2fdff'], turq: '#4fd0c8', town: 1, woods: ['#1d5a78', '#2f8060', '#7fbf62'], mist: '#86b8ea', high: .66, open: 1, flecks: .35, stars: .15, glow: ['#ffffff', 0], cloudBase: 2, cloudLight: .33, hz: 8.5, land: [[-1.1, -2.4, -13, -16], [3.2, 2.6, 9, 9.5]] },
  // the road in the sky, with powers: built by places.js out of other classes than the three above
  { id: 'kumo', kind: 'sky', name: 'Sky circuit', jp: '雲上回廊', say: 'Superpowers above the clouds', seed: 63, lay: 118, gap: 74, wet: 0, sunAz: 7, sunEl: 25, par: 96, wild: { tight: 66, link: 2.4 },
    turns: [[140, 0, .055], [110, -210, .10], [60, 0, .15], [90, 170, .015], [70, 0, -.02], [100, -120, .13], [50, 0, .15], [110, 130, .03], [90, 0, -.02], [90, -85, .11], [60, 0, .15], [90, 75, .05], [80, 0, -.01], [100, -150, .14], [110, 110, .09], [90, 0, .0], [80, -70, .11], [70, 0, .15], [90, 90, .03], [80, 0, -.02], [120, -180, .13], [60, 0, .14], [130, 0, .03]],
    props: { bush: 0, tree: 0, pine: 0, sakura: 0, city: 0, flowers: 0 },
    haze: '#78ab99', hazeK: 1 / 640, shade: '#1d463f', light: '#ffeebb', umbra: [.050, .105, .085], look: 'Neon bomber',
    grass: ['#1c3a26', '#3b5c2c', '#8aa648', '#ffe9a0'], asphalt: ['#4a4d2c', '#5c5c33', '#6f7340'], water: '#2b7f86', line: '#7dff5c',
    sky: ['#0f4a50', '#1f7a72', '#6fc6a4', '#f0e29a'], cloud: ['#fbf8d4', '#d7ebba', '#8bc4a8', '#549390', '#37626f'] },
];
