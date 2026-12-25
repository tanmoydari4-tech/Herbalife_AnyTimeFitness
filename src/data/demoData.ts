import { EventItem, QualificationRule, AnnouncementItem } from '../types';

export const ASSETS = {
  heroSummit: '/src/assets/images/hero_member_summit_1797090685817.jpg',
  eventKolkata: '/src/assets/images/event_leadership_kolkata_1797090684435.jpg',
  eventRetreat: '/src/assets/images/event_wellness_retreat_1797090685825.jpg',
  eventGala: '/src/assets/images/event_supervisor_gala_1797090687215.jpg',
  aboutCommunity: '/src/assets/images/about_community_hub_1797090686884.jpg',
};

export const DEMO_EVENTS: EventItem[] = [
  {
    id: 'demo-evt-kolkata-summit',
    title: 'Eastern Region Leadership & Wellness Summit',
    titleBn: 'পূর্বাঞ্চলীয় নেতৃত্ব ও সুস্থতা সম্মেলন',
    description:
      'A full-day leadership symposium featuring regional mentors, structured business-building workshops, and live recognition sessions for active community members.',
    descriptionBn:
      'আঞ্চলিক মেন্টরদের নিয়ে সারাদিনের নেতৃত্ব সম্মেলন, ব্যবসা উন্নয়নের কর্মশালা এবং সক্রিয় সদস্যদের সম্মাননা অনুষ্ঠান।',
    venue: 'Biswa Bangla Convention Hall, New Town',
    city: 'Kolkata',
    eventDate: '2027-01-18',
    eventTime: '09:30 AM – 05:30 PM',
    bookingDeadline: '2027-01-14',
    imageUrl: ASSETS.eventKolkata,
    basePrice: 850,
    totalSeats: 300,
    bookedSeats: 184,
    isPublished: true,
    isDemo: true,
    createdBy: 'demo-system',
    categories: [
      {
        id: 'cat-general',
        eventId: 'demo-evt-kolkata-summit',
        name: 'General Member Pass',
        description: 'Full auditorium access, event workbook, and herbal refreshment breaks.',
        price: 850,
        capacity: 220,
        bookedCount: 142,
      },
      {
        id: 'cat-vip',
        eventId: 'demo-evt-kolkata-summit',
        name: 'Supervisor Front-Row Pass',
        description: 'Priority front-zone seating, leadership lunch session, and recognition badge.',
        price: 1650,
        capacity: 80,
        bookedCount: 42,
      },
    ],
  },
  {
    id: 'demo-evt-siliguri-workshop',
    title: 'North Bengal Nutrition Coach Workshop',
    titleBn: 'উত্তরবঙ্গ নিউট্রিশন কোচ কর্মশালা',
    description:
      'Interactive hands-on training focused on client follow-up systems, community wellness clubs, and ethical member onboarding practices.',
    descriptionBn:
      'ক্লায়েন্ট ফলো-আপ সিস্টেম, কমিউনিটি ওয়েলনেস ক্লাব এবং সঠিক সদস্য প্রশিক্ষণের ওপর হাতে-কলমে কর্মশালা।',
    venue: 'Mayfair Botanical Pavilion, Sevoke Road',
    city: 'Siliguri',
    eventDate: '2027-02-07',
    eventTime: '10:00 AM – 04:00 PM',
    bookingDeadline: '2027-02-03',
    imageUrl: ASSETS.eventRetreat,
    basePrice: 600,
    totalSeats: 120,
    bookedSeats: 76,
    isPublished: true,
    isDemo: true,
    createdBy: 'demo-system',
    categories: [
      {
        id: 'cat-standard',
        eventId: 'demo-evt-siliguri-workshop',
        name: 'Workshop Delegate',
        description: 'Seminar entry, printed coaching manual, and afternoon tea service.',
        price: 600,
        capacity: 90,
        bookedCount: 61,
      },
      {
        id: 'cat-mentor',
        eventId: 'demo-evt-siliguri-workshop',
        name: 'Club Operator Table',
        description: 'Dedicated mentor roundtable seat plus Q&A review clinic.',
        price: 1100,
        capacity: 30,
        bookedCount: 15,
      },
    ],
  },
  {
    id: 'demo-evt-durgapur-gala',
    title: 'Annual Qualification Recognition Gala',
    titleBn: 'বার্ষিক কোয়ালিফিকেশন সম্মাননা অনুষ্ঠান',
    description:
      'Formal evening celebration honoring newly qualified Supervisors, World Team achievers, and consistent community mentors across West Bengal.',
    descriptionBn:
      'নতুন সুপারভাইজার, ওয়ার্ল্ড টিম এবং ধারাবাহিক মেন্টরদের সম্মাননায় সন্ধ্যার আনুষ্ঠানিক আয়োজন।',
    venue: 'Fortune Park Emerald Ballroom, City Centre',
    city: 'Durgapur',
    eventDate: '2027-02-26',
    eventTime: '06:00 PM – 10:00 PM',
    bookingDeadline: '2027-02-22',
    imageUrl: ASSETS.eventGala,
    basePrice: 1200,
    totalSeats: 180,
    bookedSeats: 119,
    isPublished: true,
    isDemo: true,
    createdBy: 'demo-system',
    categories: [
      {
        id: 'cat-dinner',
        eventId: 'demo-evt-durgapur-gala',
        name: 'Gala Dinner Pass',
        description: 'Banquet table seating, stage recognition program, and curated dinner.',
        price: 1200,
        capacity: 140,
        bookedCount: 95,
      },
      {
        id: 'cat-couple',
        eventId: 'demo-evt-durgapur-gala',
        name: 'Achiever VIP Couple Table',
        description: 'Reserved stage-side seating for two with official portrait photography.',
        price: 2200,
        capacity: 40,
        bookedCount: 24,
      },
    ],
  },
];

