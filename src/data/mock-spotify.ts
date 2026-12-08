export type ArtworkStyle =
  | 'liked'
  | 'episodes'
  | 'mix'
  | 'album'
  | 'artist'
  | 'podcast'
  | 'chart';

export interface CoverConfig {
  colors: readonly [string, string, ...string[]];
  accentColor: string;
  variant: ArtworkStyle;
  imageUrl?: string;
  label?: string;
  subLabel?: string;
  iconName?:
    | 'heart'
    | 'bookmark'
    | 'musical-notes'
    | 'disc'
    | 'radio'
    | 'sparkles'
    | 'flame'
    | 'headset'
    | 'planet'
    | 'moon'
    | 'mic'
    | 'flash';
}

export interface SpotifyTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationLabel: string;
  durationSec: number;
  audioUrl?: string;
  youtubeVideoId?: string;
  explicit?: boolean;
  cover: CoverConfig;
  lyricsPreview: string[];
}

export interface SpotifyCollection {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  kind: 'playlist' | 'album' | 'artist' | 'podcast';
  creator: string;
  creatorBadge?: boolean;
  savesLabel: string;
  runtimeLabel: string;
  eyebrow?: string;
  genre?: string;
  year?: string;
  pinned?: boolean;
  filterTags: ('All' | 'Music' | 'Podcasts')[];
  libraryType?: 'Playlists' | 'Artists' | 'Albums' | 'Podcasts & Shows';
  cover: CoverConfig;
  trackIds: string[];
}

export interface BrowseCategory {
  id: string;
  title: string;
  color: string;
  tileColors: readonly [string, string];
  iconName: CoverConfig['iconName'];
}

