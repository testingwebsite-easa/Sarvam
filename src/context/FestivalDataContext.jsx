import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { attachEventImages, eventsList as seedEvents } from '../config/eventsData';
import { scheduleData as seedSchedule } from '../config/scheduleData';
import { fetchLiveEvents, fetchLiveSchedule } from '../utils/api';

const FestivalDataContext = createContext(null);

export function FestivalDataProvider({ children }) {
  const [events, setEvents] = useState(seedEvents);
  const [schedule, setSchedule] = useState(seedSchedule);
  const [synced, setSynced] = useState(false);

  const refreshCatalog = useCallback(async () => {
    try {
      const [evRes, schRes] = await Promise.all([fetchLiveEvents(), fetchLiveSchedule()]);
      if (Array.isArray(evRes?.events) && evRes.events.length > 0) {
        setEvents(attachEventImages(evRes.events));
      }
      if (schRes?.schedule?.days?.length > 0) {
        setSchedule(schRes.schedule);
      }
      setSynced(true);
    } catch {
      // Keep local seed fallback if backend is offline
    }
  }, []);

  useEffect(() => {
    refreshCatalog();
  }, [refreshCatalog]);

  const eventsById = useMemo(() => new Map(events.map((ev) => [ev.id, ev])), [events]);

  const value = useMemo(
    () => ({
      events,
      eventsById,
      schedule,
      synced,
      setEventsFromServer: (rawEvents) => setEvents(attachEventImages(rawEvents)),
      setScheduleFromServer: (nextSchedule) => setSchedule(nextSchedule),
      refreshCatalog,
    }),
    [events, eventsById, schedule, synced, refreshCatalog]
  );

  return (
    <FestivalDataContext.Provider value={value}>{children}</FestivalDataContext.Provider>
  );
}

export function useFestivalData() {
  const ctx = useContext(FestivalDataContext);
  if (!ctx) {
    throw new Error('useFestivalData must be used inside FestivalDataProvider');
  }
  return ctx;
}
