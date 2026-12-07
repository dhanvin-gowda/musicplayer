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
    title: 'Liked Songs',
    subtitle: 'Playlist • 142 songs',
    description: 'All the tracks you’ve hearted across your listening sessions.',
    kind: 'playlist',
    creator: 'You',
    savesLabel: '142 songs',
    runtimeLabel: '8h 24m',
    pinned: true,
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#450AF5', '#8E8EE5', '#C4EFD9'],
      accentColor: '#450AF5',
      variant: 'liked',
      iconName: 'heart',
    },
    trackIds: ['t1', 't2', 't3', 't5', 't7', 't9', 't6', 't4'],
  },
  'daily-mix-1': {
    id: 'daily-mix-1',
    title: 'Daily Mix 1',
    subtitle: 'Luna Echo, The Glass Waves, Aria Vance and more',
    description: 'Made for you • Fresh synthwave, indie pop, and late-night grooves.',
    kind: 'playlist',
    creator: 'Spotify',
    creatorBadge: true,
    savesLabel: 'Made for you',
    runtimeLabel: '2h 48m',
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#1ED760', '#165B33', '#0D2818'],
      accentColor: '#1B7A43',
      variant: 'mix',
      label: 'DAILY\nMIX',
      subLabel: '01',
      iconName: 'musical-notes',
    },
    trackIds: ['t1', 't3', 't7', 't9', 't2', 't8'],
  },
  'daily-mix-2': {
    id: 'daily-mix-2',
    title: 'Daily Mix 2',
    subtitle: 'KXNG, Dante Cole, Nova and more',
    description: 'Made for you • High-energy hip-hop, bass, and electronic beats.',
    kind: 'playlist',
    creator: 'Spotify',
    creatorBadge: true,
    savesLabel: 'Made for you',
    runtimeLabel: '2h 15m',
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#F72585', '#7209B7', '#240046'],
      accentColor: '#9D176E',
      variant: 'mix',
      label: 'DAILY\nMIX',
      subLabel: '02',
      iconName: 'flame',
    },
    trackIds: ['t5', 't10', 't2', 't7', 't1'],
  },
  'chill-hits': {
    id: 'chill-hits',
    title: 'Chill Hits',
    subtitle: 'Kick back to the best new and recent chill hits.',
    description: 'Kick back to the best new and recent chill hits.',
    kind: 'playlist',
    creator: 'Spotify',
    creatorBadge: true,
    savesLabel: '8,412,090 saves',
    runtimeLabel: '3h 12m',
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#3B82F6', '#1E3A8A', '#0F172A'],
      accentColor: '#2563EB',
      variant: 'album',
      label: 'CHILL\nHITS',
      iconName: 'headset',
    },
    trackIds: ['t6', 't8', 't4', 't11', 't1', 't3'],
  },
  'top-50': {
    id: 'top-50',
    title: 'Top 50 - Global',
    subtitle: 'Your daily update of the most played tracks right now.',
    description: 'Your daily update of the most played tracks right now - Global.',
    kind: 'playlist',
    creator: 'Spotify',
    creatorBadge: true,
    savesLabel: '17,904,332 saves',
    runtimeLabel: '2h 54m',
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#0EA5E9', '#0369A1', '#082F49'],
      accentColor: '#0284C7',
      variant: 'chart',
      label: 'TOP 50',
      subLabel: 'GLOBAL',
      iconName: 'planet',
    },
    trackIds: ['t7', 't1', 't5', 't3', 't10', 't2'],
  },
  'discover-weekly': {
    id: 'discover-weekly',
    title: 'Discover Weekly',
    subtitle: 'Your weekly mixtape of fresh music.',
    description: 'Your weekly mixtape of fresh music. Enjoy new music and deep cuts picked for you.',
    kind: 'playlist',
    creator: 'Spotify',
    creatorBadge: true,
    savesLabel: 'Updates every Monday',
    runtimeLabel: '1h 52m',
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#EC4899', '#8B5CF6', '#1E1B4B'],
      accentColor: '#9333EA',
      variant: 'mix',
      label: 'DISCOVER\nWEEKLY',
      iconName: 'sparkles',
    },
    trackIds: ['t4', 't9', 't6', 't8', 't3', 't11'],
  },
  'release-radar': {
    id: 'release-radar',
    title: 'Release Radar',
    subtitle: 'Catch all the latest music from artists you follow.',
    description: 'Catch all the latest music from artists you follow, plus new singles picked for you.',
    kind: 'playlist',
    creator: 'Spotify',
    creatorBadge: true,
    savesLabel: 'Updates every Friday',
    runtimeLabel: '1h 45m',
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#10B981', '#065F46', '#022C22'],
      accentColor: '#059669',
      variant: 'mix',
      label: 'RELEASE\nRADAR',
      iconName: 'radio',
    },
    trackIds: ['t3', 't7', 't1', 't10', 't5'],
  },
  'late-night': {
    id: 'late-night',
    title: 'Late Night Vibes',
    subtitle: 'Moody synths and mellow midnight rhythms.',
    description: 'Moody synths, smooth R&B, and mellow midnight rhythms.',
    kind: 'playlist',
    creator: 'Alex',
    savesLabel: '42,180 saves',
    runtimeLabel: '2h 06m',
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#6366F1', '#312E81', '#0F172A'],
      accentColor: '#4F46E5',
      variant: 'album',
      label: 'LATE\nNIGHT',
      iconName: 'moon',
    },
    trackIds: ['t1', 't6', 't9', 't8', 't2'],
  },
  'focus-flow': {
    id: 'focus-flow',
    title: 'Focus Flow',
    subtitle: 'Uptempo instrumental hip-hop & electronic beats.',
    description: 'Uptempo instrumental beats to stay locked in and productive.',
    kind: 'playlist',
    creator: 'Spotify',
    creatorBadge: true,
    savesLabel: '3,115,400 saves',
    runtimeLabel: '4h 05m',
    filterTags: ['All', 'Music'],
    libraryType: 'Playlists',
    cover: {
      colors: ['#F59E0B', '#92400E', '#291506'],
      accentColor: '#B45309',
      variant: 'album',
      label: 'FOCUS\nFLOW',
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

export const HOME_SECTIONS: HomeSection[] = [
  {
    id: 'jump-back-in',
    title: 'Jump back in',
    itemIds: ['daily-mix-1', 'artist-luna', 'chill-hits', 'album-neon', 'late-night'],
    filterTags: ['All', 'Music'],
  },
  {
    id: 'made-for-you',
    title: 'Made For You',
    itemIds: ['daily-mix-1', 'daily-mix-2', 'discover-weekly', 'release-radar'],
    filterTags: ['All', 'Music'],
  },
  {
    id: 'recently-played',
    title: 'Recently played',
    itemIds: ['liked', 'top-50', 'artist-aria', 'focus-flow', 'podcast-creative'],
    compact: true,
    filterTags: ['All', 'Music', 'Podcasts'],
  },
  {
    id: 'podcasts-for-you',
    title: 'Episodes for you',
    itemIds: ['podcast-creative', 'focus-flow'],
    filterTags: ['All', 'Podcasts'],
  },
];

export const LIBRARY_ORDER = [
  'liked',
  'podcast-creative',
  'daily-mix-1',
  'daily-mix-2',
  'artist-luna',
  'chill-hits',
  'album-neon',
  'artist-aria',
  'discover-weekly',
  'top-50',
  'late-night',
  'focus-flow',
];

export const BROWSE_CATEGORIES: BrowseCategory[] = [
  { id: 'c1', title: 'Music', color: '#DC148C', tileColors: ['#FF4D9D', '#8C0B58'], iconName: 'musical-notes' },
  { id: 'c2', title: 'Podcasts', color: '#006450', tileColors: ['#149A7D', '#004235'], iconName: 'mic' },
  { id: 'c3', title: 'Live Events', color: '#8400E7', tileColors: ['#A842FF', '#4F008C'], iconName: 'sparkles' },
  { id: 'c4', title: 'Made For You', color: '#1E3264', tileColors: ['#3A5BA0', '#121E3D'], iconName: 'heart' },
  { id: 'c5', title: 'New Releases', color: '#E8115B', tileColors: ['#FF4785', '#960839'], iconName: 'disc' },
  { id: 'c6', title: 'Pop', color: '#148A08', tileColors: ['#24B816', '#0B5404'], iconName: 'flash' },
  { id: 'c7', title: 'Hip-Hop', color: '#BC5900', tileColors: ['#E67817', '#733500'], iconName: 'flame' },
  { id: 'c8', title: 'Rock', color: '#E91429', tileColors: ['#FF4255', '#8F0916'], iconName: 'radio' },
  { id: 'c9', title: 'Indie', color: '#E13300', tileColors: ['#FF5C2B', '#871E00'], iconName: 'planet' },
  { id: 'c10', title: 'Workout', color: '#777777', tileColors: ['#9E9E9E', '#454545'], iconName: 'flash' },
  { id: 'c11', title: 'Chill', color: '#D84000', tileColors: ['#F5682D', '#802500'], iconName: 'headset' },
  { id: 'c12', title: 'Mood', color: '#E1118C', tileColors: ['#FA4BA8', '#8A0855'], iconName: 'moon' },
  { id: 'c13', title: 'Electronic', color: '#0D73EC', tileColors: ['#3D95FF', '#06448F'], iconName: 'disc' },
  { id: 'c14', title: 'Jazz', color: '#477D95', tileColors: ['#69A3BD', '#2A4D5E'], iconName: 'musical-notes' },
  { id: 'c15', title: 'Gaming', color: '#E8115B', tileColors: ['#FF4785', '#78042C'], iconName: 'sparkles' },
  { id: 'c16', title: 'Sleep', color: '#1E3264', tileColors: ['#39569E', '#0D1733'], iconName: 'moon' },
];

export function getTrackById(id: string): SpotifyTrack {
  return MOCK_TRACKS.find((t) => t.id === id) ?? MOCK_TRACKS[0];
}