export const MOCK_TRACKS: SpotifyTrack[] = [
  {
    id: 't1',
    title: 'Midnight Mirage',
    artist: 'Luna Echo, Kayden',
    album: 'Neon Horizons',
    durationLabel: '3:42',
    durationSec: 222,
    explicit: false,
    cover: {
      colors: ['#5B247A', '#1B4965'],
      accentColor: '#4A2B7A',
      variant: 'album',
      label: 'NEON',
      iconName: 'moon',
    },
    lyricsPreview: [
      'Streetlights blur into silver streams',
      'Chasing echoes across quiet avenues',
      'Hold the frequency until morning breaks',
      'Every heartbeat keeps the city awake',
    ],
  },
  {
    id: 't2',
    title: 'Velvet Static',
    artist: 'The Glass Waves',
    album: 'Afterglow Sessions',
    durationLabel: '3:18',
    durationSec: 198,
    explicit: true,
    cover: {
      colors: ['#B23A48', '#2B193D'],
      accentColor: '#8C2D3C',
      variant: 'album',
      label: 'VELVET',
      iconName: 'disc',
    },
    lyricsPreview: [
      'Tuning in through the velvet static',
      'Golden noise on an analog dial',
      'We were dancing in slow motion',
      'Underneath the sodium sky',
    ],
  },
  {
    id: 't3',
    title: 'Solaris Drive',
    artist: 'Aria Vance',
    album: 'Chromatica Coast',
    durationLabel: '4:05',
    durationSec: 245,
    explicit: false,
    cover: {
      colors: ['#D95D39', '#581845'],
      accentColor: '#A84228',
      variant: 'album',
      label: 'SOLARIS',
      iconName: 'planet',
    },
    lyricsPreview: [
      'Windows down on the coastal highway',
      'Amber shadows stretching over the sea',
      'Turn it up till the horizon bends',
    ],
  },
  {
    id: 't4',
    title: 'Paper Crown',
    artist: 'Milo & The Pines',
    album: 'Suburban Folklore',
    durationLabel: '2:56',
    durationSec: 176,
    explicit: false,
    cover: {
      colors: ['#2D6A4F', '#081C15'],
      accentColor: '#255942',
      variant: 'album',
      label: 'FOLK',
      iconName: 'sparkles',
    },
    lyricsPreview: [
      'Built a kingdom out of rainy afternoons',
      'Wore a paper crown on the porch steps',
      'Nothing gold ever stays for long',
    ],
  },
  {
    id: 't5',
    title: 'Pulse 99',
    artist: 'KXNG & Nova',
    album: 'High Voltage',
    durationLabel: '3:11',
    durationSec: 191,
    explicit: true,
    cover: {
      colors: ['#1D3557', '#0B132B'],
      accentColor: '#1E3F66',
      variant: 'album',
      label: '99',
      iconName: 'flash',
    },
    lyricsPreview: [
      'Bassline shaking through the concrete floor',
      'Ninety-nine on the tempo meter',
      'Lights flash white when the chorus drops',
    ],
  },
  {
    id: 't6',
    title: 'Rain on Glass',
    artist: 'Sora Takahashi',
    album: 'Kyoto Nocturne',
    durationLabel: '3:54',
    durationSec: 234,
    explicit: false,
    cover: {
      colors: ['#264653', '#12262E'],
      accentColor: '#264F5E',
      variant: 'album',
      label: 'KYOTO',
      iconName: 'musical-notes',
    },
    lyricsPreview: [
      'Soft piano in a quiet room',
      'Counting raindrops on the windowpane',
      'Midnight trains fade into the fog',
    ],
  },
  {
    id: 't7',
    title: 'Electric Bloom',
    artist: 'Zara Sterling',
    album: 'Prism Hearts',
    durationLabel: '3:29',
    durationSec: 209,
    explicit: false,
    cover: {
      colors: ['#C9184A', '#590D22'],
      accentColor: '#9E143B',
      variant: 'album',
      label: 'PRISM',
      iconName: 'flame',
    },
    lyricsPreview: [
      'Colors blooming in the dark room',
      'Every synthesizer sparks a flame',
      'Don’t let the rhythm slip away',
    ],
  },
  {
    id: 't8',
    title: 'Cloudburst',
    artist: 'Noel Mercer',
    album: 'Driftwood',
    durationLabel: '4:14',
    durationSec: 254,
    explicit: false,
    cover: {
      colors: ['#4A4E69', '#22223B'],
      accentColor: '#434763',
      variant: 'album',
      label: 'DRIFT',
      iconName: 'headset',
    },
    lyricsPreview: [
      'Heavy clouds rolling over the bay',
      'Acoustic chords echo down the hall',
    ],
  },
  {
    id: 't9',
    title: 'Starlight Express',
    artist: 'Luna Echo',
    album: 'Neon Horizons',
    durationLabel: '3:07',
    durationSec: 187,
    explicit: false,
    cover: {
      colors: ['#3A0CA3', '#1A0B3B'],
      accentColor: '#3A0CA3',
      variant: 'album',
      label: 'STAR',
      iconName: 'sparkles',
    },
    lyricsPreview: [
      'Tickets punched for the outer rim',
      'Silver rails through the velvet night',
    ],
  },
  {
    id: 't10',
    title: 'Concrete Jungle (Remix)',
    artist: 'Dante Cole, KXNG',
    album: 'Street Symphony',
    durationLabel: '3:36',
    durationSec: 216,
    explicit: true,
    cover: {
      colors: ['#7F4F24', '#332010'],
      accentColor: '#75461E',
      variant: 'album',
      label: 'REMIX',
      iconName: 'mic',
    },
    lyricsPreview: [
      'Subway rumble underneath our feet',
      'City dreams written on the skyline',
    ],
  },
  {
    id: 't11',
    title: 'Deep Focus Wave',
    artist: 'Ambient Lab',
    album: 'Study Frequencies',
    durationLabel: '5:12',
    durationSec: 312,
    explicit: false,
    cover: {
      colors: ['#16425B', '#0A2230'],
      accentColor: '#194A66',
      variant: 'album',
      label: 'FOCUS',
      iconName: 'radio',
    },
    lyricsPreview: [
      'Instrumental ambient drift',
      'Warm analog pads and gentle pulse',
    ],
  },
  {
    id: 't12',
    title: 'Design & Soundscapes',
    artist: 'The Creative Hour',
    album: 'Podcast Ep. 48',
    durationLabel: '28:15',
    durationSec: 1695,
    explicit: false,
    cover: {
      colors: ['#1B6B4A', '#0D3B28'],
      accentColor: '#1B6B4A',
      variant: 'podcast',
      label: 'EP 48',
      iconName: 'mic',
    },
    lyricsPreview: [
      'Episode 48: How spatial audio shapes modern music production.',
    ],
  },
];

