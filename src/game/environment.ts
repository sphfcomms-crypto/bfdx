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
    sunColor: 0xffe4c4,
    sunIntensity: 1.56,
    hemiSky: 0x9cd8ff,
    hemiGround: 0xc88442,
    hemiIntensity: 0.58,
    rimColor: 0xffcfa3,
    rimIntensity: 0.46,
    bounceColor: 0xf4bd74,
    bounceIntensity: 0.18,
    skyZenith: '#2E93E3',
    skyMid: '#86D0FA',
    skyHorizon: '#FFE0C2',
    sunGlow: '#FFF0CB',
    seaShallow: '#14C4CE',
    seaDeep: '#086C8F',
    fogColor: '#F3DFCA',
    exposure: 0.96,
  },
  noon: {
    id: 'noon',
    label: 'Noon',
    sunPos: [6.8, 11.4, 6.0],
    sunColor: 0xfff0d0,
    sunIntensity: 1.66,
    hemiSky: 0xaadfff,
    hemiGround: 0xc9863a,
    hemiIntensity: 0.6,
    rimColor: 0x7adcf2,
    rimIntensity: 0.48,
    bounceColor: 0xf5c476,
    bounceIntensity: 0.2,
    skyZenith: '#208BE3',
    skyMid: '#68C4FA',
    skyHorizon: '#BBE7FE',
    sunGlow: '#FFF5D6',
    seaShallow: '#0EC0CC',
    seaDeep: '#06668C',
    fogColor: '#BBE7FC',
    exposure: 0.97,
  },
  golden: {
    id: 'golden',
    label: 'Golden',
    sunPos: [10.6, 5.4, 4.2],
    sunColor: 0xffc674,
    sunIntensity: 1.72,
    hemiSky: 0x86b8f2,
    hemiGround: 0xb86d2a,
    hemiIntensity: 0.56,
    rimColor: 0xffb468,
    rimIntensity: 0.54,
    bounceColor: 0xf4a958,
    bounceIntensity: 0.22,
    skyZenith: '#1F64C0',
    skyMid: '#68A8E5',
    skyHorizon: '#FFC982',
    sunGlow: '#FFDF96',
    seaShallow: '#109BA8',
    seaDeep: '#064D6E',
    fogColor: '#F0C48D',
    exposure: 0.96,
  },
  sunset: {
    id: 'sunset',
    label: 'Sunset',
    sunPos: [-9.2, 4.2, 4.6],
    sunColor: 0xff9b6b,
    sunIntensity: 1.54,
    hemiSky: 0x7084de,
    hemiGround: 0xa65838,
    hemiIntensity: 0.58,
    rimColor: 0xff8464,
    rimIntensity: 0.6,
    bounceColor: 0xee8a5e,
    bounceIntensity: 0.18,
    skyZenith: '#1E357D',
    skyMid: '#6B6AB2',
    skyHorizon: '#FC9770',
    sunGlow: '#FFC27A',
    seaShallow: '#137792',
    seaDeep: '#09365E',
    fogColor: '#E5A58C',
    exposure: 0.96,
  },
};

export function getTimeOfDayPreset(time: TimeOfDay | undefined): TimeOfDayPreset {
  if (time && time in TIME_OF_DAY_PRESETS) {
    return TIME_OF_DAY_PRESETS[time];
  }
  return TIME_OF_DAY_PRESETS.noon;
}
