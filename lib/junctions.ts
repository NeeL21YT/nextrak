/** Where a passenger could change trains. Pure data and geometry. */
import { straightLineKm, type Point } from "./geo";

/** Big interchange stations, roughly the best connected first. */
export const JUNCTIONS: Record<string, string> = Object.fromEntries(
  `NDLS New Delhi|HWH Howrah|CSMT Mumbai CSMT|MAS Chennai Central|ET Itarsi|NGP Nagpur|
DDU Pt. Deen Dayal Upadhyaya|BZA Vijayawada|CNB Kanpur Central|PRYJ Prayagraj|BPL Bhopal|
VGLJ Jhansi|KOTA Kota|BRC Vadodara|ADI Ahmedabad|PUNE Pune|SC Secunderabad|SBC Bengaluru|
PNBE Patna|LKO Lucknow|KGP Kharagpur|ASN Asansol|BSL Bhusaval|KYN Kalyan|JP Jaipur|
AGC Agra Cantt|MTJ Mathura|RTM Ratlam|BSP Bilaspur|R Raipur|KTE Katni|JBP Jabalpur|
BSB Varanasi|GKP Gorakhpur|GTL Guntakal|SA Salem|ED Erode|CBE Coimbatore|ERS Ernakulam|
TPJ Tiruchchirappalli|MDU Madurai|UBL Hubballi|WADI Wadi|SUR Solapur|DD Daund|ST Surat|
UMB Ambala Cantt|LDH Ludhiana|JUC Jalandhar City|ASR Amritsar|SRE Saharanpur|MB Moradabad|
BE Bareilly|GWL Gwalior|STA Satna|MFP Muzaffarpur|SPJ Samastipur|BJU Barauni|KIR Katihar|
NJP New Jalpaiguri|BBS Bhubaneswar|CTC Cuttack|VSKP Visakhapatnam|WL Warangal|BPQ Balharshah|
RU Renigunta|JTJ Jolarpettai|SRR Shoranur|ROU Rourkela|TATA Tatanagar|AII Ajmer|JU Jodhpur|
BKN Bikaner|JAT Jammu Tawi|MMR Manmad|NBQ New Bongaigaon|RNY Rangiya|GHY Guwahati|
LMG Lumding|DMV Dimapur|MXN Mariani|NTSK New Tinsukia|BPB Badarpur|RPAN Rangapara North`
    .split("|")
    .map((entry) => {
      const [code, ...name] = entry.trim().split(" ");
      return [code, name.join(" ")];
    }),
);

/** Nearer than this to either end, changing there is pointless. */
const MIN_LEG_KM = 15;

/**
 * The junctions that lie roughly on the way from `from` to `to`, best first.
 * The one nearest the start leads, because a small station's trains mostly run
 * to it. After that, among those with a small detour, the better connected wins.
 */
export function pickJunctions(
  from: Point,
  to: Point,
  junctions: [code: string, at: Point][],
  limit = 3,
): string[] {
  const direct = straightLineKm(from, to);
  const onTheWay = junctions.flatMap(([code, at], rank) => {
    const first = straightLineKm(from, at);
    const second = straightLineKm(at, to);
    const via = first + second;
    const fits =
      first >= MIN_LEG_KM &&
      second >= MIN_LEG_KM &&
      second < direct && // never away from the destination
      via <= Math.max(direct * 1.35, direct + 60);
    return fits ? [{ code, first, via, rank }] : [];
  });
  const shortest = Math.min(...onTheWay.map((j) => j.via));
  const small = (via: number) => Number(via <= shortest * 1.1);
  const nearest = [...onTheWay].sort((a, b) => a.first - b.first)[0];
  if (!nearest) return [];
  const rest = onTheWay
    .filter((j) => j !== nearest)
    .sort((a, b) => small(b.via) - small(a.via) || a.rank - b.rank);
  return [nearest, ...rest].slice(0, limit).map((j) => j.code);
}
