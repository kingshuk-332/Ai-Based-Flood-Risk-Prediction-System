// Dummy data layer — structured to mirror the shape a Flask/FastAPI backend
// would return, so services/api.js can later swap these for real fetch calls
// without touching any component code.

export const RISK_LEVELS = {
  safe: { label: 'Safe', color: '#22C55E', textClass: 'text-risk-safe', bgClass: 'bg-risk-safe' },
  moderate: { label: 'Moderate', color: '#FACC15', textClass: 'text-risk-moderate', bgClass: 'bg-risk-moderate' },
  high: { label: 'High', color: '#F97316', textClass: 'text-risk-high', bgClass: 'bg-risk-high' },
  extreme: { label: 'Extreme', color: '#EF4444', textClass: 'text-risk-extreme', bgClass: 'bg-risk-extreme' },
}

export const districts = [
  { id: 'dhemaji', name: 'Dhemaji', lat: 27.4833, lng: 94.5667, river: 'Brahmaputra', population: 686133, elevation: 102, rainfall: 182, waterLevel: 8.2, risk: 'extreme', floodProbability: 91 },
  { id: 'dibrugarh', name: 'Dibrugarh', lat: 27.4728, lng: 94.9120, river: 'Brahmaputra', population: 1326335, elevation: 108, rainfall: 145, waterLevel: 7.4, risk: 'high', floodProbability: 74 },
  { id: 'lakhimpur', name: 'Lakhimpur', lat: 27.2333, lng: 94.1000, river: 'Subansiri', population: 1042137, elevation: 95, rainfall: 168, waterLevel: 7.9, risk: 'extreme', floodProbability: 88 },
  { id: 'jorhat', name: 'Jorhat', lat: 26.7509, lng: 94.2037, river: 'Brahmaputra', population: 1092256, elevation: 116, rainfall: 98, waterLevel: 5.6, risk: 'moderate', floodProbability: 46 },
  { id: 'sivasagar', name: 'Sivasagar', lat: 26.9850, lng: 94.6367, river: 'Dikhow', population: 1151050, elevation: 104, rainfall: 112, waterLevel: 6.1, risk: 'moderate', floodProbability: 52 },
  { id: 'golaghat', name: 'Golaghat', lat: 26.5147, lng: 93.9647, river: 'Dhansiri', population: 1066888, elevation: 98, rainfall: 88, waterLevel: 4.9, risk: 'safe', floodProbability: 21 },
  { id: 'majuli', name: 'Majuli', lat: 26.9508, lng: 94.1656, river: 'Brahmaputra', population: 167304, elevation: 85, rainfall: 201, waterLevel: 9.1, risk: 'extreme', floodProbability: 95 },
  { id: 'nagaon', name: 'Nagaon', lat: 26.3500, lng: 92.6833, river: 'Kolong', population: 2823768, elevation: 61, rainfall: 132, waterLevel: 6.8, risk: 'high', floodProbability: 69 },
  { id: 'morigaon', name: 'Morigaon', lat: 26.2500, lng: 92.3333, river: 'Brahmaputra', population: 957423, elevation: 58, rainfall: 156, waterLevel: 7.5, risk: 'high', floodProbability: 77 },
  { id: 'kamrup-metro', name: 'Kamrup Metropolitan', lat: 26.1445, lng: 91.7362, river: 'Brahmaputra', population: 1253938, elevation: 55, rainfall: 76, waterLevel: 4.2, risk: 'safe', floodProbability: 18 },
  { id: 'kamrup', name: 'Kamrup', lat: 26.3000, lng: 91.5000, river: 'Brahmaputra', population: 1517542, elevation: 49, rainfall: 92, waterLevel: 5.1, risk: 'moderate', floodProbability: 41 },
  { id: 'barpeta', name: 'Barpeta', lat: 26.3200, lng: 91.0000, river: 'Beki', population: 1693622, elevation: 44, rainfall: 121, waterLevel: 6.4, risk: 'moderate', floodProbability: 55 },
  { id: 'nalbari', name: 'Nalbari', lat: 26.4465, lng: 91.4372, river: 'Pagladiya', population: 771639, elevation: 47, rainfall: 84, waterLevel: 4.6, risk: 'safe', floodProbability: 24 },
  { id: 'bongaigaon', name: 'Bongaigaon', lat: 26.4769, lng: 90.5583, river: 'Aai', population: 738804, elevation: 42, rainfall: 103, waterLevel: 5.4, risk: 'moderate', floodProbability: 44 },
  { id: 'goalpara', name: 'Goalpara', lat: 26.1667, lng: 90.6167, river: 'Brahmaputra', population: 1008183, elevation: 39, rainfall: 138, waterLevel: 6.9, risk: 'high', floodProbability: 71 },
  { id: 'dhubri', name: 'Dhubri', lat: 26.0200, lng: 89.9800, river: 'Brahmaputra', population: 1949258, elevation: 33, rainfall: 178, waterLevel: 8.6, risk: 'extreme', floodProbability: 93 },
  { id: 'cachar', name: 'Cachar', lat: 24.8333, lng: 92.7789, river: 'Barak', population: 1736319, elevation: 28, rainfall: 96, waterLevel: 5.0, risk: 'safe', floodProbability: 22 },
  { id: 'karimganj', name: 'Karimganj', lat: 24.8697, lng: 92.3597, river: 'Kushiyara', population: 1228686, elevation: 22, rainfall: 109, waterLevel: 5.7, risk: 'moderate', floodProbability: 48 },
]

