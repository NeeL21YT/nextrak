<p align="center">
  <img src="app/icon.png" alt="Nextrak logo" width="112" height="112">
</p>

<h1 align="center">Nextrak</h1>

<p align="center"><strong>Missed your train? Here's how you can still get there.</strong></p>

<p align="center">
  Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · English and 22 Indian languages
</p>

Nextrak tells you whether you can still catch your train, and if not, which trains or roads will get you to your destination.

## The story

**7 AM, without you.**

You're home in Udalguri. Your exam in Guwahati is **tomorrow**, so you have to get there **today**.

The alarm rang at 6. You remember thinking, "Five more minutes."

You open your eyes. The room is far too bright. Your phone says **9:00 AM**.

The 15816 Intercity to Guwahati left at **7:00**.

From the kitchen, Ma asks, "Weren't you supposed to be gone?" Your admit card is on the table, your bag is half packed, and waiting for tomorrow is not an option.

You open **Nextrak**.

*From Udalguri. To Guwahati. Train 15816.*

It doesn't sugarcoat it: **MISSED**. But it doesn't stop there. It shows the trains you can still catch, where to change, and how long the road takes. You pick a plan that gets you there today, and send it to the friend waiting in Guwahati:

*"Missed it. Still reaching tonight."*

The day isn't over. It just needs a new route.

## Features

- **Tell us what happened:** type or speak in your own language, and AI (Google Gemini, with Groq as backup) fills in the trip for you to check.
- **A clear verdict** on your train: Safe, Tight or Missed.
- **Backup routes:** direct trains, one change at a junction, road then train, or road all the way.
- **Running-late slider** that shows what a delay costs you.
- **Leave-by countdown**, with your drive to the station counted if you allow location.
- **Ticket prices** by class.
- **Share** your new plan as a ticket picture or text, or add it to your calendar.
- **Quick start:** nearest station, train search by name, recent trips.
- **Railway helpline 139** one tap away.
- **English and all 22 official Indian languages**, chosen with the globe button.
- **12 or 24-hour time, light or dark mode**, and a layout made for phones.

## Languages

| | | |
|---|---|---|
| Assamese · অসমীয়া | Bengali · বাংলা | Bodo · बड़ो |
| Dogri · डोगरी | Gujarati · ગુજરાતી | Hindi · हिन्दी |
| Kannada · ಕನ್ನಡ | Kashmiri · کٲشُر | Konkani · कोंकणी |
| Maithili · मैथिली | Malayalam · മലയാളം | Manipuri · ꯃꯩꯇꯩꯂꯣꯟ |
| Marathi · मराठी | Nepali · नेपाली | Odia · ଓଡ଼ିଆ |
| Punjabi · ਪੰਜਾਬੀ | Sanskrit · संस्कृतम् | Santali · ᱥᱟᱱᱛᱟᱲᱤ |
| Sindhi · सिन्धी | Tamil · தமிழ் | Telugu · తెలుగు |
| Urdu · اردو | English | |

Station and train names stay in English.

## How to use it

In a hurry? Say or type what happened in **Tell us what happened**, check what it filled in, and tap **Find my options**. Or fill in the form:

1. **Choose your stations.** Type a name or code in **From** and **To**, or tap **Use my nearest station**.
2. **Add your train (optional).** Search by name, number or the town it starts from.
3. **Say when you can reach the station.** Pick the date and time (India time). To work it out from where you are, tap **How far am I from …?**
4. **Tap Find my options.**

New here? Tap **Try the demo** to fill in a sample trip from Udalguri to Guwahati.

### Reading your results

| Label | Time to spare |
|---|---|
| **Safe** | 45 minutes or more |
| **Tight** | 15 to 44 minutes |
| **Missed** | Under 15 minutes, or the train has gone |

