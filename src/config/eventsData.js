import catalog from './eventsCatalog.json';

import soloDanceImg from '../assets/images/solo-dance.webp';
import groupDanceImg from '../assets/images/group-dance.webp';
import soloSingingImg from '../assets/images/solo-singing.webp';
import battleOfBandsImg from '../assets/images/battle-of-bands.webp';
import fashionShowImg from '../assets/images/fashion-show.webp';
import photographyImg from '../assets/images/photography.webp';
import shortFilmImg from '../assets/images/short-film.webp';
import mimeImg from '../assets/images/mime.webp';
import dramaImg from '../assets/images/drama.webp';
import drawingImg from '../assets/images/drawing.webp';
import rangoliImg from '../assets/images/rangoli.webp';
import gamingImg from '../assets/images/gaming.webp';
import technicalEventsImg from '../assets/images/technical-events.webp';

export const imageMap = {
  'solo-dance': soloDanceImg,
  'group-dance': groupDanceImg,
  'solo-singing': soloSingingImg,
  'battle-of-bands': battleOfBandsImg,
  'fashion-show': fashionShowImg,
  photography: photographyImg,
  'short-film': shortFilmImg,
  mime: mimeImg,
  drama: dramaImg,
  drawing: drawingImg,
  rangoli: rangoliImg,
  gaming: gamingImg,
  'technical-events': technicalEventsImg,
};

export function attachEventImages(rawEvents) {
  return (rawEvents || []).map((ev) => ({
    ...ev,
    image: imageMap[ev.imageKey] || soloDanceImg,
  }));
}

export const eventsList = attachEventImages(catalog.events);

export const eventsById = new Map(eventsList.map((ev) => [ev.id, ev]));

export const eventCategories = [
  'All',
  'Performing Arts',
  'Stage & Theatre',
  'Visual & Fine Arts',
  'Digital & Technical',
];