export const overviewStats = {
  districtsMonitored: 33,
  currentAlerts: 12,
  highRiskAreas: 7,
  predictionAccuracy: 94.6,
}

export const topMetrics = {
  currentRainfall: { value: 138, unit: 'mm', trend: [40, 55, 48, 72, 90, 110, 138], status: 'high' },
  riverWaterLevel: { value: 7.4, unit: 'm', trend: [4.1, 4.6, 5.2, 5.9, 6.4, 6.9, 7.4], status: 'high' },
  floodProbability: { value: 78, unit: '%', trend: [22, 30, 41, 52, 61, 70, 78], status: 'extreme' },
  weatherStatus: { value: 'Heavy Rain', unit: '', trend: [1, 2, 2, 3, 3, 4, 4], status: 'moderate' },
}

export const rainfallTrend = [
  { day: 'Mon', rainfall: 42 }, { day: 'Tue', rainfall: 58 }, { day: 'Wed', rainfall: 51 },
  { day: 'Thu', rainfall: 74 }, { day: 'Fri', rainfall: 96 }, { day: 'Sat', rainfall: 118 }, { day: 'Sun', rainfall: 138 },
]

export const riverLevelTrend = [
  { day: 'Mon', level: 4.1 }, { day: 'Tue', level: 4.6 }, { day: 'Wed', level: 5.2 },
  { day: 'Thu', level: 5.9 }, { day: 'Fri', level: 6.4 }, { day: 'Sat', level: 6.9 }, { day: 'Sun', level: 7.4 },
]

export const floodProbabilityTrend = [
  { day: 'Mon', probability: 22 }, { day: 'Tue', probability: 30 }, { day: 'Wed', probability: 41 },
  { day: 'Thu', probability: 52 }, { day: 'Fri', probability: 61 }, { day: 'Sat', probability: 70 }, { day: 'Sun', probability: 78 },
]

export const monthlyFloodHistory = [
  { month: 'Jan', events: 0 }, { month: 'Feb', events: 0 }, { month: 'Mar', events: 1 }, { month: 'Apr', events: 2 },
  { month: 'May', events: 4 }, { month: 'Jun', events: 9 }, { month: 'Jul', events: 14 }, { month: 'Aug', events: 11 },
  { month: 'Sep', events: 6 }, { month: 'Oct', events: 2 }, { month: 'Nov', events: 0 }, { month: 'Dec', events: 0 },
]

export const liveWeather = {
  temperature: 29,
  humidity: 84,
  windSpeed: 18,
  pressure: 1002,
  visibility: 4.2,
  condition: 'Heavy Rain',
}

