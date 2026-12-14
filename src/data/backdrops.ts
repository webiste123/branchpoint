import type { BackdropKey } from '../types/scenario';

export interface BackdropInfo {
  key: BackdropKey;
  label: string;
  imageUrl: string;
  fallbackGradient: string;
}

export const BACKDROPS: Record<BackdropKey, BackdropInfo> = {
  boardroom: {
    key: 'boardroom',
    label: 'Executive Conference Room',
    imageUrl: './src/assets/images/scene_boardroom_glass_1797231604176.jpg',
    fallbackGradient: 'from-slate-800 via-slate-700 to-amber-900/40',
  },
  open_office: {
    key: 'open_office',
    label: 'Collaborative Studio Floor',
    imageUrl: './src/assets/images/scene_open_office_1797231605040.jpg',
    fallbackGradient: 'from-slate-700 via-emerald-950/60 to-slate-800',
  },
  coffee_lounge: {
    key: 'coffee_lounge',
    label: 'Atrium Coffee Lounge',
    imageUrl: './src/assets/images/scene_coffee_lounge_1797231607082.jpg',
    fallbackGradient: 'from-stone-800 via-amber-950/60 to-slate-900',
  },
  hospital: {
    key: 'hospital',
    label: 'Clinical Wing & Station',
    imageUrl: './src/assets/images/scene_hospital_corridor_1797231605477.jpg',
    fallbackGradient: 'from-slate-700 via-sky-900/50 to-slate-800',
  },
  auditorium: {
    key: 'auditorium',
    label: 'Leadership Summit Stage',
    imageUrl: './src/assets/images/scene_auditorium_stage_1797231605054.jpg',
    fallbackGradient: 'from-slate-900 via-amber-900/50 to-slate-950',
  },
};
