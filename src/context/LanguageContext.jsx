import { createContext, useContext, useEffect, useState } from 'react'

const STORAGE_KEY = 'floodpred_language'
const LEGACY_STORAGE_KEY = 'floodguard_language'

// Real translations for the core, app-wide UI chrome (nav, sidebar, common
// buttons/labels). Page body content stays in English for now — translating
// every page's full text is a much larger effort; this covers what a user
// sees on every screen regardless of which page they're on.
export const LANGUAGES = ['English', 'Assamese', 'Hindi', 'Bengali']

const DICTIONARY = {
  // Sidebar
  dashboard: { English: 'Dashboard', Assamese: 'ডেশ্ববোর্ড', Hindi: 'डैशबोर्ड', Bengali: 'ড্যাশবোর্ড' },
  prediction: { English: 'Prediction', Assamese: 'পূৰ্বানুমান', Hindi: 'भविष्यवाणी', Bengali: 'পূর্বাভাস' },
  districts: { English: 'Districts', Assamese: 'জিলা', Hindi: 'जिले', Bengali: 'জেলা' },
  weather: { English: 'Weather', Assamese: 'বতৰ', Hindi: 'मौसम', Bengali: 'আবহাওয়া' },
  riverLevels: { English: 'River Levels', Assamese: 'নদীৰ পানীৰ স্তৰ', Hindi: 'नदी जल स्तर', Bengali: 'নদীর জলস্তর' },
  historicalAnalytics: { English: 'Historical & Analytics', Assamese: 'ঐতিহাসিক আৰু বিশ্লেষণ', Hindi: 'ऐतिहासिक और विश्लेषण', Bengali: 'ঐতিহাসিক ও বিশ্লেষণ' },
  reports: { English: 'Reports', Assamese: 'প্ৰতিবেদন', Hindi: 'रिपोर्ट', Bengali: 'প্রতিবেদন' },
  settings: { English: 'Settings', Assamese: 'ছেটিংছ', Hindi: 'सेटिंग्स', Bengali: 'সেটিংস' },
  adminPanel: { English: 'Admin Panel', Assamese: 'প্ৰশাসক পেনেল', Hindi: 'एडमिन पैनल', Bengali: 'অ্যাডমিন প্যানেল' },
  logout: { English: 'Logout', Assamese: 'লগ আউট', Hindi: 'लॉग आउट', Bengali: 'লগ আউট' },

  // Common buttons / labels
  save: { English: 'Save Settings', Assamese: 'ছেটিংছ ছেভ কৰক', Hindi: 'सेटिंग्स सहेजें', Bengali: 'সেটিংস সংরক্ষণ করুন' },
  theme: { English: 'Theme', Assamese: 'থীম', Hindi: 'थीम', Bengali: 'থিম' },
  notifications: { English: 'Notifications', Assamese: 'জাননী', Hindi: 'सूचनाएं', Bengali: 'বিজ্ঞপ্তি' },
  language: { English: 'Language', Assamese: 'ভাষা', Hindi: 'भाषा', Bengali: 'ভাষা' },
  account: { English: 'Account Settings', Assamese: 'একাউণ্ট ছেটিংছ', Hindi: 'खाता सेटिंग्स', Bengali: 'অ্যাকাউন্ট সেটিংস' },
  signIn: { English: 'Sign In', Assamese: 'ছাইন ইন', Hindi: 'साइन इन', Bengali: 'সাইন ইন' },
  createAccount: { English: 'Create Account', Assamese: 'একাউণ্ট সৃষ্টি কৰক', Hindi: 'खाता बनाएं', Bengali: 'অ্যাকাউন্ট তৈরি করুন' },

  // Page headings & subtitles
  reportsTitle: { English: 'Reports', Assamese: 'প্ৰতিবেদন', Hindi: 'रिपोर्ट', Bengali: 'প্রতিবেদন' },
  reportsSubtitle: {
    English: 'Generate and export flood risk reports for districts across Assam.',
    Assamese: 'অসমৰ জিলাসমূহৰ বাবে বান বিপদৰ প্ৰতিবেদন সৃষ্টি আৰু ৰপ্তানি কৰক।',
    Hindi: 'असम के जिलों के लिए बाढ़ जोखिम रिपोर्ट बनाएं और निर्यात करें।',
    Bengali: 'আসামের জেলাগুলির জন্য বন্যা ঝুঁকি প্রতিবেদন তৈরি ও রপ্তানি করুন।',
  },
  alertsTitle: { English: 'Emergency Alerts', Assamese: 'জৰুৰীকালীন সতৰ্কবাণী', Hindi: 'आपातकालीन अलर्ट', Bengali: 'জরুরি সতর্কতা' },
  alertsSubtitle: {
    English: 'Live flood alerts issued for districts across Assam.',
    Assamese: 'অসমৰ জিলাসমূহৰ বাবে জাৰি কৰা প্ৰত্যক্ষ বান সতৰ্কবাণী।',
    Hindi: 'असम के जिलों के लिए जारी लाइव बाढ़ अलर्ट।',
    Bengali: 'আসামের জেলাগুলির জন্য জারি করা লাইভ বন্যা সতর্কতা।',
  },
  predictionsTitle: { English: 'AI Flood Prediction', Assamese: 'AI বান পূৰ্বানুমান', Hindi: 'AI बाढ़ भविष्यवाणी', Bengali: 'AI বন্যা পূর্বাভাস' },
  predictionsSubtitle: {
    English: 'Adjust the environmental parameters and run the ML model to estimate flood risk.',
    Assamese: 'পৰিৱেশগত পেৰামিটাৰসমূহ সলনি কৰক আৰু বান বিপদ অনুমান কৰিবলৈ ML মডেল চলাওক।',
    Hindi: 'पर्यावरणीय पैरामीटर समायोजित करें और बाढ़ जोखिम का अनुमान लगाने के लिए ML मॉडल चलाएं।',
    Bengali: 'পরিবেশগত প্যারামিটার সামঞ্জস্য করুন এবং বন্যা ঝুঁকি অনুমান করতে ML মডেল চালান।',
  },
  floodMapTitle: { English: 'Interactive Flood Risk Map', Assamese: 'ইণ্টাৰেক্টিভ বান বিপদ মানচিত্ৰ', Hindi: 'इंटरैक्टिव बाढ़ जोखिम मानचित्र', Bengali: 'ইন্টারেক্টিভ বন্যা ঝুঁকি মানচিত্র' },
  floodMapSubtitle: {
    English: 'Hover a district for a quick summary, click for full details.',
    Assamese: 'দ্ৰুত সাৰাংশৰ বাবে এখন জিলাত হ\u09cd\u200cৱাৰ কৰক, সম্পূৰ্ণ বিৱৰণৰ বাবে ক্লিক কৰক।',
    Hindi: 'त्वरित सारांश के लिए किसी जिले पर होवर करें, पूर्ण विवरण के लिए क्लिक करें।',
    Bengali: 'দ্রুত সারাংশের জন্য একটি জেলার উপর হোভার করুন, সম্পূর্ণ বিবরণের জন্য ক্লিক করুন।',
  },
  historicalTitle: { English: 'Historical Flood Analysis', Assamese: 'ঐতিহাসিক বান বিশ্লেষণ', Hindi: 'ऐतिहासिक बाढ़ विश्लेषण', Bengali: 'ঐতিহাসিক বন্যা বিশ্লেষণ' },
  historicalSubtitle: {
    English: 'Explore past flood events, rainfall patterns, and economic impact.',
    Assamese: 'অতীতৰ বান ঘটনা, বৰষুণৰ আৰ্হি, আৰু অৰ্থনৈতিক প্ৰভাৱ অন্বেষণ কৰক।',
    Hindi: 'पिछली बाढ़ की घटनाओं, वर्षा पैटर्न और आर्थिक प्रभाव का अन्वेषण करें।',
    Bengali: 'অতীতের বন্যার ঘটনা, বৃষ্টিপাতের ধরণ এবং অর্থনৈতিক প্রভাব অন্বেষণ করুন।',
  },
  adminPanelTitle: { English: 'Admin Panel', Assamese: 'প্ৰশাসক পেনেল', Hindi: 'एडमिन पैनल', Bengali: 'অ্যাডমিন প্যানেল' },
  adminPanelSubtitle: {
    English: 'System administration — only admin accounts can see or reach this page.',
    Assamese: 'ছিষ্টেম প্ৰশাসন — কেৱল প্ৰশাসক একাউণ্টেহে এই পৃষ্ঠা চাব বা পাব পাৰে।',
    Hindi: 'सिस्टम प्रशासन — केवल एडमिन खाते ही यह पेज देख या एक्सेस कर सकते हैं।',
    Bengali: 'সিস্টেম প্রশাসন — শুধুমাত্র অ্যাডমিন অ্যাকাউন্ট এই পৃষ্ঠা দেখতে বা অ্যাক্সেস করতে পারে।',
  },
  dashboardCitizenTitle: { English: 'Disaster Management Dashboard', Assamese: 'দুৰ্যোগ ব্যৱস্থাপনা ডেশ্ববোর্ড', Hindi: 'आपदा प्रबंधन डैशबोर्ड', Bengali: 'দুর্যোগ ব্যবস্থাপনা ড্যাশবোর্ড' },
  dashboardCitizenSubtitle: {
    English: 'Real-time flood monitoring across Assam · Updated just now',
    Assamese: 'অসমজুৰি প্ৰকৃত-সময়ৰ বান নিৰীক্ষণ · এইমাত্ৰ আপডেট কৰা হৈছে',
    Hindi: 'असम भर में वास्तविक समय बाढ़ निगरानी · अभी अपडेट किया गया',
    Bengali: 'আসাম জুড়ে রিয়েল-টাইম বন্যা পর্যবেক্ষণ · এইমাত্র আপডেট করা হয়েছে',
  },
  dashboardAdminTitle: { English: 'Admin Control Dashboard', Assamese: 'প্ৰশাসক নিয়ন্ত্ৰণ ডেশ্ববোর্ড', Hindi: 'एडमिन नियंत्रण डैशबोर्ड', Bengali: 'অ্যাডমিন নিয়ন্ত্রণ ড্যাশবোর্ড' },
  dashboardAdminSubtitle: {
    English: 'System-wide monitoring, model status, and user oversight · Updated just now',
    Assamese: 'ছিষ্টেম-ব্যাপী নিৰীক্ষণ, মডেল স্থিতি, আৰু ব্যৱহাৰকাৰী তত্ত্বাৱধান · এইমাত্ৰ আপডেট কৰা হৈছে',
    Hindi: 'सिस्टम-व्यापी निगरानी, ​​मॉडल स्थिति और उपयोगकर्ता निरीक्षण · अभी अपडेट किया गया',
    Bengali: 'সিস্টেম-ব্যাপী পর্যবেক্ষণ, মডেল অবস্থা এবং ব্যবহারকারী তদারকি · এইমাত্র আপডেট করা হয়েছে',
  },

  // Page body text (previously English-only)
  districtsNeedingAttention: {
    English: 'Districts needing attention', Assamese: 'মনোযোগৰ প্ৰয়োজন থকা জিলাসমূহ',
    Hindi: 'ध्यान देने योग्य जिले', Bengali: 'মনোযোগ প্রয়োজন এমন জেলাসমূহ',
  },
  highestFloodProbability: {
    English: 'Highest flood probability right now', Assamese: 'এতিয়া আটাইতকৈ বেছি বান সম্ভাৱনা',
    Hindi: 'अभी सबसे अधिक बाढ़ संभावना', Bengali: 'এই মুহূর্তে সর্বোচ্চ বন্যার সম্ভাবনা',
  },
  historicalFloodEvents: {
    English: 'Historical Flood Events', Assamese: 'ঐতিহাসিক বান ঘটনাসমূহ',
    Hindi: 'ऐतिहासिक बाढ़ घटनाएं', Bengali: 'ঐতিহাসিক বন্যার ঘটনা',
  },
  noRecentFloodEvents: {
    English: 'No major flood events recorded recently.', Assamese: 'শেহতীয়াকৈ কোনো বৃহৎ বান ঘটনা লিপিবদ্ধ হোৱা নাই।',
    Hindi: 'हाल ही में कोई बड़ी बाढ़ की घटना दर्ज नहीं हुई है।', Bengali: 'সম্প্রতি কোনো বড় বন্যার ঘটনা নথিভুক্ত হয়নি।',
  },
  noDistrictsMatchFilters: {
    English: 'No districts match your filters.', Assamese: 'আপোনাৰ ফিল্টাৰৰ সৈতে কোনো জিলা মিল নাখায়।',
    Hindi: 'आपके फ़िल्टर से कोई जिला मेल नहीं खाता।', Bengali: 'আপনার ফিল্টারের সাথে কোনো জেলা মেলে না।',
  },
  floodFrequencyByMonth: {
    English: 'Flood Frequency by Month', Assamese: 'মাহ অনুসৰি বান সংঘটনৰ হাৰ',
    Hindi: 'माह के अनुसार बाढ़ की आवृत्ति', Bengali: 'মাস অনুযায়ী বন্যার ফ্রিকোয়েন্সি',
  },
  affectedPopulationByEvent: {
    English: 'Affected Population by Event', Assamese: 'ঘটনা অনুসৰি প্ৰভাৱিত জনসংখ্যা',
    Hindi: 'घटना के अनुसार प्रभावित जनसंख्या', Bengali: 'ঘটনা অনুযায়ী ক্ষতিগ্রস্ত জনসংখ্যা',
  },
  noEventsMatchFilters: {
    English: 'No events match the selected filters.', Assamese: 'নিৰ্বাচিত ফিল্টাৰৰ সৈতে কোনো ঘটনা মিল নাখায়।',
    Hindi: 'चयनित फ़िल्टर से कोई घटना मेल नहीं खाती।', Bengali: 'নির্বাচিত ফিল্টারের সাথে কোনো ঘটনা মেলে না।',
  },
  signInSubtitle: {
    English: 'Sign in to AI Based Flood Risk Prediction System', Assamese: 'AI ভিত্তিক বান বিপদ পূৰ্বানুমান ছিষ্টেমত ছাইন ইন কৰক',
    Hindi: 'AI आधारित बाढ़ जोखिम भविष्यवाणी प्रणाली में साइन इन करें', Bengali: 'AI-ভিত্তিক বন্যা ঝুঁকি পূর্বাভাস সিস্টেমে সাইন ইন করুন',
  },
  newAccountsAreStandardUsers: {
    English: 'New accounts are registered as standard users', Assamese: 'নতুন একাউণ্টসমূহ প্ৰামাণিক ব্যৱহাৰকাৰী হিচাপে পঞ্জীয়ন কৰা হয়',
    Hindi: 'नए खाते मानक उपयोगकर्ता के रूप में पंजीकृत होते हैं', Bengali: 'নতুন অ্যাকাউন্ট স্ট্যান্ডার্ড ব্যবহারকারী হিসেবে নিবন্ধিত হয়',
  },
  chooseNewPassword: {
    English: 'Choose a new password for your account.', Assamese: 'আপোনাৰ একাউণ্টৰ বাবে এটা নতুন পাছৱৰ্ড বাছক।',
    Hindi: 'अपने खाते के लिए एक नया पासवर्ड चुनें।', Bengali: 'আপনার অ্যাকাউন্টের জন্য একটি নতুন পাসওয়ার্ড বেছে নিন।',
  },
  passwordUpdated: {
    English: 'Your password has been updated.', Assamese: 'আপোনাৰ পাছৱৰ্ড আপডেট কৰা হৈছে।',
    Hindi: 'आपका पासवर्ड अपडेट कर दिया गया है।', Bengali: 'আপনার পাসওয়ার্ড আপডেট করা হয়েছে।',
  },
  manageDashboardPreferences: {
    English: 'Manage your dashboard preferences and account.', Assamese: 'আপোনাৰ ডেশ্ববোর্ড পছন্দ আৰু একাউণ্ট পৰিচালনা কৰক।',
    Hindi: 'अपनी डैशबोर्ड प्राथमिकताएं और खाता प्रबंधित करें।', Bengali: 'আপনার ড্যাশবোর্ড পছন্দ এবং অ্যাকাউন্ট পরিচালনা করুন।',
  },
  preferDarkInterface: {
    English: 'Prefer dark interface', Assamese: 'গাঢ় ইণ্টাৰফেছ পছন্দ কৰক',
    Hindi: 'डार्क इंटरफ़ेस पसंद करें', Bengali: 'ডার্ক ইন্টারফেস পছন্দ করুন',
  },
}

export function t(key, language) {
  return DICTIONARY[key]?.[language] || DICTIONARY[key]?.English || key
}

const LanguageContext = createContext(null)

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => {
    const current = localStorage.getItem(STORAGE_KEY)
    if (current) return current
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY)
    if (legacy) {
      localStorage.setItem(STORAGE_KEY, legacy)
      localStorage.removeItem(LEGACY_STORAGE_KEY)
      return legacy
    }
    return 'English'
  })

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, language)
  }, [language])

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t: (key) => t(key, language) }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage must be used within a LanguageProvider')
  return ctx
}