const now = new Date()
const d = (hoursAgo) => new Date(now.getTime() - hoursAgo * 3600000).toISOString()

export const alerts = [
  { id: 1, district: 'Majuli', level: 'extreme', time: d(2), expectedLevel: '9.4 m', action: 'Immediate evacuation of low-lying char areas advised.' },
  { id: 2, district: 'Dhubri', level: 'extreme', time: d(5), expectedLevel: '8.9 m', action: 'Relocate to nearest flood shelter within 6 hours.' },
  { id: 3, district: 'Dhemaji', level: 'extreme', time: d(12), expectedLevel: '8.6 m', action: 'Embankment breach risk high; avoid riverside routes.' },
  { id: 4, district: 'Morigaon', level: 'high', time: d(24), expectedLevel: '7.7 m', action: 'Move livestock and essentials to higher ground.' },
  { id: 5, district: 'Nagaon', level: 'high', time: d(48), expectedLevel: '7.0 m', action: 'Stay alert; embankment monitoring in progress.' },
  { id: 6, district: 'Sivasagar', level: 'moderate', time: d(72), expectedLevel: '6.2 m', action: 'Keep emergency kit ready; monitor local bulletins.' },
  { id: 7, district: 'Kamrup Metropolitan', level: 'safe', time: d(120), expectedLevel: '4.3 m', action: 'No action required. Conditions stable.' },
]

export const shelters = [
  { name: 'Majuli Higher Secondary Relief Camp', capacity: 800, distanceKm: 2.1 },
  { name: 'Dhubri Govt. College Shelter', capacity: 1200, distanceKm: 3.4 },
  { name: 'Dhemaji Community Hall', capacity: 500, distanceKm: 1.8 },
]

export const hospitals = [
  { name: 'Majuli Civil Hospital', distanceKm: 3.0, contact: '+91-3775-222-101' },
  { name: 'Dhubri District Hospital', distanceKm: 4.6, contact: '+91-3662-231-045' },
  { name: 'Dhemaji Civil Hospital', distanceKm: 2.7, contact: '+91-3750-222-089' },
]

const currentYear = now.getFullYear()

export const historicalFloodEvents = [
  { year: currentYear - 2, month: 'Jul', district: 'Majuli', affectedPopulation: 42000, economicLoss: 18.2 },
  { year: currentYear - 2, month: 'Aug', district: 'Dhubri', affectedPopulation: 61000, economicLoss: 24.6 },
  { year: currentYear - 3, month: 'Jun', district: 'Dhemaji', affectedPopulation: 38000, economicLoss: 15.1 },
  { year: currentYear - 3, month: 'Jul', district: 'Morigaon', affectedPopulation: 29500, economicLoss: 11.4 },
  { year: currentYear - 4, month: 'Jul', district: 'Nagaon', affectedPopulation: 55000, economicLoss: 21.8 },
  { year: currentYear - 4, month: 'Aug', district: 'Barpeta', affectedPopulation: 33000, economicLoss: 13.7 },
  { year: currentYear - 5, month: 'Jun', district: 'Dhubri', affectedPopulation: 47000, economicLoss: 17.9 },
]

export const rainfallComparisonByYear = [
  { year: String(currentYear - 5), rainfall: 2650 }, { year: String(currentYear - 4), rainfall: 2890 }, { year: String(currentYear - 3), rainfall: 2740 },
  { year: String(currentYear - 2), rainfall: 3120 }, { year: String(currentYear - 1), rainfall: 2980 },
]

export const newsFeed = [
  { id: 1, title: 'IMD forecasts heavy rainfall across Upper Assam through the weekend', time: '2h ago' },
  { id: 2, title: 'Brahmaputra crosses danger mark at Nematighat', time: '4h ago' },
  { id: 3, title: 'State disaster response teams deployed to Majuli and Dhubri', time: '7h ago' },
  { id: 4, title: 'Relief camps opened in five districts as water levels rise', time: '10h ago' },
]
