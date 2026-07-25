# 🌊 FloodGuard Assam

**AI-Based Flood Risk Prediction & Early Warning System for Assam**

A modern, production-ready disaster management dashboard that predicts flood risk using rainfall analysis, river water level monitoring, and weather forecasting — built for government agencies, district authorities, and the public.

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3-38BDF8?logo=tailwindcss&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

---

## ✨ Features

- **Live Dashboard** — real-time rainfall, river water level, flood probability, and weather status cards with mini trend charts
- **Interactive Flood Map** — all Assam districts plotted on a Leaflet map, color-coded Safe → Moderate → High → Extreme, with hover tooltips and click-through details
- **AI Prediction Panel** — adjustable sliders (rainfall, river level, humidity, temperature, soil moisture, forecast rainfall) that return a flood probability, risk category, confidence score, and AI recommendation
- **District Details** — population, elevation, river, historical flood events, nearby shelters and hospitals, risk trend graph
- **Historical Analysis** — filterable charts for flood frequency, rainfall comparison, affected population, economic loss, and a flood timeline
- **Authentication** — sign in, create an account, and log out, with two roles: **Admin** (full access, including Settings and Reports) and **Regular User** (monitoring/prediction access only). Sessions persist in `localStorage`.
- **Live-feeling data** — rainfall, river levels, flood probability, and the map's district readings drift slightly every 15s, and new emergency alerts occasionally arrive with a toast notification, instead of the dashboard looking frozen on one static snapshot
- **Emergency Alerts** — grouped by severity with share, PDF download, and notify actions
- **Reports** — PDF/Excel export, print, and share actions
- **Settings** — theme, notifications, language, prediction threshold, account
- **Dark mode**, responsive layout (mobile/tablet/desktop), glassmorphism UI, and smooth Framer Motion animations throughout

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Framework | React 18 + Vite |
| Styling | Tailwind CSS, `tailwindcss-animate` |
| Routing | React Router v6 |
| Maps | React Leaflet |
| Charts | Recharts |
| Animation | Framer Motion |
| Icons | Lucide React |
| HTTP client | Axios |

## 📸 Screenshots

> Add screenshots or a screen recording of the Landing, Dashboard, Flood Map, and Prediction pages here after your first `npm run dev`.

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or later
- npm (bundled with Node.js)

### Installation

```bash
git clone https://github.com/<your-username>/flood-guard-assam.git
cd flood-guard-assam
npm install
npm run dev
```

The app runs at **http://localhost:5173**.

### Demo login credentials

| Role | Username | Password | Access |
|---|---|---|---|
| Admin | `admin` | `admin123` | Everything, including Reports and Settings |
| Regular User | `user` | `user123` | Dashboard, Flood Map, Predictions, Historical Data, Alerts |

You can also create a new account from the Sign In page — new accounts are always created as **Regular Users**; only an existing admin can grant admin access (there's no self-service admin signup).

### Other scripts

```bash
npm run build     # production build → dist/
npm run preview   # preview the production build locally
npm run lint      # run ESLint
```

## 🔌 Connecting a Real Backend

The app currently runs entirely on dummy data so the UI works out of the box. Every data call lives behind a single service layer, so swapping in a real backend doesn't touch any component code.

1. Copy the example environment file and point it at your API:

   ```bash
   cp .env.example .env
   ```

   ```env
   VITE_API_BASE_URL=http://localhost:8000/api
   ```

2. Open `src/services/api.js` and set:

   ```js
   const USE_DUMMY_DATA = false
   ```

3. Implement matching endpoints on your Flask/FastAPI backend, e.g.:

   | Method | Endpoint | Purpose |
   |---|---|---|
   | POST | `/auth/login` | Verify credentials, return user + token |
   | POST | `/auth/register` | Create a regular-user account |
   | GET | `/districts` | List of all districts with current risk data |
   | GET | `/districts/:id` | Single district detail |
   | GET | `/overview` | Top-level stat counts |
   | GET | `/metrics/top` | Rainfall / river level / probability / weather cards |
   | GET | `/charts` | Trend data for dashboard charts |
   | GET | `/weather/live` | Current weather snapshot |
   | GET | `/alerts` | Active emergency alerts |
   | GET | `/shelters`, `/hospitals` | Nearby facilities |
   | GET | `/historical/events`, `/historical/rainfall` | Historical analysis data |
   | POST | `/predict` | ML flood risk prediction |

   The `/predict` payload matches the Prediction Panel form:

   ```json
   {
     "district": "majuli",
     "rainfall": 120,
     "riverLevel": 6.5,
     "humidity": 80,
     "temperature": 28,
     "soilMoisture": 65,
     "forecastRainfall": 90
   }
   ```

   and expects a response shaped like:

   ```json
   {
     "floodProbability": 78,
     "riskCategory": "high",
     "confidence": 91,
     "recommendation": "Prepare for possible evacuation..."
   }
   ```

## 📁 Project Structure

```
flood-guard-assam/
├── public/
│   └── favicon.svg
├── src/
│   ├── components/
│   │   ├── auth/         # ProtectedRoute, AdminRoute — route guards
│   │   ├── common/       # GlassCard, StatCard, RiskBadge, Modal, Toast, Pagination, ...
│   │   ├── dashboard/    # TopCards, AssamMap, ChartsSection, WeatherSection, PredictionPanel
│   │   └── layout/       # Navbar, Sidebar, Footer, AppLayout
│   ├── context/
│   │   ├── AuthContext.jsx      # login / register / logout, session persistence
│   │   └── LiveDataContext.jsx  # periodic simulated sensor + alert updates
│   ├── data/
│   │   ├── dummyData.js  # Single source of truth for placeholder data
│   │   └── users.js      # Seed admin + regular user accounts
│   ├── hooks/
│   │   └── useCountUp.js # Animated counter hook
│   ├── pages/            # One file per route (incl. Login.jsx, Signup.jsx)
│   ├── services/
│   │   └── api.js        # Axios client + dummy/live data switch
│   ├── App.jsx            # Route definitions
│   ├── main.jsx           # App entry point
│   └── index.css
├── index.html
├── tailwind.config.js
├── vite.config.js
└── package.json
```

## 🗺️ Pages / Routes

| Route | Page |
|---|---|
| `/` | Landing |
| `/login` | Sign in |
| `/signup` | Create account |
| `/dashboard` | Dashboard |
| `/flood-map` | Flood Map |
| `/predictions` | AI Prediction |
| `/district/:id` | District Details |
| `/historical-data` | Historical Analysis |
| `/alerts` | Emergency Alerts |
| `/reports` | Reports |
| `/settings` | Settings |
| `/about` | About |
| `/contact` | Contact |

## 🎨 Design Tokens

| Token | Value |
|---|---|
| Primary Blue | `#2563EB` |
| Secondary Blue | `#3B82F6` |
| Light Blue | `#DBEAFE` |
| Safe | `#22C55E` |
| Moderate | `#FACC15` |
| High | `#F97316` |
| Extreme | `#EF4444` |
| Background | `#F8FAFC` |
| Font | Poppins |
| Corner radius | 16px |

## 🤝 Contributing

Contributions are welcome. Please open an issue to discuss significant changes before submitting a pull request.

1. Fork the repo
2. Create a feature branch (`git checkout -b feature/my-feature`)
3. Commit your changes
4. Push and open a PR

## 📄 License

MIT — free to use for academic, research, and government disaster-management purposes.

## 👥 Team

Developed by **Team FloodGuard** as an AI-based flood risk prediction and early warning system for Assam.
