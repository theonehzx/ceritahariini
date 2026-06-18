export interface JournalTemplate {
  id: string;
  title: string;
  emoji: string;
  fields: {
    [key: string]: {
      label: string;
      placeholder: string;
      type: 'input' | 'textarea';
    };
  };
  compile: (values: { [key: string]: string }) => string;
}

export const TEMPLATES: JournalTemplate[] = [
  {
    id: 'love-letter',
    title: 'Surat Rahasia',
    emoji: '💌',
    fields: {
      target: { label: 'Untuk siapa?', placeholder: 'seseorang / inisial', type: 'input' },
      feeling: { label: 'Perasaanmu', placeholder: 'hangat / cemas / rindu', type: 'input' },
      reason: { label: 'Alasannya', placeholder: 'dia tersenyum padaku / dia mengabaikanku', type: 'textarea' },
      hope: { label: 'Harapanmu', placeholder: 'dia bahagia selalu', type: 'input' }
    },
    compile: (v) => `Kepada <span>${v.target || '___'}</span>, hari ini perasaanku sangat <span>${v.feeling || '___'}</span> karena <span>${v.reason || '___'}</span>. Aku hanya berharap semoga <span>${v.hope || '___'}</span>.`
  },
  {
    id: 'self-note',
    title: 'Catatan Diri',
    emoji: '🌱',
    fields: {
      feeling: { label: 'Kondisimu saat ini', placeholder: 'lelah / bersemangat', type: 'input' },
      obstacle: { label: 'Hal yang mengganggu', placeholder: 'tugas menumpuk / ekspektasi orang', type: 'textarea' },
      achievement: { label: 'Hal kecil yang disyukuri', placeholder: 'bisa bangun pagi / kopi yang enak', type: 'input' },
      promise: { label: 'Janji pada diri sendiri', placeholder: 'istirahat lebih awal malam ini', type: 'input' }
    },
    compile: (v) => `Hai diriku yang sedang merasa <span>${v.feeling || '___'}</span>. Aku tahu belakangan ini sulit karena <span>${v.obstacle || '___'}</span>. Tapi terima kasih sudah <span>${v.achievement || '___'}</span> hari ini. Mari berjanji untuk <span>${v.promise || '___'}</span>.`
  },
  {
    id: 'night-thoughts',
    title: 'Overthink Malam',
    emoji: '🌌',
    fields: {
      time: { label: 'Jam berapa sekarang?', placeholder: '23:45', type: 'input' },
      thought: { label: 'Apa yang mengganggu pikiranmu?', placeholder: 'masa depan / keputusan masa lalu', type: 'textarea' },
      emotion: { label: 'Rasanya seperti...', placeholder: 'terombang-ambing / sunyi sekali', type: 'input' },
      wish: { label: 'Harapan esok hari', placeholder: 'menjadi sedikit lebih tenang', type: 'input' }
    },
    compile: (v) => `Saat ini pukul <span>${v.time || '___'}</span> malam, dan kepalaku dipenuhi tentang <span>${v.thought || '___'}</span>. Rasanya benar-benar <span>${v.emotion || '___'}</span>. Besok, aku hanya ingin <span>${v.wish || '___'}</span>.`
  }
];

export const BG_PRESETS = [
  { id: 'bg-default', name: 'Charcoal Glow', class: 'bg-default', color: '#191724' },
  { id: 'bg-purple-sunset', name: 'Purple Sunset', class: 'bg-purple-sunset', color: '#3b1754' },
  { id: 'bg-ocean-depth', name: 'Ocean Depth', class: 'bg-ocean-depth', color: '#102c57' },
  { id: 'bg-midnight-forest', name: 'Midnight Forest', class: 'bg-midnight-forest', color: '#143228' }
];