export const MOCK_COLLECTIONS: Record<string, SpotifyCollection> = {
  liked: {
    id: 'liked',
    title: 'Favorite Songs',
    subtitle: 'Playlist • 142 songs',
    description: 'Every song you’ve starred across your Apple Music library.',
    kind: 'playlist',
    creator: 'You',
    eyebrow: 'YOUR COLLECTION',
    genre: 'ALL GENRES',
    year: '2026',
    savesLabel: '142 songs',
    runtimeLabel: '8h 24m',
    pinned: true,
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#FA243C', '#9E0B22', '#2B040C'],
      accentColor: '#C81D35',
      variant: 'liked',
      iconName: 'heart',
    },
    trackIds: ['t1', 't2', 't3', 't5', 't7', 't9', 't6', 't4'],
  },
  'daily-mix-1': {
    id: 'daily-mix-1',
    title: 'Favorites Mix',
    subtitle: 'Luna Echo, The Glass Waves, Aria Vance',
    description: 'Updated every Tuesday with songs we think you’ll love.',
    kind: 'playlist',
    creator: 'Apple Music',
    creatorBadge: true,
    eyebrow: 'MADE FOR YOU',
    genre: 'SYNTH & INDIE',
    year: '2026',
    savesLabel: 'Made for You',
    runtimeLabel: '2h 48m',
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#FA243C', '#FF6B4A', '#3B0A18'],
      accentColor: '#D61F3C',
      variant: 'mix',
      label: 'FAVORITES\nMIX',
      subLabel: 'Music',
      iconName: 'musical-notes',
    },
    trackIds: ['t1', 't3', 't7', 't9', 't2', 't8'],
  },
  'daily-mix-2': {
    id: 'daily-mix-2',
    title: 'Heavy Rotation Mix',
    subtitle: 'KXNG, Dante Cole, Nova and more',
    description: 'Made for you • High-energy hip-hop, bass, and electronic rotation.',
    kind: 'playlist',
    creator: 'Apple Music',
    creatorBadge: true,
    eyebrow: 'HEAVY ROTATION',
    genre: 'HIP-HOP & BASS',
    year: '2026',
    savesLabel: 'Made for You',
    runtimeLabel: '2h 15m',
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#FF2D55', '#5856D6', '#16113A'],
      accentColor: '#B82468',
      variant: 'mix',
      label: 'HEAVY\nROTATION',
      subLabel: 'Music',
      iconName: 'flame',
    },
    trackIds: ['t5', 't10', 't2', 't7', 't1'],
  },
  'chill-hits': {
    id: 'chill-hits',
    title: 'Chill Mix',
    subtitle: 'Sora Takahashi, Noel Mercer, Aria Vance',
    description: 'Relaxed ambient pop, acoustic grooves, and mellow late-night textures.',
    kind: 'playlist',
    creator: 'Apple Music Chill',
    creatorBadge: true,
    eyebrow: 'SPATIAL AUDIO',
    genre: 'CHILL',
    year: '2026',
    savesLabel: 'Spatial Audio',
    runtimeLabel: '3h 12m',
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#3B82F6', '#1E3A8A', '#0F172A'],
      accentColor: '#2563EB',
      variant: 'album',
      label: 'CHILL\nMIX',
      iconName: 'headset',
    },
    trackIds: ['t6', 't8', 't4', 't11', 't1', 't3'],
  },
  'top-50': {
    id: 'top-50',
    title: 'Top 100: Global',
    subtitle: 'Daily updates of the most-played songs around the world.',
    description: 'The most played songs around the world on Apple Music, updated daily.',
    kind: 'playlist',
    creator: 'Apple Music Charts',
    creatorBadge: true,
    eyebrow: 'APPLE MUSIC CHARTS',
    genre: 'GLOBAL TOP 100',
    year: '2026',
    savesLabel: 'Updated Daily',
    runtimeLabel: '2h 54m',
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#FA243C', '#9E1128', '#24060C'],
      accentColor: '#B8142E',
      variant: 'chart',
      label: 'TOP 100',
      subLabel: 'GLOBAL',
      iconName: 'planet',
    },
    trackIds: ['t7', 't1', 't5', 't3', 't10', 't2'],
  },
  'discover-weekly': {
    id: 'discover-weekly',
    title: 'New Music Mix',
    subtitle: 'Fresh releases selected for your taste.',
    description: 'Every Friday, discover brand-new tracks and emerging artists picked for you.',
    kind: 'playlist',
    creator: 'Apple Music',
    creatorBadge: true,
    eyebrow: 'NEW FOR YOU',
    genre: 'DISCOVERY',
    year: '2026',
    savesLabel: 'Updates Every Friday',
    runtimeLabel: '1h 52m',
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#EC4899', '#8B5CF6', '#1E1B4B'],
      accentColor: '#9333EA',
      variant: 'mix',
      label: 'NEW MUSIC\nMIX',
      subLabel: 'Music',
      iconName: 'sparkles',
    },
    trackIds: ['t4', 't9', 't6', 't8', 't3', 't11'],
  },
  'release-radar': {
    id: 'release-radar',
    title: 'New Music Daily',
    subtitle: 'Aria Vance, Zara Sterling, Luna Echo',
    description: 'Today’s essential new releases across pop, electronic, and alt.',
    kind: 'playlist',
    creator: 'Apple Music Pop',
    creatorBadge: true,
    eyebrow: 'FEATURED PLAYLIST',
    genre: 'POP & ALTERNATIVE',
    year: '2026',
    savesLabel: 'Updated Today',
    runtimeLabel: '1h 45m',
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#0A84FF', '#0040DD', '#061539'],
      accentColor: '#0A64CC',
      variant: 'mix',
      label: 'NEW MUSIC\nDAILY',
      subLabel: 'Music',
      iconName: 'radio',
    },
    trackIds: ['t3', 't7', 't1', 't10', 't5'],
  },
  'late-night': {
    id: 'late-night',
    title: 'Midnight City',
    subtitle: 'Moody synths and mellow midnight rhythms.',
    description: 'Lush late-night electronics and nocturnal R&B grooves.',
    kind: 'playlist',
    creator: 'Apple Music Electronic',
    creatorBadge: true,
    eyebrow: 'MOOD & ACTIVITY',
    genre: 'ELECTRONIC',
    year: '2026',
    savesLabel: 'Dolby Atmos',
    runtimeLabel: '2h 06m',
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#6366F1', '#312E81', '#0F172A'],
      accentColor: '#4F46E5',
      variant: 'album',
      label: 'MIDNIGHT\nCITY',
      iconName: 'moon',
    },
    trackIds: ['t1', 't6', 't9', 't8', 't2'],
  },
  'focus-flow': {
    id: 'focus-flow',
    title: 'Pure Focus',
    subtitle: 'Ambient electronic beats and warm instrumental textures.',
    description: 'Deep instrumental grooves crafted for studying and creative work.',
    kind: 'playlist',
    creator: 'Apple Music Focus',
    creatorBadge: true,
    eyebrow: 'FOCUS & STUDY',
    genre: 'AMBIENT',
    year: '2026',
    savesLabel: 'Lossless',
    runtimeLabel: '4h 05m',
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#F59E0B', '#92400E', '#291506'],
      accentColor: '#B45309',
      variant: 'album',
      label: 'PURE\nFOCUS',
      iconName: 'flash',
    },
    trackIds: ['t11', 't6', 't8', 't4'],
  },
  'artist-luna': {
    id: 'artist-luna',
    title: 'Luna Echo',
    subtitle: 'Artist',
    description: '14.2M monthly listeners • Synth-pop and dreamwave producer.',
    kind: 'artist',
    creator: 'Luna Echo',
    savesLabel: '14,240,800 monthly listeners',
    runtimeLabel: 'Top Tracks',
    filterTags: ['All', 'Music'],
    libraryType: 'Artists',
    cover: {
      colors: ['#7C3AED', '#2E1065'],
      accentColor: '#6D28D9',
      variant: 'artist',
      label: 'LE',
      iconName: 'sparkles',
    },
    trackIds: ['t1', 't9', 't7', 't3'],
  },
  'artist-aria': {
    id: 'artist-aria',
    title: 'Aria Vance',
    subtitle: 'Artist',
    description: '8.9M monthly listeners • Coastal alt-pop and indie electronics.',
    kind: 'artist',
    creator: 'Aria Vance',
    savesLabel: '8,912,000 monthly listeners',
    runtimeLabel: 'Top Tracks',
    filterTags: ['All', 'Music'],
    libraryType: 'Artists',
    cover: {
      colors: ['#EA580C', '#431407'],
      accentColor: '#C2410C',
      variant: 'artist',
      label: 'AV',
      iconName: 'planet',
    },
    trackIds: ['t3', 't1', 't4', 't8'],
  },
  'album-neon': {
    id: 'album-neon',
    title: 'Neon Horizons',
    subtitle: 'Album • Luna Echo',
    description: '2026 Album • 10 tracks of glowing late-night synth pop.',
    kind: 'album',
    creator: 'Luna Echo',
    savesLabel: '2026 • Album',
    runtimeLabel: '38 min',
    filterTags: ['All', 'Music'],
    libraryType: 'Albums',
    cover: {
      colors: ['#5B247A', '#1B4965'],
      accentColor: '#4A2B7A',
      variant: 'album',
      label: 'NEON\nHORIZONS',
      iconName: 'moon',
    },
    trackIds: ['t1', 't9', 't2', 't7'],
  },
  'podcast-creative': {
    id: 'podcast-creative',
    title: 'The Creative Hour',
    subtitle: 'Podcast • Audio & Design',
    description: 'Weekly conversations on sound design, product craft, and music culture.',
    kind: 'podcast',
    creator: 'Creative Network',
    savesLabel: 'Podcast • Weekly',
    runtimeLabel: '48 episodes',
    pinned: true,
    filterTags: ['All', 'Podcasts'],
    libraryType: 'Podcasts & Shows',
    cover: {
      colors: ['#059669', '#064E3B'],
      accentColor: '#059669',
      variant: 'episodes',
      iconName: 'bookmark',
    },
    trackIds: ['t12', 't11'],
  },
};

