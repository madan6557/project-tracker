export interface CharacterProfile {
  code: string;
  name: string;
  gemstone: string;
  species: string;
  accentColor: string;
  imageUrl: string;
  roleSummary: string;
  visualNotes: string;
}

export interface StoryAct {
  id: string;
  title: string;
  timeRange: string;
  seqIds: string[];
  summary: string;
}

export interface FeedbackTopic {
  area: string;
  context: string;
  questions: string;
}

export const PROJECT_OVERVIEW = {
  titleMeaning:
    'TWINkle combines TWIN + kle so it still reads as "twinkle" — literally "Twin Sparkle," reflecting twin protagonists Sola and Sora.',
  premise:
    'A silent, dialogue-free 3D animated short driven by a single piece of music. After a cosmic impact tears their crystalline planet apart, Sola chases twin sibling Sora through wormholes, storming nebulae, a fracturing time void, and open galactic space to find each other again.',
  visualTone:
    'Stylized 3D with grounded physical lighting and scale — vibrant cosmic color contrasted with quiet, unsettling stretches of deep-space dread.',
  conceptArtUrl: './assets/storyboard/sq01-sh01-concept.webp',
  conceptArtCaption: 'Opening look-and-feel exploration for SQ01-SH01 (Planet J orbiting Nstar inside the dust ring).',
  techSpecs: [
    { label: 'Format', value: 'Silent 3D Short · Music-Driven' },
    { label: 'Score', value: 'Ryan Taubert — Marvel (cut)' },
    { label: 'Resolution & Rate', value: '1920 × 1080 @ 60 fps' },
    { label: 'Runtime', value: '~03:00 story + ~15s credits (10,790f)' },
    { label: 'Render Engine', value: 'Blender 5.x · Cycles (OptiX GPU)' },
    { label: 'Solo Workstation', value: 'MSI Katana 15 · i7-13620H · 16 GB RAM' },
    { label: 'GPU & VRAM', value: 'NVIDIA RTX 4060 Laptop · 8 GB VRAM' },
    { label: 'Render Budget', value: '~2 hrs/day window · 60–120s/frame target' },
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
    roleSummary:
      'The primary POV twin. Determined and reactive, Sola leaves their shattered homeworld behind without hesitation to pursue Sora across deep space.',
    visualNotes:
      'Blonde layered hair, warm amber eyes, diamond-cut Topaz chest emblem, and golden accent trim. Appears natively as a Topaz crystal or yellow travel light, shifting to a humanoid body after the first wormhole for mobility.',
  },
  {
    code: 'SR',
    name: 'Sora',
    gemstone: 'Zircon (Deep Blue)',
    species: 'Jewerlian',
    accentColor: '#59D6FF',
    imageUrl: './assets/characters/sora-front.webp',
    roleSummary:
      'Sola’s twin sibling. Knocked free when debris clips their planet shard, Sora drifts ahead through branching tunnels before waking on the far side of a spiral galaxy.',
    visualNotes:
      'Cool indigo-blue swept bangs with a light streak, cobalt Zircon chest gem, and sleeveless suit (#012 mark on the current V2 chest model). Appears natively as Zircon crystal / blue travel light and switches to humanoid form inside the tunnels.',
  },
];