Check your train on [NTES](https://enquiry.indianrail.gov.in/mntes/), the National Train Enquiry System, before you travel. The bottom of every result shows where its times came from and when they were last updated. Road times do not include traffic or finding a ride.

## Technical details

### Stack

| Layer | Used |
|---|---|
| Framework | Next.js 16 (App Router, Cache Components, Turbopack) |
| UI | React 19, Tailwind CSS 4, Barlow Condensed and Noto Sans |
| Language | TypeScript |
| Tests and checks | Vitest, ESLint, `tsc` |
| Storage | No database. Settings and recent trips stay in the browser. |

### Architecture

```mermaid
flowchart LR
  UI["Browser: search form and results"] --> API["Next.js route handlers"]
  API --> RR["RailRadar: schedules and live delays"]
  API --> RC["RailCore: backup timetable"]
  API --> SD["Sample timetable"]
  API --> OSRM["OSRM: road routes"]
  API --> IR["IRCTC API: fares"]
  UI --> PLAN["planTrip: runs in the browser"]
```

The server gathers every leg that could matter for a search, once. The browser then works out the options with a pure function, [`planTrip`](lib/search.ts), so moving the delay slider is instant and sends no requests. API keys are read only on the server.

### How routes are planned

- **Verdict:** the smallest gap in the journey decides it, whether that is boarding or a change.
- **Backups:** only trains with at least 30 minutes to board or change are recommended, because a split journey uses separate tickets.
- **Ordering:** direct trains first, then journeys with one change, each by earliest arrival. Three are offered, at most two of them direct when a change also works.
- **Delays:** an option you were offered stays listed if your delay makes you miss it, marked and moved to the bottom.
- **Running days and midnight:** trains are filtered by the days they run, and connections that fall on the next day are searched.

### Finding a change of train

[`pickJunctions`](lib/junctions.ts) chooses from 84 major interchange stations:

1. Keep the junctions that bring you closer to your destination without a long detour (at most 35%, or 60 km on short trips).
2. Try the one nearest your start first, since a small station's trains mostly run to it.
3. Then prefer the better connected ones.

Junctions are searched when there are fewer than three catchable direct trains: two at once, and a third only if neither connects. Around Udalguri, the Rangiya junction is always checked.

For road then train, a junction found this way must be within 150 km of your station. Road all the way is offered up to 300 km.

### Data sources and fallbacks

| Data | Source | Cached for | If it fails |
|---|---|---|---|
| Schedules | [RailRadar](https://railradar.in) | Days | RailCore, then sample trains |
| Live delays | RailRadar | 3 minutes | RailCore, then sample trains; scheduled times where none are reported |
| Backup timetable | [RailCore](https://railcore.tech/developers) | Days | Sample trains |
| Ticket prices | [IRCTC API](https://irctc.dev) | Hours | A "price unavailable" message |
| Road distance | [OSRM](https://project-osrm.org) | Weeks | Saved estimates for the demo trip |
| Stations | Bundled JSON (9,000+ stations) | Built in | Works offline |

Sample trains are made up, and are labeled as samples wherever they appear. Live status is requested for at most six trains per search, to protect the monthly quota. Fares are per person in the general quota.

### API routes

| Route | Parameters | Returns |
|---|---|---|
| `POST /api/ask` | `text`, or `audio` and `mime` (body) | The stations, train, date and time the passenger said |
| `GET /api/routes` | `from`, `to`, `train`, `date`, `at` | Every leg and road route for a search |
| `GET /api/trains` | `from`, `to`, `date`, `ends` | Trains to pick by name |
| `GET /api/stations` | `q` | Station search |
| `GET /api/stations/location` | `code` | A station's coordinates |
| `POST /api/stations/nearest` | `lat`, `lng` (body) | The three closest stations |
| `GET /api/fare` | `train`, `from`, `to` | Price in each class |

Values that go into an outside service's address are checked against a strict pattern first.

### Rate limits

| Route | Per visitor | All visitors |
|---|---|---|
| `/api/routes` | 15 a minute, 120 an hour | 60 a minute |
| `/api/trains`, `/api/fare` | 20 a minute, 150 an hour | 60 a minute |
| `/api/stations/location` | 30 a minute | |
| `/api/stations/nearest` | 20 a minute | |
| `/api/stations` | 120 a minute | |
| `/api/ask` | 6 a minute, 40 an hour | 12 a minute |

Over a limit, a route replies `429` with a `Retry-After` header. Counts are held in memory by each server instance.

### How the AI is used

The model only reads what the passenger said. It returns a station from and to, and a train number, date and time if they were mentioned, as JSON in a fixed shape. It never supplies trains or timings: verdicts and routes come from the timetable and the rules above.

- Station names are matched against the app’s own list, so a made-up station is dropped.
- A train number is kept only if the passenger said it.
- Nothing is searched until the passenger checks the form and taps **Find my options**.

The models are tried from best to lite (`gemini-helium`, `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`), so a full or slow one hands over to the next, and waits at the back of the line for a few minutes. If Gemini cannot answer at all, Groq takes over: `whisper-large-v3` writes down speech, and `openai/gpt-oss-120b` or `openai/gpt-oss-20b` reads it. See [`lib/ask.ts`](lib/ask.ts).

### Translations

The English sentence is the key, so English needs no file. Each other language is a JSON file in [`lib/i18n`](lib/i18n), loaded only when chosen. Urdu and Kashmiri are laid out right to left, and dates follow the chosen language where the browser supports it. A test checks that every language has every sentence with the same placeholders.

### Privacy

Nextrak asks for your location only when you tap a button that needs it, and does not save it. To measure a drive, it is sent to the OSRM map service. To find your nearest station, it is sent to Nextrak in the request body, never in the address. Settings and recent trips stay in your browser.

What you type or say in **Tell us what happened** is sent to Google Gemini, or to Groq when Gemini cannot answer. Nextrak does not save it and asks Gemini not to store it, but on Gemini’s free tier Google may use it to improve its products.

## Run it

You need Node.js 20.9 or later.

```bash
npm install
```

```bash
cp .env.example .env.local
```

```bash
npm run dev
```

Then open http://localhost:3000.

### Keys

All keys are optional. Without a train data key, Nextrak shows sample trains.

| Variable | For |
|---|---|
| `RAILRADAR_API_KEY` | Schedules and live delays |
| `RAILCORE_API_KEY` | Backup timetable |
| `RAILCORE_BASE_URL` | RailCore address (the default is in `.env.example`) |
| `IRCTC_API_KEY` | Ticket prices |
| `GEMINI_API_KEY` | Tell us what happened ([get one](https://aistudio.google.com/apikey)) |
| `GROQ_API_KEY` | Backup for it ([get one](https://console.groq.com/keys)) |

`.env.local` is ignored by Git. On Vercel, add the same variables in the project's environment settings.

### Checks

| Command | Does |
|---|---|
| `npm test` | Unit and API tests |
| `npm run typecheck` | Type check |
| `npm run lint` | Lint |
| `npm run build` | Production build |

## Project layout

```text
app/            Pages and API route handlers
components/     Screens, controls, sharing and calendar
lib/            Route planning, data clients, stations
  i18n/         Translations
  sample/       Sample timetable
tests/          Vitest tests
public/         Logo
```

## Data credits

- Station list from Wikipedia's [List of railway stations in India](https://en.wikipedia.org/wiki/List_of_railway_stations_in_India), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), with markup removed.
- More stations and locations © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [ODbL](https://opendatacommons.org/licenses/odbl/).
- Gaps filled from [datameet/railways](https://github.com/datameet/railways) (CC0) and [India Geodata](https://yashveeeeeeer.github.io/india-geodata/datasets/infra-railways/) (listed there as CC0).
- Road routes by [OSRM](https://project-osrm.org).

Nextrak is a hackathon project. It is not affiliated with Indian Railways and does not book tickets.