export const QUICK_PICK_IDS = [
  'liked',
  'daily-mix-1',
  'chill-hits',
  'top-50',
  'discover-weekly',
  'release-radar',
  'late-night',
  'podcast-creative',
];

export interface HomeSection {
  id: string;
  title: string;
  itemIds: string[];
  compact?: boolean;
  filterTags: ('All' | 'Music' | 'Podcasts')[];
}

export const TOP_PICKS_IDS = [
  'daily-mix-1',
  'release-radar',
  'top-50',
  'chill-hits',
  'album-neon',
];

export const HOME_SECTIONS: HomeSection[] = [
  {
    id: 'recently-played',
    title: 'Recently Played',
    itemIds: ['liked', 'album-neon', 'daily-mix-1', 'artist-luna', 'late-night', 'chill-hits'],
    filterTags: ['All', 'Music'],
  },
  {
    id: 'made-for-you',
    title: 'Made for You',
    itemIds: ['daily-mix-1', 'daily-mix-2', 'discover-weekly', 'release-radar'],
    filterTags: ['All', 'Music'],
  },
  {
    id: 'stations-moods',
    title: 'Stations & Moods',
    itemIds: ['top-50', 'focus-flow', 'late-night', 'artist-aria', 'podcast-creative'],
    compact: true,
    filterTags: ['All', 'Music', 'Podcasts'],
  },
];

