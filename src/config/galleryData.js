import aboutImg from '../assets/images/about-festival.webp';
import soloDanceImg from '../assets/images/solo-dance.webp';
import groupDanceImg from '../assets/images/group-dance.webp';
import soloSingingImg from '../assets/images/solo-singing.webp';
import bandsImg from '../assets/images/battle-of-bands.webp';
import fashionImg from '../assets/images/fashion-show.webp';
import photographyImg from '../assets/images/photography.webp';
import shortFilmImg from '../assets/images/short-film.webp';
import mimeImg from '../assets/images/mime.webp';
import dramaImg from '../assets/images/drama.webp';
import rangoliImg from '../assets/images/rangoli.webp';

export const galleryItems = [
  {
    id: 'gal-1',
    type: 'photo',
    title: 'Amphitheatre Twilight',
    track: 'Mainstage Atmosphere',
    image: aboutImg,
    alt: 'Students gathered under twilight spotlights at an open-air college amphitheatre',
    aspectClass: 'aspect-[16/10]',
  },
  {
    id: 'gal-2',
    type: 'photo',
    title: 'Kinetic Silk Solo',
    track: 'Performing Arts · Solo Dance',
    image: soloDanceImg,
    alt: 'Solo dancer leaping mid-motion with flowing silk under magenta and orange stage lights',
    aspectClass: 'aspect-[4/5]',
  },
  {
    id: 'gal-vid-1',
    type: 'video',
    title: 'Mainstage Curtain-Raiser Reel',
    track: 'Festival Video Slot · 00:45 Preview',
    image: groupDanceImg,
    alt: 'Video spotlight frame showing synchronized stage dancers under lasers',
    aspectClass: 'aspect-[16/10]',
    duration: '00:45',
    videoNote: 'Configurable festival promo slot — ready for official SARVAM 2027 aftermovie or teaser MP4.',
  },
  {
    id: 'gal-3',
    type: 'photo',
    title: 'Acoustic Resonance',
    track: 'Performing Arts · Solo Singing',
    image: soloSingingImg,
    alt: 'Close-up stage portrait of a college vocalist performing on a condenser microphone',
    aspectClass: 'aspect-[3/4]',
  },
  {
    id: 'gal-4',
    type: 'photo',
    title: 'Formation Under Lasers',
    track: 'Performing Arts · Group Dance',
    image: groupDanceImg,
    alt: 'Synchronized college dance crew in geometric formation beneath stage beams',
    aspectClass: 'aspect-[16/10]',
  },
  {
    id: 'gal-vid-2',
    type: 'video',
    title: 'Live Decibels · Soundstage Reel',
    track: 'Festival Video Slot · 01:12 Preview',
    image: bandsImg,
    alt: 'Video spotlight frame showing live college rock band on concert stage',
    aspectClass: 'aspect-[16/10]',
    duration: '01:12',
    videoNote: 'Configurable live band reel slot — connect official concert highlight stream here.',
  },
  {
    id: 'gal-5',
    type: 'photo',
    title: 'Couture Runway',
    track: 'Stage & Theatre · Fashion Show',
    image: fashionImg,
    alt: 'Avant-garde fusion models striding across a glossy black runway under lasers',
    aspectClass: 'aspect-[4/5]',
  },
  {
    id: 'gal-6',
    type: 'photo',
    title: 'Silent Geometry',
    track: 'Stage & Theatre · Mime',
    image: mimeImg,
    alt: 'Three mime artists frozen in physical theatre formation under an overhead cone',
    aspectClass: 'aspect-[4/3]',
  },
  {
    id: 'gal-vid-3',
    type: 'video',
    title: 'Cineaste Behind-The-Lens Reel',
    track: 'Festival Video Slot · 00:58 Preview',
    image: shortFilmImg,
    alt: 'Video spotlight frame showing student cinema crew operating dolly camera',
    aspectClass: 'aspect-[16/10]',
    duration: '00:58',
    videoNote: 'Configurable Short Film showcase teaser slot — link screening reel when published.',
  },
  {
    id: 'gal-7',
    type: 'photo',
    title: 'Heritage Pigments',
    track: 'Visual Arts · Rangoli',
    image: rangoliImg,
    alt: 'Intricate symmetrical South Indian floral mandala crafted with pigments and petals',
    aspectClass: 'aspect-[4/3]',
  },
  {
    id: 'gal-8',
    type: 'photo',
    title: 'Chasing Bokeh',
    track: 'Visual Arts · Photography',
    image: photographyImg,
    alt: 'Nighttime portrait of a student photographer framing festival lights with a mirrorless lens',
    aspectClass: 'aspect-[3/4]',
  },
  {
    id: 'gal-9',
    type: 'photo',
    title: 'Theatrical Monologue',
    track: 'Stage & Theatre · Drama',
    image: dramaImg,
    alt: 'Actors delivering a dramatic monologue beneath warm amber and purple stage lighting',
    aspectClass: 'aspect-[16/10]',
  },
];
