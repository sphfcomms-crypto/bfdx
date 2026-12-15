import type { ChapterDef } from './types';

export const DEFAULT_CHAPTERS: ChapterDef[] = [
  {
    id: 'opening-shores',
    name: 'Sunlit Pier',
    rangeLabel: 'Levels 1–6',
    order: 0,
    tagline: 'Orange Star Walls & Low Can Pyramids',
    puzzleIdea:
      'Hit a bottom corner to lean whole columns into the sand, or break through low red-and-silver can pyramids.',
    published: true,
    palette: {
      skyTop: '#3BA8E8',
      skyBottom: '#BCE8FA',
      sea: '#1AB8BD',
      sand: '#F2C97D',
      accent: '#F27E24',
    },
  },
  {
    id: 'wooden-stands',
    name: 'Boardwalk Stands',
    rangeLabel: 'Levels 7–12',
    order: 1,
    tagline: 'Wooden Feet, Stepped Pyramids & Cone Caps',
    puzzleIdea:
      'Knock out a single wooden foot beneath stacked cans to spill the entire upper pyramid over the striped edge.',
    published: true,
    palette: {
      skyTop: '#2E9CE0',
      skyBottom: '#B7E4F8',
      sea: '#15AEBB',
      sand: '#EFC374',
      accent: '#E03D31',
    },
  },
  {
    id: 'bunting-arches',
    name: 'Bunting Arches',
    rangeLabel: 'Levels 13–18',
    order: 2,
    tagline: 'Long Crossbeams & Sweeping Spans',
    puzzleIdea:
      'Strike the side of an arch crosspiece to rotate the beam and sweep neighboring stacks right off their platform.',
    published: true,
    palette: {
      skyTop: '#3395DB',
      skyBottom: '#C4E7F7',
      sea: '#16A8B8',
      sand: '#ECC071',
      accent: '#1854B8',
    },
  },
  {
    id: 'twin-pedestals',
    name: 'Twin Pedestals',
    rangeLabel: 'Levels 19–24',
    order: 3,
    tagline: 'Split Platforms, Bridges & Grand Pier Finale',
    puzzleIdea:
      'Bank shots across dual pedestals, shatter mixed bridges, and topple the central finale tower across the gap.',
    published: true,
    palette: {
      skyTop: '#2989D4',
      skyBottom: '#D1EBFA',
      sea: '#149FB2',
      sand: '#EAB96B',
      accent: '#F5BA3B',
    },
  },
];