export const LIBRARY_ORDER = [
  'liked',
  'album-neon',
  'daily-mix-1',
  'daily-mix-2',
  'top-50',
  'chill-hits',
  'discover-weekly',
  'release-radar',
  'artist-luna',
  'artist-aria',
  'late-night',
  'focus-flow',
];

export const NEW_FEATURED_IDS = [
  'release-radar',
  'album-neon',
  'top-50',
  'late-night',
];

export const BROWSE_CATEGORIES: BrowseCategory[] = [
  { id: 'c1', title: 'Spatial Audio', color: '#FA243C', tileColors: ['#FA243C', '#6E071B'], iconName: 'sparkles' },
  { id: 'c2', title: 'Apple Music Charts', color: '#E11D48', tileColors: ['#FF477E', '#881337'], iconName: 'planet' },
  { id: 'c3', title: 'Pop', color: '#0A84FF', tileColors: ['#38BDF8', '#1D4ED8'], iconName: 'flash' },
  { id: 'c4', title: 'Hip-Hop', color: '#F97316', tileColors: ['#FB923C', '#9A3412'], iconName: 'flame' },
  { id: 'c5', title: 'Hits', color: '#EC4899', tileColors: ['#F472B6', '#831843'], iconName: 'disc' },
  { id: 'c6', title: 'Chill', color: '#0EA5E9', tileColors: ['#38BDF8', '#0C4A6E'], iconName: 'headset' },
  { id: 'c7', title: 'Electronic', color: '#6366F1', tileColors: ['#818CF8', '#312E81'], iconName: 'radio' },
  { id: 'c8', title: 'Indie', color: '#F43F5E', tileColors: ['#FB7185', '#881337'], iconName: 'musical-notes' },
  { id: 'c9', title: 'Rock', color: '#DC2626', tileColors: ['#F87171', '#7F1D1D'], iconName: 'flame' },
  { id: 'c10', title: 'R&B', color: '#8B5CF6', tileColors: ['#A78BFA', '#4C1D95'], iconName: 'moon' },
  { id: 'c11', title: 'Workout', color: '#10B981', tileColors: ['#34D399', '#065F46'], iconName: 'flash' },
  { id: 'c12', title: 'Focus', color: '#F59E0B', tileColors: ['#FBBF24', '#78350F'], iconName: 'headset' },
  { id: 'c13', title: 'Jazz', color: '#475569', tileColors: ['#94A3B8', '#1E293B'], iconName: 'musical-notes' },
  { id: 'c14', title: 'Sleep', color: '#1E3A8A', tileColors: ['#3B82F6', '#0F172A'], iconName: 'moon' },
];

export function getTrackById(id: string): SpotifyTrack {
  return MOCK_TRACKS.find((t) => t.id === id) ?? MOCK_TRACKS[0];
}
