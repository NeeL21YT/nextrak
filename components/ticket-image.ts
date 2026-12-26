/** Draws a shared plan as a ticket-shaped PNG, in the browser. */
import type { Ticket } from "./share";

const INK = "#17150F";
const SIGNBOARD = "#F5C400";
const WIDTH = 1080;
const LEFT = 90;
const RIGHT = WIDTH - 90;
const INNER = RIGHT - LEFT;

type Fonts = { display: string; sans: string };

/** next/font gives the families generated names, so read them from the page. */
function pageFonts(): Fonts {
  const style = getComputedStyle(document.documentElement);
  const family = (name: string) => style.getPropertyValue(name).trim() || "sans-serif";
  return { display: family("--font-barlow-condensed"), sans: family("--font-noto-sans") };
}

/** Paints the whole ticket and returns its height. */
function paint(ctx: CanvasRenderingContext2D, ticket: Ticket, fonts: Fonts, height: number) {
  const font = (weight: number, size: number, family = fonts.sans) => {
    ctx.font = `${weight} ${size}px ${family}`;
  };
  /** One line, shrunk if it would not fit. */
  const line = (
    text: string,
    x: number,
    y: number,
    {
      size,
      weight = 400,
      display = false,
      align = "left",
      max = INNER,
    }: { size: number; weight?: number; display?: boolean; align?: CanvasTextAlign; max?: number },
  ) => {
    const family = display ? fonts.display : fonts.sans;
    let px = size;
    font(weight, px, family);
    while (px > 20 && ctx.measureText(text).width > max) font(weight, --px, family);
    ctx.textAlign = align;
    ctx.fillStyle = INK;
    ctx.fillText(text, x, y);
  };
  const tear = (y: number) => {
    ctx.setLineDash([18, 14]);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(54, y);
    ctx.lineTo(WIDTH - 54, y);
    ctx.stroke();
    ctx.setLineDash([]);
    // Half-round notches punched into each edge.
    for (const [x, start] of [[30, -0.5], [WIDTH - 30, 0.5]]) {
      ctx.beginPath();
      ctx.arc(x, y, 24, start * Math.PI, (start + 1) * Math.PI);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.stroke();
    }
  };
  const card = () => {
    ctx.beginPath();
    ctx.roundRect(30, 30, WIDTH - 60, height - 60, 36);
  };

  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, WIDTH, height);
  ctx.strokeStyle = INK;
  ctx.textBaseline = "alphabetic";

  // Header band.
  ctx.save();
  card();
  ctx.clip();
  ctx.fillStyle = SIGNBOARD;
  ctx.fillRect(30, 30, WIDTH - 60, 260);
  ctx.restore();

  // A faint repeated watermark, under the words so they stay easy to read.
  ctx.save();
  card();
  ctx.clip();
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  font(700, 130, fonts.display);
  ctx.translate(WIDTH / 2, height / 2);
  ctx.rotate(-Math.PI / 6);
  const reach = Math.hypot(WIDTH, height) / 2; // covers the corners once turned
  for (let row = -reach; row <= reach; row += 300) {
    const shift = Math.round(row / 300) % 2 ? 260 : 0;
    for (let x = -reach; x <= reach; x += 520) ctx.fillText("NEXTRAK", x + shift, row);
  }
  ctx.restore();
  line(ticket.labels.heading, LEFT, 108, { size: 36, weight: 700, display: true });
  line(ticket.route, LEFT, 188, { size: 76, weight: 700, display: true });
  line(ticket.date, LEFT, 248, { size: 36 });

  // What the person waiting wants to know, biggest of all.
  line(ticket.labels.reaching, LEFT, 370, { size: 42 });
  line(ticket.labels.when, LEFT, 520, { size: 160, weight: 700, display: true });
  let y = 580;
  tear(y);

  for (const part of ticket.segments) {
    if (part.before) {
      line(part.before, LEFT, y + 68, { size: 36, weight: 600 });
      y += 104;
      tear(y);
    }
    line(part.title, LEFT, (y += 72), { size: 36, weight: 600 });

    // Departure, a length of track, then arrival.
    y += 100;
    line(part.dep.time, LEFT, y, { size: 96, weight: 700, display: true, max: 330 });
    const from = LEFT + Math.min(ctx.measureText(part.dep.time).width, 330) + 28;
    line(part.arr.time, RIGHT, y, { size: 96, weight: 700, display: true, align: "right", max: 330 });
    const to = RIGHT - Math.min(ctx.measureText(part.arr.time).width, 330) - 28;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(from, y - 32);
    ctx.lineTo(to, y - 32);
    ctx.stroke();
    for (const [x, fill] of [[from, "#fff"], [to, INK]] as const) {
      ctx.beginPath();
      ctx.arc(x, y - 32, 12, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();
    }

    y += 66;
    const half = INNER / 2 - 20;
    line(part.from, LEFT, y, { size: 54, weight: 600, display: true, max: half });
    line(part.to, RIGHT, y, { size: 54, weight: 600, display: true, align: "right", max: half });
    if (part.dep.day || part.arr.day) {
      y += 44;
      if (part.dep.day) line(part.dep.day, LEFT, y, { size: 32 });
      if (part.arr.day) line(part.arr.day, RIGHT, y, { size: 32, align: "right" });
    }
    if (part.note) line(part.note, LEFT, (y += 56), { size: 32, weight: 600 });
    y += 44;
    tear(y);
  }

  // It is shaped like a ticket, so say plainly that it is not one.
  if (ticket.sample) line(ticket.labels.sample, LEFT, (y += 66), { size: 34, weight: 700 });
  line(ticket.labels.notTicket, LEFT, (y += 60), { size: 32 });

  ctx.lineWidth = 6;
  card();
  ctx.stroke();
  return y + 76;
}

export async function ticketImage(ticket: Ticket): Promise<Blob> {
  const fonts = pageFonts();
  // Canvas does not wait for web fonts by itself. A failure only changes the look.
  await Promise.allSettled([
    document.fonts.load(`700 90px ${fonts.display}`),
    document.fonts.load(`600 54px ${fonts.display}`),
    document.fonts.load(`400 36px ${fonts.sans}`),
    document.fonts.load(`700 36px ${fonts.sans}`),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = 100;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable");

  // Paint once to learn the height, then again at that size.
  const height = Math.ceil(paint(ctx, ticket, fonts, canvas.height));
  canvas.height = height;
  paint(ctx, ticket, fonts, height);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No image"))), "image/png"),
  );
}