export const STORY_ACTS: StoryAct[] = [
  {
    id: 'act-1',
    title: 'Act I · Catastrophe & Separation',
    timeRange: '00:00 – 00:32',
    seqIds: ['SQ01', 'SQ02', 'SQ03'],
    summary:
      'Crystalline Planet J orbits calmly inside a blue neutron star’s (Nstar) dust ring until rogue Planet E arrives and collides with J. E deflects into Nstar and triggers an ion blast that shatters J’s half-formed shield, breaking the world into crystal clusters. In the debris field, a stray body knocks Sora free; Sola’s energy web misses and Sola breaks away to chase Sora into a looming wormhole.',
  },
  {
    id: 'act-2',
    title: 'Act II · Cosmic Tunnels & Clouds',
    timeRange: '00:32 – 01:13',
    seqIds: ['SQ03', 'SQ04', 'SQ05', 'SQ06'],
    summary:
      'Emerging in humanoid form inside a bright Cosmic Tunnel, the twins brave a stretching cosmic wave and dive through a storming Cosmic Cloud where Sola shields Sora before storm mist separates them into different branches. Sola drifts past the upward meteor streams of Reverse Starfall and weaves through dense branching tunnels, spotting Sora briefly before diving into another portal.',
  },
  {
    id: 'act-3',
    title: 'Act III · The Void & Time Echoes',
    timeRange: '01:13 – 01:47',
    seqIds: ['SQ07', 'SQ08'],
    summary:
      'The portal drops Sola into a stark white Void — a Time Region populated by past, future, and alternate versions of Sola (one wearing Sora’s #12 suit, a native Topaz crystal, an upside-down future version). As the camera pulls back to reveal an endless lattice of timelines, a sharp beacon pierces the stillness, swelling through volumetric rays until a whiteout carries Sola clear.',
  },
  {
    id: 'act-4',
    title: 'Act IV · Galaxy Reveal & Sola’s Choice',
    timeRange: '01:47 – 02:43',
    seqIds: ['SQ09', 'SQ10', 'SQ11', 'SQ12'],
    summary:
      'Sola wakes in quiet vacuum facing the tilted plane of a giant spiral galaxy. Across space, Sora wakes too, and a beat-synced glint lets them spot each other as yellow and blue sparks on opposite sides of the galaxy. Choosing Sora over exploring the galaxy, Sola flashes into a golden streak — skimming past an orange-red black hole, correcting course in humanoid form, and boosting across the galactic core’s light aura.',
  },
  {
    id: 'act-5',
    title: 'Act V · Reunion & Shared Horizon',
    timeRange: '02:43 – 03:00',
    seqIds: ['SQ13', 'SQ14'],
    summary:
      'Sola resolves out of golden light directly in front of a startled, bewildered Sora. Floating side by side without grabbing hands, Sola turns toward the glowing spiral galaxy and blue nebula filaments — Sora following a beat later (oriented upside-down beside Sola). The camera pulls far back until they become two tiny twin sparks together, cutting sharply to black before credits.',
  },
];

export const FEEDBACK_TOPICS: FeedbackTopic[] = [
  {
    area: '60 fps Blocking, Scale & Camera Staging',
    context: 'Blocking uses 3D proxy meshes, NURBS camera/motion paths, and ball-joint mannequins (6 fps storyboard mapped cleanly to 60 fps).',
    questions:
      'Do the orbital paths in SQ01, the camera whips around Sola & Sora in SQ02–SQ03, and speed readability inside the Cosmic Tunnel (SQ03–SQ04) feel cohesive before locking final animation?',
  },
  {
    area: 'Cycles OptiX Performance on an 8 GB Laptop GPU',
    context: '10,790 story frames rendered on a single RTX 4060 Laptop GPU (8 GB VRAM, ~2 hours/day render window, targeting 60–120s per frame without thermal throttling).',
    questions:
      'What tricks work best in Blender 5.x for keeping nebula volumes, diffraction glints, and particle trails temporal-noise-free without pushing volume step counts too high?',
  },
  {
    area: 'Procedural Geometry Nodes & Stylization',
    context: 'We use Geometry Nodes for space effects (wormhole ribs, cosmic tunnels, debris trails, zero-G blocking physics) rather than heavy baked simulations wherever possible.',
    questions:
      'Any clean Geometry Nodes / shader patterns for stylized gemstone shields (fracturing like glass), black-hole accretion lensing, or crisp anime-inspired speed lines in 3D space?',
  },
  {
    area: 'Open R&D: Forms & Lookdev Integration',
    context: 'Exact mechanics for gemstone <-> travel-light <-> humanoid transitions and final Cycles per-shot settings are still under active testing.',
    questions:
      'Suggestions on shading Topaz vs. Zircon crystalline highlights cleanly against humanoid skin/suit materials under extreme high-contrast starlight are especially welcome.',
  },
];