export const DEMO_QUALIFICATION_RULES: QualificationRule[] = [
  {
    id: 'rule-senior-consultant',
    levelName: 'Senior Consultant',
    levelNameBn: 'সিনিয়র কনসালটেন্ট',
    rankOrder: 1,
    requiredVolume: 500,
    timeframeLabel: '1–2 Consecutive Months (Reference Guide)',
    requirementsSummary:
      'Admin-entered reference target: accumulate 500 verified volume points within one to two consecutive calendar months. Official eligibility is confirmed solely by authorized records.',
    requirementsSummaryBn:
      'অ্যাডমিন প্রদত্ত রেফারেন্স লক্ষ্য: ১-২ মাসের মধ্যে ৫০০ ভেরিফায়েড ভলিউম পয়েন্ট। আনুষ্ঠানিক যোগ্যতা শুধুমাত্র অনুমোদিত রেকর্ড দ্বারা নিশ্চিত হয়।',
    isDemo: true,
  },
  {
    id: 'rule-success-builder',
    levelName: 'Success Builder',
    levelNameBn: 'সাকসেস বিল্ডার',
    rankOrder: 2,
    requiredVolume: 1000,
    timeframeLabel: 'Single Calendar Month (Reference Guide)',
    requirementsSummary:
      'Admin-entered reference target: 1,000 personally purchased volume points in a single month. Contact your administrator for verified status updates.',
    requirementsSummaryBn:
      'অ্যাডমিন প্রদত্ত রেফারেন্স লক্ষ্য: এক মাসে ১,০০০ ব্যক্তিগত ভলিউম পয়েন্ট। যাচাইকৃত তথ্যের জন্য অ্যাডমিনের সাথে যোগাযোগ করুন।',
    isDemo: true,
  },
  {
    id: 'rule-qualified-producer',
    levelName: 'Qualified Producer',
    levelNameBn: 'কোয়ালিফায়েড প্রডিউসার',
    rankOrder: 3,
    requiredVolume: 2500,
    timeframeLabel: '1–6 Months Accumulation (Reference Guide)',
    requirementsSummary:
      'Admin-entered reference target: 2,500 qualifying volume points tracked across verified monthly statements updated by portal administrators.',
    requirementsSummaryBn:
      'অ্যাডমিন প্রদত্ত রেফারেন্স লক্ষ্য: যাচাইকৃত মাসিক বিবরণী অনুযায়ী ২,৫০০ কোয়ালিফাইং ভলিউম পয়েন্ট।',
    isDemo: true,
  },
  {
    id: 'rule-supervisor',
    levelName: 'Supervisor',
    levelNameBn: 'সুপারভাইজার',
    rankOrder: 4,
    requiredVolume: 4000,
    timeframeLabel: 'Verified Leadership Milestone (Reference Guide)',
    requirementsSummary:
      'Admin-entered reference target: 4,000 verified volume points within the admin-configured qualification window. All official designations require verified administrative sign-off.',
    requirementsSummaryBn:
      'অ্যাডমিন প্রদত্ত রেফারেন্স লক্ষ্য: নির্ধারিত সময়ের মধ্যে ৪,০০০ যাচাইকৃত ভলিউম পয়েন্ট। সকল আনুষ্ঠানিক পদবির জন্য অ্যাডমিন অনুমোদন প্রয়োজন।',
    isDemo: true,
  },
];

export const DEMO_ANNOUNCEMENTS: AnnouncementItem[] = [
  {
    id: 'demo-ann-1',
    title: 'Early Registration Open for Eastern Region Summit',
    titleBn: 'পূর্বাঞ্চলীয় সম্মেলনের অগ্রিম নিবন্ধন শুরু হয়েছে',
    body: 'Members in Kolkata, Howrah, Siliguri, and Durgapur can now book seats and submit UPI payment references directly from the Events tab. Tickets activate immediately after admin payment verification.',
    bodyBn:
      'কলকাতা, হাওড়া, শিলিগুড়ি ও দুর্গাপুরের সদস্যরা এখন ইভেন্ট ট্যাব থেকে সরাসরি আসন বুক করতে এবং ইউপিআই পেমেন্ট রেফারেন্স জমা দিতে পারবেন।',
    priority: 'important',
    isPublished: true,
    isDemo: true,
    createdBy: 'demo-system',
  },
  {
    id: 'demo-ann-2',
    title: 'Monthly Qualification Records Verification Schedule',
    titleBn: 'মাসিক কোয়ালিফিকেশন রেকর্ড যাচাইকরণের সময়সূচী',
    body: 'Portal administrators review and mark monthly Personal Volume and Qualifying Volume records as Verified on the 5th of each month. Please submit any discrepancy via the Help Desk.',
    bodyBn:
      'প্রতি মাসের ৫ তারিখে পোর্টাল অ্যাডমিনরা ব্যক্তিগত ও কোয়ালিফাইং ভলিউম রেকর্ড যাচাই করে আপডেট করেন। কোনো অসঙ্গতি থাকলে হেল্প ডেস্কে টিকিট খুলুন।',
    priority: 'normal',
    isPublished: true,
    isDemo: true,
    createdBy: 'demo-system',
  },
];
