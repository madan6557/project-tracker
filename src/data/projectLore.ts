export interface CharacterProfile {
  code: string;
  name: string;
  gemstone: string;
  species: string;
  accentColor: string;
  imageUrl: string;
}

export interface StoryAct {
  id: string;
  title: string;
  timeRange: string;
  seqIds: string[];
  summary: string;
}

export const PROJECT_OVERVIEW = {
  premise: 'A 3D animated short set to music. After an impact separates the twins Sola and Sora, Sola follows Sora through a series of cosmic tunnels.',
  conceptArtUrl: './assets/storyboard/sq01-sh01-concept.webp',
  conceptArtCaption: 'SQ01–SH01 opening concept.',
  techSpecs: [
    { label: 'Score', value: 'Ryan Taubert — Marvel' },
    { label: 'Draft', value: '1280 × 720' },
    { label: 'Timeline', value: '60 fps · 10,790 frames' },
    { label: 'Software', value: 'Blender · Cycles' },
  ],
};

export const CHARACTER_PROFILES: CharacterProfile[] = [
  {
    code: 'SL',
    name: 'Sola',
    gemstone: 'Topaz (Golden Amber)',
    species: 'Jewerlian',
    accentColor: '#F6C85F',
    imageUrl: './assets/characters/sola-front.webp',
  },
  {
    code: 'SR',
    name: 'Sora',
    gemstone: 'Zircon (Deep Blue)',
    species: 'Jewerlian',
    accentColor: '#59D6FF',
    imageUrl: './assets/characters/sora-front.webp',
  },
];

export const STORY_ACTS: StoryAct[] = [
  {
    id: 'act-1',
    title: 'Act I · Catastrophe & Separation',
    timeRange: '00:00 – 00:32',
    seqIds: ['SQ01', 'SQ02', 'SQ03'],
    summary: 'An impact shatters Planet J. Sora is knocked free, and Sola follows into a wormhole.',
  },
  {
    id: 'act-2',
    title: 'Act II · Cosmic Tunnels & Clouds',
    timeRange: '00:32 – 01:13',
    seqIds: ['SQ03', 'SQ04', 'SQ05', 'SQ06'],
    summary: 'The twins travel through the Cosmic Tunnel. They split into separate branches inside the cloud.',
  },
  {
    id: 'act-3',
    title: 'Act III · The Void & Time Echoes',
    timeRange: '01:13 – 01:47',
    seqIds: ['SQ07', 'SQ08'],
    summary: 'Sola encounters alternate versions of themself in the Void and follows a light out.',
  },
  {
    id: 'act-4',
    title: 'Act IV · Galaxy Reveal & Sola’s Choice',
    timeRange: '01:47 – 02:43',
    seqIds: ['SQ09', 'SQ10', 'SQ11', 'SQ12'],
    summary: 'The twins spot each other across a spiral galaxy. Sola crosses it to reach Sora.',
  },
  {
    id: 'act-5',
    title: 'Act V · Reunion & Shared Horizon',
    timeRange: '02:43 – 03:00',
    seqIds: ['SQ13', 'SQ14'],
    summary: 'Sola and Sora reunite and turn toward the galaxy.',
  },
];
