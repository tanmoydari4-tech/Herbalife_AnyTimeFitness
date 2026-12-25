import React, { useEffect, useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { getT } from '../i18n/translations';
import { EventItem, QualificationRule } from '../types';
import { ASSETS, DEMO_EVENTS, DEMO_QUALIFICATION_RULES } from '../data/demoData';
import { listPublishedEvents, listQualificationRules } from '../services/firestoreService';
import { LanguageSwitch, ResilientImage } from './CommonUI';
import { ArrowRight, Calendar, MapPin, MessageCircle, Search, ShieldCheck } from 'lucide-react';

interface LandingPageProps {
  onOpenAuth: (mode?: 'login' | 'register' | 'coach') => void;
  onEnterPortal: (initialTab?: string, preselectEventId?: string) => void;
  onEnterAdmin: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenAuth,
  onEnterPortal,
  onEnterAdmin,
}) => {
  const { isAuthenticated, isAdmin, language, setLanguage, settings } = useApp();
  const t = getT(language);

  const [events, setEvents] = useState<EventItem[]>(DEMO_EVENTS);
  const [usingDemoEvents, setUsingDemoEvents] = useState(true);
  const [rules, setRules] = useState<QualificationRule[]>(DEMO_QUALIFICATION_RULES);
  const [cityFilter, setCityFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([listPublishedEvents(), listQualificationRules()])
      .then(([liveEvents, liveRules]) => {
        if (!active) return;
        if (liveEvents.length > 0) {
          setEvents(liveEvents);
          setUsingDemoEvents(false);
        } else {
          setEvents(DEMO_EVENTS);
          setUsingDemoEvents(true);
        }
        if (liveRules.length > 0) {
          setRules(liveRules);
        }
      })
      .catch(() => {
        // Keep demo preview cleanly
      });
    return () => {
      active = false;
    };
  }, []);

  const cities = useMemo(() => {
    const unique = Array.from(new Set(events.map((e) => e.city))).sort();
    return unique;
  }, [events]);

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      const matchesCity = cityFilter === 'all' || ev.city === cityFilter;
      const q = searchTerm.trim().toLowerCase();
      const matchesSearch =
        !q ||
        ev.title.toLowerCase().includes(q) ||
        (ev.titleBn || '').toLowerCase().includes(q) ||
        ev.city.toLowerCase().includes(q) ||
        ev.venue.toLowerCase().includes(q);
      return matchesCity && matchesSearch;
    });
  }, [events, cityFilter, searchTerm]);

  const whatsappHref = `https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
    'Hello Herbalife Connect Support, I need assistance with my member portal account.',
  )}`;

  const benefits = [
    {
      num: '01.',
      title: language === 'bn' ? 'ডিজিটাল ইভেন্ট ও কিউআর টিকিট' : 'Atomic Seat Booking & QR Tickets',
      desc:
        language === 'bn'
          ? 'শহর ও তারিখ অনুযায়ী ইভেন্ট খুঁজুন, আসন নিশ্চিত করুন এবং পেমেন্ট যাচাইয়ের পর পিডিএফ কিউআর টিকিট ডাউনলোড করুন।'
          : 'Browse regional summits by city or date, reserve seats with duplicate-booking protection, and download verifiable PDF QR passes once payment is approved.',
    },
    {
      num: '02.',
      title: language === 'bn' ? 'স্বচ্ছ ইউপিআই পেমেন্ট যাচাইকরণ' : 'Verified UPI & Cash Payment Ledger',
      desc:
        language === 'bn'
          ? 'কিউআর কোড স্ক্যান করে ইউপিআই ট্রানজেকশন আইডি জমা দিন। অ্যাডমিন যাচাই না করা পর্যন্ত কোনো পেমেন্ট সফল দেখানো হয় না।'
          : 'Pay via admin-configured UPI QR code and submit your transaction reference. Payments remain Pending until formally verified by an authorized administrator.',
    },
    {
      num: '03.',
      title: language === 'bn' ? 'কোয়ালিফিকেশন সেন্টার ও অগ্রগতি চার্ট' : 'Transparent Qualification Center',
      desc:
        language === 'bn'
          ? 'মাসিক পার্সোনাল ভলিউম, কোয়ালিফাইং ভলিউম এবং যাচাইকৃত মাইলফলক একটি স্পষ্ট চার্টে দেখুন।'
          : 'Review monthly Personal Volume, Qualifying Volume, and authorized Downline Volume with explicit Admin Verified vs. Manually Entered indicators.',
    },
    {
      num: '04.',
      title: language === 'bn' ? 'সদস্য হেল্প ডেস্ক ও হোয়াটসঅ্যাপ সহায়তা' : 'Structured Help Desk & WhatsApp Support',
      desc:
        language === 'bn'
          ? 'ইভেন্ট, পেমেন্ট, বা ডকুমেন্ট সংক্রান্ত সমস্যার জন্য টিকিট খুলুন, ফাইল যুক্ত করুন এবং সরাসরি উত্তর পান।'
          : 'Submit categorized tickets with supporting documents, track ticket status from Open to Resolved, or reach coordinators directly on WhatsApp.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAF8] text-[#0F2419] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E2EAE4]">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-[#0B3B24] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {settings.platformName || t.brandName}
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A6355]">
            <a href="#about" className="hover:text-[#0B3B24] transition-colors whitespace-nowrap shrink-0">
              {t.nav.about}
            </a>
            <a href="#events" className="hover:text-[#0B3B24] transition-colors whitespace-nowrap shrink-0">
              {t.nav.events}
            </a>
            <a href="#qualification" className="hover:text-[#0B3B24] transition-colors whitespace-nowrap shrink-0">
              {t.nav.qualification}
            </a>
            <a href="#support" className="hover:text-[#0B3B24] transition-colors whitespace-nowrap shrink-0">
              {t.nav.support}
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => (isAdmin ? onEnterAdmin() : onEnterPortal('overview'))}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {isAdmin ? t.nav.adminPanel : t.nav.portal}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {t.nav.signIn}
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section with Utility Language Bar + Asymmetric Split */}
        <section className="max-w-[1280px] mx-auto px-6 pt-8 pb-16 lg:pt-12 lg:pb-20">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-8 border-b border-[#E2EAE4]">
            <p className="text-xs font-medium text-[#4A6355]">
              {t.hero.kicker}
            </p>
            <div className="flex items-center gap-4">
              {isAuthenticated && isAdmin ? (
                <button
                  type="button"
                  onClick={onEnterAdmin}
                  className="text-xs font-semibold text-[#15803D] hover:text-[#0B3B24] underline underline-offset-4 whitespace-nowrap shrink-0"
                >
                  {t.nav.adminPanel}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenAuth('coach')}
                  className="text-xs font-semibold text-[#3D5748] hover:text-[#0B3B24] underline underline-offset-4 whitespace-nowrap shrink-0"
                >
                  {language === 'bn' ? 'কোচ অ্যাডমিন লগইন' : 'Coach Admin Login'}
                </button>
              )}
              <LanguageSwitch language={language} onChange={setLanguage} />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between py-2">
              <div>
                <h1 className="text-[clamp(2.25rem,3.6vw,3.35rem)] font-bold leading-[1.12] tracking-[-0.025em] text-[#0B3B24] mb-6">
                  {t.hero.title}
                </h1>
                <p className="text-base text-[#3D5748] leading-relaxed max-w-[58ch] mb-8">
                  {t.hero.subtitle}
                </p>

                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => (isAuthenticated ? onEnterPortal('overview') : onOpenAuth('register'))}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>{t.hero.ctaPrimary}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <a
                    href="#events"
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#0B3B24] bg-white border border-[#D4E0D8] hover:border-[#0B3B24] rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    {t.hero.ctaSecondary}
                  </a>
                </div>
              </div>

              <div className="mt-10 pt-6 border-t border-[#E2EAE4] flex items-start gap-3 text-xs text-[#4A6355]">
                <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                <p className="leading-relaxed">{t.independentNotice}</p>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[320px] lg:min-h-[420px] rounded-2xl overflow-hidden border border-[#DCE6DF] bg-white">
                <ResilientImage
                  src={ASSETS.heroSummit}
                  alt="Regional leadership and wellness summit hall"
                  className="w-full h-full object-cover"
                  fallbackTitle="Regional Leadership Summit"
                />
              </div>
            </div>
          </div>

          {/* Full-width 4-Column Quantitative Proof Strip */}
          <div className="mt-12 pt-8 border-t border-[#E2EAE4] grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#0B3B24]">
                {events.length}
              </div>
              <div className="text-xs text-[#4A6355] mt-1">{t.hero.statEvents}</div>
            </div>
            <div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#0B3B24]">100%</div>
              <div className="text-xs text-[#4A6355] mt-1">{t.hero.statVerification}</div>
            </div>
            <div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#0B3B24]">7</div>
              <div className="text-xs text-[#4A6355] mt-1">{t.hero.statSupport}</div>
            </div>
            <div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#0B3B24]">EN / বাংলা</div>
              <div className="text-xs text-[#4A6355] mt-1">{t.hero.statBilingual}</div>
            </div>
          </div>
        </section>

        {/* 01 & 02: About the Platform & Member Benefits */}
        <section id="about" className="bg-white border-y border-[#E2EAE4] py-20">
          <div className="max-w-[1280px] mx-auto px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
              <div className="lg:col-span-5">
                <div className="h-full min-h-[300px] rounded-xl overflow-hidden border border-[#E2EAE4]">
                  <ResilientImage
                    src={ASSETS.aboutCommunity}
                    alt="Independent member community lounge"
                    className="w-full h-full object-cover"
                    fallbackTitle="Community Hub"
                  />
                </div>
              </div>
              <div className="lg:col-span-7 flex flex-col justify-center">
                <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-[#0B3B24] mb-4">
                  {t.landing.aboutHeading}
                </h2>
                <p className="text-sm lg:text-base text-[#3D5748] leading-relaxed mb-8 max-w-[65ch]">
                  {t.landing.aboutSub}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-7 pt-6 border-t border-[#E2EAE4]">
                  {benefits.map((item) => (
                    <div key={item.num}>
                      <h3 className="text-sm font-bold text-[#0B3B24] mb-1.5">
                        <span className="font-mono text-[#15803D] mr-1.5">{item.num}</span>
                        {item.title}
                      </h3>
                      <p className="text-sm text-[#4A6355] leading-relaxed">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 03: Upcoming Events */}
        <section id="events" className="max-w-[1280px] mx-auto px-6 py-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-[#0B3B24] mb-2">
                {t.landing.eventsHeading}
              </h2>
              <p className="text-sm text-[#4A6355] max-w-[62ch]">{t.landing.eventsSub}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#5F7A6A] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t.common.search + '...'}
                  className="pl-9 pr-3 py-2 text-sm bg-white border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D] w-48"
                />
              </div>
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                aria-label="Filter by city"
                className="px-3 py-2 text-sm bg-white border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
              >
                <option value="all">{t.common.allCities}</option>
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredEvents.length === 0 ? (
            <div className="bg-white border border-[#E2EAE4] rounded-xl p-12 text-center">
              <p className="text-sm text-[#4A6355]">{t.common.empty}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
              {filteredEvents.map((ev) => {
                const seatsLeft = Math.max(0, ev.totalSeats - ev.bookedSeats);
                const title = language === 'bn' && ev.titleBn ? ev.titleBn : ev.title;
                const desc = language === 'bn' && ev.descriptionBn ? ev.descriptionBn : ev.description;

                return (
                  <article
                    key={ev.id}
                    className="bg-white border border-[#E2EAE4] rounded-xl overflow-hidden flex flex-col justify-between hover:border-[#B6CEBE] transition-colors"
                  >
                    <div>
                      <div className="aspect-[4/3] w-full overflow-hidden bg-[#EAF3EC]">
                        <ResilientImage
                          src={ev.imageUrl}
                          alt={title}
                          className="w-full h-full object-cover"
                          fallbackTitle={ev.city}
                        />
                      </div>
                      <div className="p-6">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A6355] mb-2">
                          <span className="font-medium text-[#15803D]">{ev.city}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{ev.eventDate}</span>
                          {(ev.isDemo || usingDemoEvents) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#B45309] font-medium">
                                {t.landing.demoLabel}
                              </span>
                            </>
                          )}
                        </div>

                        <h3 className="text-lg font-bold text-[#0B3B24] leading-snug mb-2">
                          {title}
                        </h3>
                        <p className="text-sm text-[#4A6355] line-clamp-2 mb-4">{desc}</p>

                        <div className="space-y-1.5 text-xs text-[#3D5748] pt-3 border-t border-[#EDF2EE]">
                          <div className="flex items-center gap-2">
                            <MapPin className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                            <span className="truncate">{ev.venue}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Calendar className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                            <span className="font-mono tabular-nums">{ev.eventTime}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="px-6 py-4 bg-[#FAFDFB] border-t border-[#E2EAE4] flex items-center justify-between gap-4">
                      <div>
                        <div className="text-base font-bold font-mono tabular-nums text-[#0B3B24]">
                          ₹{ev.basePrice.toLocaleString('en-IN')}
                        </div>
                        <div className="text-xs text-[#4A6355] tabular-nums">
                          {seatsLeft > 0 ? `${seatsLeft} ${t.landing.seatsLeft}` : t.landing.soldOut}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          isAuthenticated ? onEnterPortal('events', ev.id) : onOpenAuth('login')
                        }
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        {t.landing.bookNow}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* 04: Qualification Center Reference */}
        <section id="qualification" className="bg-white border-y border-[#E2EAE4] py-20">
          <div className="max-w-[1280px] mx-auto px-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
              <div>
                <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-[#0B3B24] mb-2">
                  {t.landing.qualHeading}
                </h2>
                <p className="text-sm text-[#4A6355] max-w-[66ch]">{t.landing.qualSub}</p>
              </div>
              <button
                type="button"
                onClick={() => (isAuthenticated ? onEnterPortal('qualification') : onOpenAuth('login'))}
                className="px-4 py-2.5 text-sm font-semibold text-[#0B3B24] border border-[#D4E0D8] hover:border-[#0B3B24] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
              >
                {language === 'bn' ? 'আমার কোয়ালিফিকেশন দেখুন' : 'Open Qualification Center'}
              </button>
            </div>

            <div className="overflow-x-auto border border-[#E2EAE4] rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F4F8F5] border-b border-[#E2EAE4] text-xs font-semibold text-[#3D5748]">
                    <th className="py-3.5 px-5">
                      {language === 'bn' ? 'মাইলফলক স্তর' : 'Qualification Milestone'}
                    </th>
                    <th className="py-3.5 px-5 text-right">
                      {language === 'bn' ? 'রেফারেন্স ভলিউম' : 'Reference Target (VP)'}
                    </th>
                    <th className="py-3.5 px-5">
                      {language === 'bn' ? 'সময়সীমা' : 'Window'}
                    </th>
                    <th className="py-3.5 px-5">
                      {language === 'bn' ? 'অ্যাডমিন নির্দেশিকা' : 'Admin Reference Notes'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2EE] text-sm">
                  {rules.map((rule) => (
                    <tr key={rule.id} className="hover:bg-[#FAFDFB] transition-colors">
                      <td className="py-4 px-5 font-semibold text-[#0B3B24] whitespace-nowrap">
                        {language === 'bn' && rule.levelNameBn ? rule.levelNameBn : rule.levelName}
                        {rule.isDemo && (
                          <span className="ml-2 text-xs font-normal text-[#B45309]">
                            · {t.landing.demoLabel}
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-5 text-right font-mono tabular-nums font-semibold text-[#15803D] whitespace-nowrap">
                        {rule.requiredVolume.toLocaleString('en-IN')} VP
                      </td>
                      <td className="py-4 px-5 text-xs text-[#4A6355] whitespace-nowrap">
                        {rule.timeframeLabel}
                      </td>
                      <td className="py-4 px-5 text-xs text-[#4A6355] max-w-md leading-relaxed">
                        {language === 'bn' && rule.requirementsSummaryBn
                          ? rule.requirementsSummaryBn
                          : rule.requirementsSummary}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 05: Help & Support */}
        <section id="support" className="max-w-[1280px] mx-auto px-6 py-20">
          <div className="bg-[#0B3B24] text-white rounded-2xl p-8 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8">
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight mb-3">
                {t.landing.supportHeading}
              </h2>
              <p className="text-sm lg:text-base text-white/80 leading-relaxed max-w-[62ch] mb-4">
                {t.landing.supportSub}
              </p>
              <div className="flex flex-wrap items-center gap-3 text-xs text-white/75 font-mono">
                <span>{settings.supportEmail}</span>
                <span aria-hidden="true">·</span>
                <span>{settings.supportHours}</span>
              </div>
            </div>
            <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3">
              <button
                type="button"
                onClick={() => (isAuthenticated ? onEnterPortal('helpdesk') : onOpenAuth('login'))}
                className="w-full px-5 py-3 text-sm font-semibold text-[#0B3B24] bg-white hover:bg-[#EAF3EC] rounded-lg transition-colors whitespace-nowrap"
              >
                {t.landing.openSupport}
              </button>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#199447] rounded-lg transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t.landing.whatsappSupport}</span>
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Corporate Footer */}
      <footer className="bg-white border-t border-[#E2EAE4]">
        <div className="max-w-[1280px] mx-auto px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <div
              className="text-base font-bold text-[#0B3B24] mb-1"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {settings.platformName || t.brandName}
            </div>
            <p className="text-xs text-[#4A6355] max-w-xl leading-relaxed">
              {t.independentNotice}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-[#4A6355]">
            <a href="#about" className="hover:text-[#0B3B24]">
              {t.nav.about}
            </a>
            <a href="#events" className="hover:text-[#0B3B24]">
              {t.nav.events}
            </a>
            <a href="#qualification" className="hover:text-[#0B3B24]">
              {t.nav.qualification}
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth('coach')}
              className="font-medium text-[#3D5748] hover:text-[#0B3B24]"
            >
              {language === 'bn' ? 'কোচ অ্যাডমিন' : 'Coach Admin'}
            </button>
            <button
              type="button"
              onClick={() => (isAuthenticated ? onEnterPortal('overview') : onOpenAuth('login'))}
              className="font-semibold text-[#15803D] hover:text-[#0B3B24]"
            >
              {isAuthenticated ? t.nav.portal : t.nav.signIn}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
