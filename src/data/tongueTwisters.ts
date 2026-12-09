import type { Level } from '../types/readAloud';

export interface TongueTwister {
  id: string;
  level: Level;
  title: string;
  focusTag: string;
  text: string;
  tip: string;
}

export const TONGUE_TWISTERS: TongueTwister[] = [
  // Primary 1
  {
    id: 'tt-p1-1',
    level: 'P1',
    title: 'Three Thin Ducks',
    focusTag: 'Focus: th sound',
    text: 'Three thin ducks thank the three tall boys.',
    tip: 'Place your tongue tip gently between your teeth for "th" in three, thin, thank, and the.',
  },
  {
    id: 'tt-p1-2',
    level: 'P1',
    title: 'Little Red Rabbits',
    focusTag: 'Focus: r vs l',
    text: 'Little Leo likes red rabbits running left and right!',
    tip: 'Touch behind your top teeth for "l" in little and left, and curl your tongue back slightly for "r" in red and right.',
  },

  // Primary 2
  {
    id: 'tt-p2-1',
    level: 'P2',
    title: 'Sheep on the Ship',
    focusTag: 'Focus: short vs long vowels',
    text: 'Six silly sheep sit on a big green ship and eat sweet peas.',
    tip: 'Keep "six", "sit", and "ship" short and quick, and stretch out "sheep", "green", "eat", and "sweet".',
  },
  {
    id: 'tt-p2-2',
    level: 'P2',
    title: 'Warm Wind in Wan Chai',
    focusTag: 'Focus: v vs w',
    text: 'Vivian waves at five white vans on a very windy Wan Chai walk.',
    tip: 'Touch your top teeth lightly to your bottom lip for "v" in Vivian and five, and round your lips for "w" in waves and windy.',
  },

  // Primary 3
  {
    id: 'tt-p3-1',
    level: 'P3',
    title: 'Hot Dim Sum Baskets',
    focusTag: 'Focus: final -s & -t',
    text: "Sam's aunt bakes eight hot egg tarts, packs six cups, and serves seven sweet buns.",
    tip: 'Pronounce every final "-s" and "-t" clearly without dropping the end of words like tarts, packs, and cups.',
  },
  {
    id: 'tt-p3-2',
    level: 'P3',
    title: 'That Thursday Weather',
    focusTag: 'Focus: th vs d & s',
    text: 'This Thursday, my father and brother think the weather stays dry though thick clouds gather.',
    tip: 'Keep voiced "th" humming softly in father and weather, and voiceless "th" airy in Thursday, think, and thick.',
  },

  // Primary 4
  {
    id: 'tt-p4-1',
    level: 'P4',
    title: 'Visited and Walked in Tai O',
    focusTag: 'Focus: final -ed & -t/-d',
    text: 'Last Tuesday, Ted visited Tai O, walked past wooden boats, waited for fried squid, and smiled happily!',
    tip: 'Say the crisp "-t" sound in walked and the extra "-id" syllable in visited and waited.',
  },
  {
    id: 'tt-p4-2',
    level: 'P4',
    title: 'Ferry Lights and Rain',
    focusTag: 'Focus: r vs l',
    text: 'Bright blue Star Ferries glide reliably right past the tall glittering clock tower in lovely light rain.',
    tip: 'Separate "r" and "l" cleanly in blends like bright, blue, glide, and glittering.',
  },

  // Primary 5
  {
    id: 'tt-p5-1',
    level: 'P5',
    title: 'Victoria View Volunteers',
    focusTag: 'Focus: v vs w',
    text: "Seven brave volunteers watched wild waves wash over the wet pier while viewing Victoria Harbour's vast skyline.",
    tip: 'Press your top teeth gently on your lower lip for "v" in brave and viewing, and push rounded lips forward for "w" in wild and wet.',
  },
  {
    id: 'tt-p5-2',
    level: 'P5',
    title: 'Peak Tram Seats',
    focusTag: 'Focus: short vs long vowels',
    text: 'Beatrice picked a quick seat to eat cheap crisps, sip sweet iced tea, and peep at tiny green peaks.',
    tip: 'Make short "i" words like picked, quick, and sip crisp, while holding long "ee/ea" vowels in seat, eat, sweet, and peaks.',
  },

  // Primary 6
  {
    id: 'tt-p6-1',
    level: 'P6',
    title: 'Three Thousand Thrilled Tourists',
    focusTag: 'Focus: th vs s/f/d',
    text: 'Three thousand thrilled tourists thought the southern footpath through the lush thick forest felt smoother than those steep steps.',
    tip: 'Do not replace "th" with "f", "s", or "d"—keep your tongue tip touching your upper teeth on every "th" word.',
  },
  {
    id: 'tt-p6-2',
    level: 'P6',
    title: 'Packed Backpacks & S1 Chats',
    focusTag: 'Focus: final -s & -ed',
    text: 'Six nervous finalists checked polished speeches, gripped packed backpacks, thanked helpful teachers, and stepped bravely onto the stage.',
    tip: 'Articulate every final "-s", "-ed", and "-t" inside clusters like finalists, checked, backpacks, and stepped.',
  },
];

export function getTongueTwistersForLevel(level: Level): TongueTwister[] {
  return TONGUE_TWISTERS.filter((item) => item.level === level);
}
