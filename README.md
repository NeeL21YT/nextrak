# Nextrak

**Missed your train? Here's how you can still get there.**

Nextrak tells you whether you can still catch your train, and if not, which trains or roads will get you to your destination.

## How to use it

1. **Choose your stations.** Type a name or code in **From** and **To**, or tap **Use my nearest station**.
2. **Add your train (optional).** Search by name, number or the town it starts from.
3. **Say when you can reach the station.** Pick the date and time (India time). To work it out from where you are, tap **How far am I from …?**
4. **Tap Find my options.**

New here? Tap **Try the demo** to fill in a sample trip from Udalguri to Guwahati. Trips you have searched are listed under **Recent trips**: tap one to search it again.

## Reading your results

| Label | Meaning |
|---|---|
| **Safe** | 45 minutes or more to spare |
| **Tight** | 15 to 44 minutes to spare |
| **Missed** | Less than 15 minutes, or the train has gone |

- **Your train** comes first, with how early or late you will be.
- **The countdown** shows how long you have to reach the station. Tap **Count my drive too** to see when to leave.
- **Other trains** include direct services and journeys with one change. When direct trains are few, Nextrak looks for a change at junctions along your way.
- **By road** shows the drive to a nearby junction for an onward train, or the drive all the way.
- **Running late?** Move the slider to see which options you would still make. Missed ones drop to the bottom.
- **Someone waiting?** Use **Share picture** or **Share text** to send them your new trains and arrival time.
- **Ticket price** shows what each class costs on that train, per person in the general quota.
- **Add to calendar** saves a reminder for each new train.
- **Call railway helpline 139** is at the bottom of the results.

Switch between 12-hour and 24-hour time, or light and dark mode, at the top of the page. The globe button changes the language: English or any of India's 22 official languages.

## Before you travel

Check your train on [NTES](https://enquiry.indianrail.gov.in/mntes/), the National Train Enquiry System. The bottom of every result shows where its times came from and when they were last updated. Road times do not include traffic or finding a ride.

## Your location

Nextrak asks for your location only when you tap a button that needs it, and does not save it. To measure a drive, it is sent to the OSRM map service. To find your nearest station, it is sent to Nextrak. Recent trips stay in your browser.

## Run it

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:3000.

For live train times, copy `.env.example` to `.env.local` and add a [RailRadar](https://railradar.in) API key. A [RailCore](https://railcore.tech/developers) key adds a timetable backup, and an [IRCTC API](https://irctc.dev) key adds ticket prices. Without a key, Nextrak shows made-up sample trains, labelled as samples.

## Data credits

- Station list from Wikipedia's [List of railway stations in India](https://en.wikipedia.org/wiki/List_of_railway_stations_in_India), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), with markup removed.
- More stations and locations © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [ODbL](https://opendatacommons.org/licenses/odbl/).
- Gaps filled from [datameet/railways](https://github.com/datameet/railways) (CC0) and [India Geodata](https://yashveeeeeeer.github.io/india-geodata/datasets/infra-railways/) (listed there as CC0).
- Road routes by [OSRM](https://project-osrm.org).

Nextrak is a hackathon project. It is not affiliated with Indian Railways and does not book tickets.
