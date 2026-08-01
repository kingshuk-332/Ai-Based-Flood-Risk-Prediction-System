# 🌊 FloodGuard Assam

**AI-Based Flood Risk Prediction & Early Warning System for Assam**

A modern, production-ready disaster management dashboard that predicts flood risk using rainfall analysis, river water level monitoring, and weather forecasting — built for government agencies, district authorities, and the public.

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3-38BDF8?logo=tailwindcss&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)
![FastAPI](https://img.shields.io/badge/FastAPI-backend-009688?logo=fastapi&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.10+-3776AB?logo=python&logoColor=white)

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

- [Node.js](https://nodejs.org/) v18 or later + npm (frontend)
- [Python](https://www.python.org/) 3.10+ (backend + ML — only needed if not using dummy data)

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

These work against the bundled dummy data out of the box. If `VITE_USE_BACKEND=true`, run `python -m backend.seed` first (see [SETUP.md](./SETUP.md)) to create the same accounts in the real database.

You can also create a new account from the Sign In page — new accounts are always created as **Regular Users**; only an existing admin can grant admin access (there's no self-service admin signup).

### Other scripts

```bash
npm run build     # production build → dist/
npm run preview   # preview the production build locally
npm run lint      # run ESLint
```

## 🧩 Full Stack (Frontend + Backend + ML)

This repo ships three parts: the React/Vite frontend (above), a FastAPI backend (`backend/`), and an ML training/serving scaffold (`ml/`). The frontend can run standalone on dummy data, or against the real backend.

**Toggle data source** in `.env`:

```env
VITE_API_BASE_URL=http://127.0.0.1:8000/api
VITE_USE_BACKEND=true      # false = use bundled dummy data (src/data/dummyData.js)
VITE_USE_ML_API=true       # false = mock flood probability instead of calling /predict
```

Full setup for backend + ML lives in **[SETUP.md](./SETUP.md)**. Backend-specific docs (endpoints, seeding, auth) are in **[backend/README.md](./backend/README.md)**. ML training/pipeline docs are in **[ml/README.md](./ml/README.md)**.

Quick reference — backend endpoints consumed by the frontend:

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/login` | Verify credentials, return user + JWT |
| POST | `/api/auth/register` | Create a regular-user account |
| GET | `/api/districts` | All districts with current risk data |
| GET | `/api/districts/:id` | Single district detail |
| GET | `/api/overview` | Top-level stat counts |
| GET | `/api/metrics/top` | Rainfall / river level / probability / weather cards |
| GET | `/api/charts` | Trend data for dashboard charts |
| GET | `/api/weather/live` | Current weather snapshot |
| GET | `/api/alerts` | Active emergency alerts |
| GET | `/api/shelters`, `/api/hospitals` | Nearby facilities |
| GET | `/api/historical/events`, `/api/historical/rainfall` | Historical analysis data |
| POST | `/api/predict` | ML flood risk prediction |

`POST /api/predict` request body:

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

Response shape:

```json
{
  "floodProbability": 78,
  "riskCategory": "high",
  "confidence": 91,
  "recommendation": "Prepare for possible evacuation..."
}
```

> **Note:** until a trained model is present at `FLOOD_MODEL_PATH`, `/api/predict` returns a clearly labelled deterministic mock/fallback score — never presented as a verified forecast. See [ml/README.md](./ml/README.md) for training the experimental baseline model.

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
