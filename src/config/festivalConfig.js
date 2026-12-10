/**
 * Central configurable settings for SARVAM 2027.
 * Update dates, confirmed statistics, committee members, sponsors, and contacts here.
 */

export const festivalConfig = {
  brand: {
    name: 'SARVAM',
    year: '2027',
    fullName: 'SARVAM 2027',
    institution: 'EASA College of Engineering and Technology (Autonomous)',
    heroIntro: 'EASA College of Engineering and Technology (Autonomous) Presents',
    heroHeadline: 'THE STAGE IS YOURS.',
    heroSubline: 'A Celebration of Culture, Creativity & Talent.',
    eventType: 'Intercollegiate Cultural Festival',
    locationShort: 'Coimbatore, Tamil Nadu',
  },

  seo: {
    siteUrl: import.meta.env.VITE_SITE_URL || 'https://sarvam2027.easacollege.com',
    geo: {
      region: 'IN-TN',
      placename: 'Navakkarai, Coimbatore, Tamil Nadu, India',
      latitude: 10.8627,
      longitude: 76.8814,
      streetAddress: 'NH-47, Palakkad Main Road, Navakkarai',
      locality: 'Coimbatore',
      state: 'Tamil Nadu',
      postalCode: '641105',
      country: 'IN',
    },
    keywords: [
      'SARVAM 2027',
      'SARVAM 2027 Coimbatore',
      'EASA College of Engineering and Technology',
      'EASA College cultural fest',
      'Coimbatore college cultural fest 2027',
      'intercollegiate cultural festival Coimbatore',
      'Navakkarai college fest',
      'Tamil Nadu intercollegiate fest 2027',
      'best college cultural fest in Coimbatore',
      'NH-47 Palakkad Main Road Coimbatore events',
      'South India college fest 2027',
      'Group Dance Battle of Bands Fashion Show Coimbatore',
      'Short Film Photography Esports Technical Events Coimbatore',
    ],
  },

  countdown: {
    // Configure an ISO 8601 date string (e.g., '2027-03-19T09:30:00+05:30') or VITE_EVENT_DATE when confirmed.
    confirmedEventDate: import.meta.env.VITE_EVENT_DATE || null,
    tbaHeadline: '2027 DATES TBA',
    tbaSubtext: 'Live countdown activates automatically once official 2027 kickoff date is confirmed.',
  },

  payment: {
    upiId: import.meta.env.VITE_FESTIVAL_UPI_ID || 'sarvam2027@easacollege',
    payeeName: 'SARVAM 2027 EASA Cultural Desk',
    sessionDurationSeconds: 600,
    deskNote:
      'EASA Main Atrium Registration & Accounts Desk (Day 01 & Day 02 Check-In Counter)',
  },

  // Configurable metrics — numeric values remain null until officially released.
  stats: [
    {
      id: 'colleges',
      label: 'Participating Colleges',
      value: null,
      fallbackDisplay: 'TBA',
      unit: 'Colleges',
      statusText: 'Invitations Opening Soon',
      accent: '#7938FF',
    },
    {
      id: 'events',
      label: 'Proposed Categories',
      value: 13,
      fallbackDisplay: '13',
      unit: 'Arenas',
      statusText: 'Across 4 Creative Disciplines',
      accent: '#FF287B',
    },
    {
      id: 'participants',
      label: 'Expected Participants',
      value: null,
      fallbackDisplay: 'TBA',
      unit: 'Creators',
      statusText: 'Live Tally Pending Launch',
      accent: '#D7FF3F',
    },
    {
      id: 'prizes',
      label: 'Prize Pool & Honors',
      value: null,
      fallbackDisplay: 'TBA',
      unit: 'Awards',
      statusText: 'Official Pool Announcing Soon',
      accent: '#FF641E',
    },
  ],

  about: {
    storyLead:
      'Born at EASA College of Engineering and Technology (Autonomous), SARVAM 2027 expands campus creativity into a two-day intercollegiate convergence of Indian heritage, contemporary stagecraft, film, esports, and creative engineering.',
    historyParagraph:
      'Guided by an autonomous academic vision that champions holistic expression alongside engineering excellence, SARVAM brings student performers, visual artists, storytellers, and technologists from colleges across Tamil Nadu and neighboring states onto shared professional arenas.',
    objectives: [
      {
        code: '01',
        title: 'Celebrate Cultural Roots & Modern Voices',
        description:
          'Bridge classical traditions like Carnatic vocals, Bharatanatyam, and Heritage Rangoli with contemporary hip-hop, indie rock, runway design, and digital media.',
        accent: '#FF287B',
      },
      {
        code: '02',
        title: 'Champion Intercollegiate Camaraderie',
        description:
          'Build an open, welcoming stage where colleges compete fiercely on craft while forging creative networks across disciplines.',
        accent: '#7938FF',
      },
      {
        code: '03',
        title: 'Unite Art With Engineering Innovation',
        description:
          'Pair performing arts and cinema with rapid UI/UX sprints, creative coding, and tactical LAN esports in one cohesive festival ecosystem.',
        accent: '#D7FF3F',
      },
      {
        code: '04',
        title: 'Transparent & Fair Jury Standards',
        description:
          'Every track operates with documented rulebooks, verified check-in protocols, and dedicated faculty & student coordinators.',
        accent: '#FF641E',
      },
    ],
    committee: [
      {
        role: 'Chief Patron',
        title: 'Management & Principal Desk (Configurable)',
        division: 'EASA College of Engineering and Technology (Autonomous)',
        email: 'sarvam2027@easacollege.example',
      },
      {
        role: 'Faculty Convener',
        title: 'Cultural Affairs Convener (Configurable)',
        division: 'Autonomous Cultural Committee',
        email: 'convener.sarvam@easacollege.example',
      },
      {
        role: 'Student Cultural Secretary',
        title: 'Student Core Council Lead (Configurable)',
        division: 'SARVAM 2027 Organizing Board',
        email: 'council.sarvam@easacollege.example',
      },
      {
        role: 'Technical & Stage Lead',
        title: 'Production & Hospitality Desk (Configurable)',
        division: 'Campus Operations Team',
        email: 'ops.sarvam@easacollege.example',
      },
    ],
  },

  navigation: [
    { label: 'Home', to: '/' },
    { label: 'About', to: '/about' },
    { label: 'Events', to: '/events' },
    { label: 'Schedule', to: '/schedule' },
    { label: 'Gallery', to: '/gallery' },
    { label: 'Sponsors', to: '/sponsors' },
    { label: 'Contact', to: '/contact' },
  ],

  footerLinks: [
    { label: 'Home', to: '/' },
    { label: 'About SARVAM', to: '/about' },
    { label: 'All Events', to: '/events' },
    { label: 'Festival Schedule', to: '/schedule' },
    { label: 'Gallery', to: '/gallery' },
    { label: 'Registration', to: '/registration' },
    { label: 'Sponsors', to: '/sponsors' },
    { label: 'Rules & Guidelines', to: '/rules' },
    { label: 'Contact Desk', to: '/contact' },
  ],

  sponsors: {
    marqueeItems: [
      { name: 'EASA Cultural Guild', tag: 'Host Collective' },
      { name: 'Title Partner Slot Open', tag: '2027 Tier' },
      { name: 'EASA Autonomous Innovation Cell', tag: 'Tech Track' },
      { name: 'Powered By Slot Open', tag: '2027 Tier' },
      { name: 'EASA Performing Arts Forum', tag: 'Stage Crew' },
      { name: 'Hospitality Partner Slot Open', tag: 'Campus Partner' },
      { name: 'EASA Lens & Media Club', tag: 'Visual Arts' },
      { name: 'Co-Sponsor Slot Open', tag: '2027 Tier' },
    ],
    tiers: [
      {
        tier: 'Title Partner',
        status: 'Open for 2027 Partnership',
        accent: '#7938FF',
        perks: 'Mainstage co-branding, opening keynote presence, arena banners & full digital campaign spotlight.',
        partnerName: null,
      },
      {
        tier: 'Powered By Sponsor',
        status: 'Configurable Partner Slot',
        accent: '#FF287B',
        perks: 'Stage naming rights across Dance & Battle of Bands arenas + participant pass branding.',
        partnerName: null,
      },
      {
        tier: 'Track & Youth Partners',
        status: 'Open for Applications',
        accent: '#D7FF3F',
        perks: 'Dedicated category branding for Gaming, Short Film, Photography & Technical Events.',
        partnerName: null,
      },
      {
        tier: 'Media & Hospitality',
        status: 'Configurable Partner Slot',
        accent: '#FF641E',
        perks: 'Campus experiential booths, video reel credits, and festival hospitality showcase.',
        partnerName: null,
      },
    ],
  },

  contact: {
    collegeFull: 'EASA College of Engineering and Technology (Autonomous)',
    addressLine1: 'NH-47, Palakkad Main Road, Navakkarai',
    addressLine2: 'Coimbatore - 641105, Tamil Nadu, India',
    officialWebsite: 'https://www.easacollege.com/',
    mapQueryUrl: 'https://maps.google.com/?q=EASA+College+of+Engineering+and+Technology+Coimbatore',
    generalEmail: 'sarvam2027@easacollege.example',
    sponsorEmail: 'partners.sarvam@easacollege.example',
    officeHours: 'Mon – Sat · 09:00 AM – 04:30 PM IST (Configurable)',
    coordinators: [
      {
        role: 'Faculty Convener',
        name: 'Convener Desk (Configurable)',
        department: 'Cultural Affairs Committee',
        email: 'convener.sarvam@easacollege.example',
        status: 'Official contact updating soon',
      },
      {
        role: 'Student Cultural Secretary',
        name: 'Student Council Lead (Configurable)',
        department: 'SARVAM 2027 Core Team',
        email: 'council.sarvam@easacollege.example',
        status: 'Official contact updating soon',
      },
      {
        role: 'Hospitality & Registration Desk',
        name: 'Registration Helpdesk',
        department: 'EASA Autonomous Campus',
        email: 'sarvam2027@easacollege.example',
        status: 'Active via online portal',
      },
    ],
    socials: [
      { label: 'Instagram', href: 'https://www.instagram.com/', handle: '@sarvam.easa (Configurable)' },
      { label: 'YouTube', href: 'https://www.youtube.com/', handle: 'EASA Cultural TV' },
      { label: 'LinkedIn', href: 'https://www.linkedin.com/', handle: 'EASA College Official' },
      { label: 'Official Portal', href: 'https://www.easacollege.com/', handle: 'easacollege.com' },
    ],
  },
};
