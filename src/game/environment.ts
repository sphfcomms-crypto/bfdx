import type { TimeOfDay } from '../data/types';

export interface TimeOfDayPreset {
  id: TimeOfDay;
  label: string;
  sunPos: [number, number, number];
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  bounceColor: number;
  bounceIntensity: number;
  skyZenith: string;
  skyMid: string;
  skyHorizon: string;
  sunGlow: string;
  seaShallow: string;
  seaDeep: string;
  fogColor: string;
  exposure: number;
}

export const TIME_OF_DAY_PRESETS: Record<TimeOfDay, TimeOfDayPreset> = {
  morning: {
    id: 'morning',
    label: 'Morning',
    sunPos: [9.4, 7.6, 5.2],
    sunColor: 0xffe2c2,
    sunIntensity: 1.46,
    hemiSky: 0x86cbff,
    hemiGround: 0xc27d38,
    hemiIntensity: 0.48,
    rimColor: 0xffca96,
    rimIntensity: 0.38,
    bounceColor: 0xf0b264,
    bounceIntensity: 0.16,
    skyZenith: '#1976D4',
    skyMid: '#52AEF2',
    skyHorizon: '#C0E2F6',
    sunGlow: '#FFE8BE',
    seaShallow: '#10B2C0',
    seaDeep: '#065E82',
    fogColor: '#C2E3F6',
    exposure: 0.94,
  },
  noon: {
    id: 'noon',
    label: 'Noon',
    sunPos: [6.8, 11.4, 6.0],
    sunColor: 0xfff1d6,
    sunIntensity: 1.52,
    hemiSky: 0x8bd0ff,
    hemiGround: 0xc47e32,
    hemiIntensity: 0.48,
    rimColor: 0x72d6f0,
    rimIntensity: 0.38,
    bounceColor: 0xf2b566,
    bounceIntensity: 0.16,
    skyZenith: '#1470D6',
    skyMid: '#3C9FEF',
    skyHorizon: '#98D5F8',
    sunGlow: '#FFEEC6',
    seaShallow: '#0BB0BE',
    seaDeep: '#055B82',
    fogColor: '#9ED8F8',
    exposure: 0.94,
  },
  golden: {
    id: 'golden',
    label: 'Golden',
    sunPos: [10.6, 5.4, 4.2],
    sunColor: 0xffc26e,
    sunIntensity: 1.54,
    hemiSky: 0x76aaea,
    hemiGround: 0xb26828,
    hemiIntensity: 0.45,
    rimColor: 0xffb064,
    rimIntensity: 0.44,
    bounceColor: 0xee9e4c,
    bounceIntensity: 0.18,
    skyZenith: '#1858B2',
    skyMid: '#5596DA',
    skyHorizon: '#F4BA74',
    sunGlow: '#FFD888',
    seaShallow: '#0E91A0',
    seaDeep: '#054969',
    fogColor: '#E6BD88',
    exposure: 0.94,
  },
  sunset: {
    id: 'sunset',
    label: 'Sunset',
    sunPos: [-9.2, 4.2, 4.6],
    sunColor: 0xff9666,
    sunIntensity: 1.4,
    hemiSky: 0x647ad4,
    hemiGround: 0x9e5232,
    hemiIntensity: 0.46,
    rimColor: 0xff8060,
    rimIntensity: 0.48,
    bounceColor: 0xe68458,
    bounceIntensity: 0.16,
    skyZenith: '#193074',
    skyMid: '#5E60AA',
    skyHorizon: '#EC8A66',
    sunGlow: '#FFB872',
    seaShallow: '#11708A',
    seaDeep: '#083258',
    fogColor: '#DA9B84',
    exposure: 0.94,
  },
};

export function getTimeOfDayPreset(time: TimeOfDay | undefined): TimeOfDayPreset {
  if (time && time in TIME_OF_DAY_PRESETS) {
    return TIME_OF_DAY_PRESETS[time];
  }
  return TIME_OF_DAY_PRESETS.noon;
}
