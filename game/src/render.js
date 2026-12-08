// Everything drawn: the lantern-lit street pitch, crowd, kits, ball, HUD
// scoreboard and clock, Momentum meter, cover poster and result panel.
// Pure drawing over the match state — no rules live here.

import { MOMENTUM, PITCH, TEAMS, VIEW } from './config.js';
import { clockMinute, possessionShare } from './world.js';
import { scatter } from './random.js';

export const BUTTONS = {
  play: { x: VIEW.width / 2 - 120, y: 596, w: 240, h: 46 },
  rematch: { x: VIEW.width / 2 - 120, y: 548, w: 240, h: 54 },
  durations: [0, 1, 2].map((i) => ({
    x: 24 + i * 100, y: 608, w: 92, h: 34,
  })),
};

const CROWD_TOP = scatter(41, 420);
const CROWD_BOTTOM = scatter(97, 420);
const CROWD_LEFT = scatter(53, 260);
const CROWD_RIGHT = scatter(71, 260);
const GRASS_SPECKLE = scatter(123, 700);
const SKIN_TONES = ['#f2c79b', '#d99e6a', '#a96b3f', '#7c4a28', '#f7d7b5', '#c98a5a'];
const CROWD_COLOURS = ['#8d99ae', '#e63b2e', '#1f7ae0', '#ffd166', '#edf2f4', '#2ec4b6', '#5a4a7a'];

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, value, x, y, size, colour, align = 'center', weight = 800) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, -apple-system, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(value, x, y);
}

function drawCrowdBand(ctx, points, x, y, w, h, state) {
  ctx.fillStyle = '#17233d';
  ctx.fillRect(x, y, w, h);
  const bounce = 1 + state.excitement * 4.5;
  for (const point of points) {
    const px = x + point.x * w;
    const jump = Math.abs(Math.sin(state.animTime * (2.2 + state.excitement * 5) + point.r * 17)) * bounce;
    const py = y + point.y * h - jump;
    ctx.fillStyle = CROWD_COLOURS[Math.floor(point.tone * CROWD_COLOURS.length)];
    ctx.globalAlpha = 0.38 + point.r * 0.42;
    ctx.beginPath();
    ctx.arc(px, py, 2.6 + point.r * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawLanternStrings(ctx, state) {
  // Strings of paper lanterns sagging over the stands: the derby's namesake.
  const strings = [
    { x0: 30, y0: 66, x1: 640, y1: 58, sag: 26 },
    { x0: 640, y0: 58, x1: 1250, y1: 66, sag: 26 },
    { x0: 30, y0: 652, x1: 640, y1: 660, sag: -20 },
    { x0: 640, y0: 660, x1: 1250, y1: 652, sag: -20 },
  ];
  for (const s of strings) {
    ctx.strokeStyle = 'rgba(20,16,10,0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(s.x0, s.y0);
    ctx.quadraticCurveTo((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2 + s.sag, s.x1, s.y1);
    ctx.stroke();
    for (let i = 1; i < 12; i += 1) {
      const t = i / 12;
      const x = (1 - t) * (1 - t) * s.x0 + 2 * (1 - t) * t * ((s.x0 + s.x1) / 2) + t * t * s.x1;
      const y = (1 - t) * (1 - t) * s.y0
        + 2 * (1 - t) * t * ((s.y0 + s.y1) / 2 + s.sag) + t * t * s.y1;
      const flicker = 0.82 + 0.18 * Math.sin(state.animTime * 3 + i * 1.7 + s.x0);
      const glow = ctx.createRadialGradient(x, y + 7, 1, x, y + 7, 17);
      glow.addColorStop(0, `rgba(255,190,80,${0.5 * flicker})`);
      glow.addColorStop(1, 'rgba(255,150,40,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y + 7, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = i % 3 === 0 ? '#e63b2e' : '#ffb347';
      ctx.beginPath();
      ctx.ellipse(x, y + 7, 5.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,240,200,0.9)';
      ctx.beginPath();
      ctx.ellipse(x - 1.5, y + 5, 2, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPitch(ctx, state) {
  // Apron and mowing stripes.
  ctx.fillStyle = '#1b6b38';
  ctx.fillRect(PITCH.left - 26, PITCH.top - 14, PITCH.width + 52, PITCH.height + 28);
  const stripes = 12;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2fa84f' : '#238a40';
    ctx.fillRect(
      PITCH.left + (PITCH.width / stripes) * i, PITCH.top,
      PITCH.width / stripes + 1, PITCH.height,
    );
  }
  // Floodlight sheen and grass speckle.
  const sheen = ctx.createRadialGradient(PITCH.midX, PITCH.midY, 120, PITCH.midX, PITCH.midY, 760);
  sheen.addColorStop(0, 'rgba(255,244,200,0.20)');
  sheen.addColorStop(1, 'rgba(0,20,10,0.10)');
  ctx.fillStyle = sheen;
  ctx.fillRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (const point of GRASS_SPECKLE) {
    ctx.fillRect(PITCH.left + point.x * PITCH.width, PITCH.top + point.y * PITCH.height, 2, 2);
  }

  // Markings.
  ctx.strokeStyle = 'rgba(248,250,252,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
  ctx.beginPath();
  ctx.moveTo(PITCH.midX, PITCH.top);
  ctx.lineTo(PITCH.midX, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.midX, PITCH.midY, PITCH.centreRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(248,250,252,0.95)';
  ctx.beginPath();
  ctx.arc(PITCH.midX, PITCH.midY, 4, 0, Math.PI * 2);
  ctx.fill();

  for (const side of [-1, 1]) {
    const lineX = side < 0 ? PITCH.left : PITCH.right;
    const inward = -side;
    ctx.strokeRect(
      side < 0 ? lineX : lineX - PITCH.boxDepth,
      PITCH.midY - PITCH.boxHalf, PITCH.boxDepth, PITCH.boxHalf * 2,
    );
    ctx.strokeRect(
      side < 0 ? lineX : lineX - PITCH.sixDepth,
      PITCH.midY - PITCH.sixHalf, PITCH.sixDepth, PITCH.sixHalf * 2,
    );
    const spotX = lineX + inward * 104;
    ctx.beginPath();
    ctx.arc(spotX, PITCH.midY, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(spotX, PITCH.midY, 62, side < 0 ? -0.95 : Math.PI - 0.95, side < 0 ? 0.95 : Math.PI + 0.95);
    ctx.stroke();
    // Goal: net box behind the line, posts on it.
    const netX = side < 0 ? lineX - PITCH.goalDepth : lineX;
    ctx.fillStyle = 'rgba(226,238,255,0.20)';
    ctx.fillRect(netX, PITCH.midY - PITCH.goalHalf, PITCH.goalDepth, PITCH.goalHalf * 2);
    ctx.strokeStyle = 'rgba(226,238,255,0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i += 1) {
      const nx = netX + (PITCH.goalDepth / 5) * i;
      ctx.beginPath();
      ctx.moveTo(nx, PITCH.midY - PITCH.goalHalf);
      ctx.lineTo(nx, PITCH.midY + PITCH.goalHalf);
      ctx.stroke();
    }
    for (let i = 1; i < 7; i += 1) {
      const ny = PITCH.midY - PITCH.goalHalf + ((PITCH.goalHalf * 2) / 7) * i;
      ctx.beginPath();
      ctx.moveTo(netX, ny);
      ctx.lineTo(netX + PITCH.goalDepth, ny);
      ctx.stroke();
    }
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.strokeRect(netX, PITCH.midY - PITCH.goalHalf, PITCH.goalDepth, PITCH.goalHalf * 2);
    ctx.fillStyle = side < 0 ? TEAMS[0].kit : TEAMS[1].kit;
    for (const postY of [PITCH.midY - PITCH.goalHalf, PITCH.midY + PITCH.goalHalf]) {
      ctx.beginPath();
      ctx.arc(lineX, postY, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(248,250,252,0.92)';
    ctx.lineWidth = 3;
  }

  // Ad boards on the apron, derby-night sponsors.
  const boardWords = ['LANTERN LEAGUE', 'EMBER v TIDE', 'MOMENTUM DERBY', 'PASS · CHARGE · STRIKE'];
  for (const boardY of [PITCH.top - 13, PITCH.bottom + 1]) {
    for (let i = 0; i < 4; i += 1) {
      const bx = PITCH.left + i * (PITCH.width / 4);
      ctx.fillStyle = i % 2 === 0 ? '#123a6e' : '#f4f6fb';
      ctx.fillRect(bx, boardY, PITCH.width / 4 - 3, 12);
      text(ctx, boardWords[i], bx + PITCH.width / 8, boardY + 6.5, 9.5,
        i % 2 === 0 ? '#ffffff' : '#123a6e');
    }
  }

  // Corner arcs and flags.
  const corners = [
    [PITCH.left, PITCH.top, 0], [PITCH.right, PITCH.top, Math.PI / 2],
    [PITCH.right, PITCH.bottom, Math.PI], [PITCH.left, PITCH.bottom, -Math.PI / 2],
  ];
  for (const [cx, cy, start] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, start, start + Math.PI / 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy - 16);
    ctx.stroke();
    ctx.fillStyle = '#e63b2e';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 16);
    ctx.lineTo(cx + 11, cy - 12);
    ctx.lineTo(cx, cy - 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(248,250,252,0.92)';
    ctx.lineWidth = 3;
  }
  void state;
}

function drawPlayer(ctx, state, player) {
  const team = TEAMS[player.team];
  const isKeeper = player.role === 'GK';
  const kit = isKeeper ? team.keeper : team.kit;
  const kitDark = isKeeper ? team.keeperDark : team.kitDark;
  const speed = Math.hypot(player.vx, player.vy);
  const celebrating = player.celebrate > 0;
  const hop = celebrating ? Math.abs(Math.sin(state.animTime * 9 + player.id)) * 7 : 0;
  const dive = player.diveT > 0 ? Math.min(1, player.diveT / 0.65) : 0;
  const x = player.x;
  const y = player.y - hop + dive * 6;

  // Shadow stays on the grass while the body hops or dives.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(player.x + 3, player.y + 17, 15 + dive * 8, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.30, 1.30);
  if (dive > 0) ctx.rotate(player.diveDirY * dive * 1.15);
  const lean = clampLean(player.faceX) * 3;
  const swing = Math.sin(player.runPhase) * clampLean(speed / 26);
  const skin = SKIN_TONES[player.id % SKIN_TONES.length];

  // Legs and boots.
  ctx.strokeStyle = skin;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const footX = side * 5 + (side < 0 ? swing : -swing);
    ctx.beginPath();
    ctx.moveTo(side * 4.5, 7);
    ctx.lineTo(footX, 17);
    ctx.stroke();
    ctx.fillStyle = '#14181f';
    ctx.beginPath();
    ctx.ellipse(footX + player.faceX * 3, 18, 4.6, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shorts and jersey with a trim stripe and the shirt number.
  ctx.fillStyle = team.shorts;
  rr(ctx, -8.5, 2, 17, 9, 3);
  ctx.fill();
  const torso = ctx.createLinearGradient(0, -14, 0, 6);
  torso.addColorStop(0, kit);
  torso.addColorStop(1, kitDark);
  ctx.fillStyle = torso;
  rr(ctx, -10.5 + lean * 0.4, -14, 21, 19, 6);
  ctx.fill();
  ctx.fillStyle = team.trim;
  ctx.fillRect(-10.5 + lean * 0.4, -3, 21, 3.2);
  text(ctx, String(player.number), lean * 0.4, -8.5, 10.5, '#ffffff');
  // Arms: pumping while running, thrown up in celebration, stretched on a dive.
  ctx.strokeStyle = kitDark;
  ctx.lineWidth = 4.6;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 9.5 + lean * 0.4, -11);
    if (celebrating) ctx.lineTo(side * 15, -24);
    else if (dive > 0) ctx.lineTo(side * 17, -16);
    else ctx.lineTo(side * 13, -2 + (side < 0 ? -swing : swing) * 0.7);
    ctx.stroke();
    ctx.fillStyle = skin;
    const hand = celebrating
      ? [side * 15, -24]
      : dive > 0 ? [side * 17, -16] : [side * 13, -2 + (side < 0 ? -swing : swing) * 0.7];
    ctx.beginPath();
    ctx.arc(hand[0], hand[1], 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  // Head and hair.
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(lean, -20, 7.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = player.id % 3 === 0 ? '#2b1a12' : player.id % 3 === 1 ? '#14100c' : '#5a3a1e';
  ctx.beginPath();
  ctx.arc(lean, -22.5, 6.6, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  ctx.restore();

  // The human's player wears a pulsing ring and a marker.
  if (player.id === state.activeIndex && player.team === 0
    && (state.phase === 'play' || state.phase === 'goal' || state.phase === 'cover')) {
    const pulse = 19 + Math.sin(state.animTime * 6) * 2;
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 15, pulse, pulse * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (state.phase !== 'goal') {
      const tag = `${player.number} EMBER`;
      ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
      const tw = ctx.measureText(tag).width + 18;
      ctx.fillStyle = 'rgba(8,13,26,0.88)';
      rr(ctx, player.x - tw / 2, player.y - 68, tw, 20, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,209,102,0.8)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      text(ctx, tag, player.x, player.y - 57, 12, '#ffd166');
    }
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(player.x - 7, player.y - 42);
    ctx.lineTo(player.x + 7, player.y - 42);
    ctx.lineTo(player.x, player.y - 33);
    ctx.closePath();
    ctx.fill();
  }
}

function clampLean(v) {
  return Math.max(-1, Math.min(1, v));
}

function drawBall(ctx, state) {
  const ball = state.ball;
  // Lantern trail first, under everything.
  if (ball.trail.length > 1) {
    for (let i = 1; i < ball.trail.length; i += 1) {
      const t = i / ball.trail.length;
      ctx.strokeStyle = ball.lantern
        ? `rgba(255,176,66,${t * 0.75})`
        : `rgba(255,255,255,${t * 0.3})`;
      ctx.lineWidth = 2 + t * (ball.lantern ? 9 : 4);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ball.trail[i - 1].x, ball.trail[i - 1].y - ball.trail[i - 1].z * 0.55);
      ctx.lineTo(ball.trail[i].x, ball.trail[i].y - ball.trail[i].z * 0.55);
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 3, ball.y + 7, 8 + ball.z * 0.04, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  const drawY = ball.y - ball.z * 0.55;
  const radius = 8 + ball.z * 0.05;
  if (ball.lantern) {
    const glow = ctx.createRadialGradient(ball.x, drawY, 2, ball.x, drawY, 42);
    glow.addColorStop(0, 'rgba(255,205,100,0.95)');
    glow.addColorStop(0.45, 'rgba(255,150,50,0.45)');
    glow.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ball.x, drawY, 42, 0, Math.PI * 2);
    ctx.fill();
  }
  const body = ctx.createRadialGradient(ball.x - 3, drawY - 3, 1, ball.x, drawY, radius + 2);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(1, ball.lantern ? '#ffb347' : '#cbd5e1');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(ball.x, drawY, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,24,31,0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#1c2430';
  const spin = ball.x * 0.045;
  for (let i = 0; i < 5; i += 1) {
    const angle = spin + (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(
      ball.x + Math.cos(angle) * radius * 0.55,
      drawY + Math.sin(angle) * radius * 0.55,
      radius * 0.2, 0, Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(ball.x, drawY, radius * 0.26, 0, Math.PI * 2);
  ctx.fill();
}

function drawAimGuide(ctx, state, ui) {
  if ((state.phase !== 'play' && state.phase !== 'cover') || state.freeze > 0) return;
  const owner = state.ball.owner >= 0 ? state.players[state.ball.owner] : null;
  if (!owner || owner.team !== 0) return;
  const aim = state.stageAim ?? ui.mouse;
  ctx.strokeStyle = state.momentum >= MOMENTUM.max
    ? 'rgba(255,190,80,0.9)'
    : 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 8]);
  ctx.beginPath();
  ctx.moveTo(state.ball.x, state.ball.y);
  ctx.lineTo(aim.x, aim.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(aim.x, aim.y, 10 + Math.sin(state.animTime * 7) * 2, 0, Math.PI * 2);
  ctx.stroke();
  if (ui.charging > 0) {
    // Shot charge ring around the carrier: green to red as it overcooks.
    ctx.strokeStyle = ui.charging > 0.82 ? '#ef4444' : ui.charging > 0.5 ? '#f59e0b' : '#4ade80';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(owner.x, owner.y, 27, -Math.PI / 2, -Math.PI / 2 + ui.charging * Math.PI * 2);
    ctx.stroke();
  }
}

function drawConfetti(ctx, state) {
  for (const piece of state.confetti) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.spin);
    ctx.globalAlpha = Math.min(1, piece.life);
    ctx.fillStyle = piece.colour;
    ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, state, ui) {
  // Top bar: title left, scoreboard and clock centre, hints right.
  const bar = ctx.createLinearGradient(0, 0, 0, 58);
  bar.addColorStop(0, '#0d1526');
  bar.addColorStop(1, '#16233f');
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, VIEW.width, 58);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(0, 58, VIEW.width, 2);
  text(ctx, 'LANTERN LEAGUE', 24, 21, 17, '#ffd166', 'left');
  text(ctx, 'MOMENTUM DERBY', 24, 42, 11.5, '#9fb4d8', 'left', 700);

  const cx = VIEW.width / 2;
  ctx.fillStyle = 'rgba(6,10,20,0.85)';
  rr(ctx, cx - 252, 6, 504, 46, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Team chips and score.
  ctx.fillStyle = TEAMS[0].kit;
  rr(ctx, cx - 238, 13, 86, 32, 8);
  ctx.fill();
  text(ctx, 'EMBER', cx - 195, 29, 16, '#ffffff');
  ctx.fillStyle = TEAMS[1].kit;
  rr(ctx, cx + 152, 13, 86, 32, 8);
  ctx.fill();
  text(ctx, 'TIDE', cx + 195, 29, 16, '#ffffff');
  text(ctx, `${state.score[0]} - ${state.score[1]}`, cx - 52, 30, 31, '#ffffff');
  // Clock with half marker.
  const minute = state.phase === 'result' ? 90 : clockMinute(state);
  text(ctx, `${minute}'`, cx + 62, 24, 24, '#ffd166');
  text(ctx, state.phase === 'result' ? 'FULL TIME' : state.half === 1 ? '1ST HALF' : '2ND HALF',
    cx + 62, 44, 10, '#9fb4d8', 'center', 700);

  text(ctx, ui.muted ? 'M  SOUND OFF' : 'M  SOUND ON', VIEW.width - 24, 20, 12, '#9fb4d8', 'right', 700);
  text(ctx, 'P  PAUSE    R  RESTART', VIEW.width - 24, 41, 12, '#9fb4d8', 'right', 700);

  // Bottom strip: Momentum meter, stamina, controls.
  ctx.fillStyle = '#0d1526';
  ctx.fillRect(0, 662, VIEW.width, 58);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(0, 662, VIEW.width, 2);
  text(ctx, 'MOMENTUM', 24, 679, 13, '#ffd166', 'left');
  for (let i = 0; i < MOMENTUM.max; i += 1) {
    const x = 24 + i * 34;
    const lit = i < state.momentum;
    if (lit) {
      const glow = ctx.createRadialGradient(x + 13, 699, 2, x + 13, 699, 22);
      glow.addColorStop(0, 'rgba(255,190,80,0.8)');
      glow.addColorStop(1, 'rgba(255,150,40,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x + 13, 699, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = lit ? '#ffb347' : 'rgba(120,135,165,0.35)';
    ctx.beginPath();
    ctx.ellipse(x + 13, 699, 11, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = lit ? '#ffe3a3' : 'rgba(160,175,200,0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  const ready = state.momentum >= MOMENTUM.max;
  const flash = ready && Math.sin(state.animTime * 8) > -0.2;
  text(ctx,
    ready ? 'LANTERN STRIKE READY — SHOOT!' : `CHAIN x${state.chain} · PASS TO CHARGE`,
    206, 693, 14.5, flash ? '#ffd166' : '#c7d5ee', 'left');

  const active = state.players[state.activeIndex];
  text(ctx, 'STAMINA', 640, 682, 12, '#9fb4d8', 'left', 700);
  ctx.fillStyle = 'rgba(120,135,165,0.35)';
  rr(ctx, 640, 696, 150, 11, 5);
  ctx.fill();
  ctx.fillStyle = active.stamina > 0.3 ? '#4ade80' : '#ef4444';
  rr(ctx, 640, 696, 150 * Math.max(0, active.stamina), 11, 5);
  ctx.fill();

  text(ctx, 'WASD MOVE · CLICK / J PASS · HOLD SPACE SHOOT', VIEW.width - 24, 682, 12.5, '#c7d5ee', 'right', 700);
  text(ctx, 'SHIFT SPRINT · TAB SWITCH · CLICK TACKLES WHEN DEFENDING', VIEW.width - 24, 703, 12.5, '#9fb4d8', 'right', 700);
}

function drawEventStrip(ctx, state) {
  if (!state.event || state.animTime >= state.event.until) return;
  if (state.phase === 'goal' || state.phase === 'cover') return; // banner / cover UI covers it
  const { title, sub } = state.event;
  ctx.font = '800 19px "Segoe UI", system-ui, sans-serif';
  const w = Math.max(ctx.measureText(title).width, sub.length * 7.4) + 56;
  const x = VIEW.width / 2 - w / 2;
  ctx.fillStyle = 'rgba(8,13,26,0.88)';
  rr(ctx, x, 578, w, sub ? 52 : 38, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.7)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, title, VIEW.width / 2, sub ? 595 : 597, 19, '#ffd166');
  if (sub) text(ctx, sub, VIEW.width / 2, 617, 13, '#e6edf9', 'center', 600);
}

function drawGoalBanner(ctx, state) {
  if (state.phase !== 'goal') return;
  const pulse = 1 + Math.sin(state.animTime * 10) * 0.035;
  ctx.save();
  ctx.translate(VIEW.width / 2, 168);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(8,13,26,0.82)';
  rr(ctx, -330, -58, 660, 116, 20);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.stroke();
  const title = state.event?.title ?? 'GOAL!';
  text(ctx, title, 0, -18, title.length > 12 ? 44 : 56, '#ffd166');
  text(ctx, state.event?.sub ?? '', 0, 30, 20, '#ffffff', 'center', 700);
  ctx.restore();
}

function drawButton(ctx, rect, label, hot) {
  const grad = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h);
  grad.addColorStop(0, hot ? '#ffcf5c' : '#ffb347');
  grad.addColorStop(1, hot ? '#f59e0b' : '#e07f13');
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  rr(ctx, rect.x, rect.y + 5, rect.w, rect.h, 14);
  ctx.fill();
  ctx.fillStyle = grad;
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffe9b8';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, rect.h > 50 ? 27 : 17, '#3a2205');
}

function drawCover(ctx, state, ui) {
  if (state.phase !== 'cover') return;
  // Live-match cover (round-2 neighbours all show a match in progress, no
  // menu panel): the title already rides in the HUD, so the pitch stays
  // fully visible. One slim pill states the mechanic; PLAY and the length
  // chips hug the bottom apron.
  ctx.fillStyle = 'rgba(8,13,26,0.88)';
  rr(ctx, VIEW.width / 2 - 290, 68, 580, 38, 19);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.75)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(VIEW.width / 2 - 256, 87, 6, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'LIVE', VIEW.width / 2 - 224, 88, 15, '#ffffff');
  text(ctx, 'CHAIN 5 PASSES', VIEW.width / 2 - 112, 88, 17, '#ffffff');
  for (let i = 0; i < 5; i += 1) {
    const x = VIEW.width / 2 - 14 + i * 25;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.ellipse(x, 87, 8, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffe3a3';
    ctx.stroke();
  }
  text(ctx, '\u2192 LANTERN STRIKE', VIEW.width / 2 + 188, 88, 17, '#ffd166');

  const play = BUTTONS.play;
  const hot = ui.mouse.x >= play.x && ui.mouse.x <= play.x + play.w
    && ui.mouse.y >= play.y && ui.mouse.y <= play.y + play.h;
  drawButton(ctx, play, '▶  PLAY THE DERBY', hot);
  const labels = ['60 SEC', '120 SEC', '180 SEC'];
  BUTTONS.durations.forEach((rect, i) => {
    const selected = ui.durationIndex === i;
    ctx.fillStyle = selected ? 'rgba(255,179,71,0.92)' : 'rgba(13,21,38,0.85)';
    rr(ctx, rect.x, rect.y, rect.w, rect.h, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffe9b8' : 'rgba(160,175,200,0.6)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(ctx, labels[i], rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 15,
      selected ? '#3a2205' : '#c7d5ee');
  });
  // (attack direction is in the pause help; cover stays clean)
}

function drawPause(ctx, state) {
  if (!state.paused || state.phase === 'cover') return;
  ctx.fillStyle = 'rgba(5,10,24,0.62)';
  ctx.fillRect(0, 60, VIEW.width, 602);
  ctx.fillStyle = 'rgba(10,17,32,0.94)';
  rr(ctx, VIEW.width / 2 - 280, 196, 560, 300, 20);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  text(ctx, 'PAUSED', VIEW.width / 2, 248, 42, '#ffd166');
  const lines = [
    'WASD / arrows — move the ringed Ember player',
    'Mouse aims · click or J — pass (tackle when defending)',
    'Hold Space / right-click — charge a shot, release to fire',
    'Shift — sprint (stamina) · Tab — switch player',
    'Five completed passes light the Lantern Strike.',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, VIEW.width / 2, 304 + i * 32, 16.5, '#e6edf9', 'center', 600);
  });
  text(ctx, 'P / Esc resume · R restart · M mute', VIEW.width / 2, 472, 15, '#9fb4d8', 'center', 700);
}

function drawResult(ctx, state, ui) {
  if (state.phase !== 'result') return;
  ctx.fillStyle = 'rgba(5,10,24,0.55)';
  ctx.fillRect(0, 60, VIEW.width, 602);
  const x = VIEW.width / 2 - 310;
  ctx.fillStyle = 'rgba(10,17,32,0.95)';
  rr(ctx, x, 104, 620, 428, 22);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  text(ctx, 'FULL TIME', VIEW.width / 2, 142, 30, '#9fb4d8');
  ctx.fillStyle = TEAMS[0].kit;
  rr(ctx, x + 56, 166, 130, 44, 10);
  ctx.fill();
  text(ctx, 'EMBER', x + 121, 189, 22, '#ffffff');
  ctx.fillStyle = TEAMS[1].kit;
  rr(ctx, x + 434, 166, 130, 44, 10);
  ctx.fill();
  text(ctx, 'TIDE', x + 499, 189, 22, '#ffffff');
  text(ctx, `${state.score[0]} - ${state.score[1]}`, VIEW.width / 2, 190, 52, '#ffffff');
  const verdict = state.score[0] > state.score[1]
    ? 'Ember take the Lantern Derby!'
    : state.score[0] < state.score[1]
      ? 'Tide take the Lantern Derby.'
      : 'Honours even under the lanterns.';
  text(ctx, verdict, VIEW.width / 2, 238, 20, '#ffd166', 'center', 700);

  const share = possessionShare(state);
  const rows = [
    ['Shots', state.stats[0].shots, state.stats[1].shots],
    ['On target', state.stats[0].onTarget, state.stats[1].onTarget],
    ['Possession', `${share[0]}%`, `${share[1]}%`],
    ['Passes completed', state.stats[0].passesDone, state.stats[1].passesDone],
    ['Passes attempted', state.stats[0].passesTried, state.stats[1].passesTried],
  ];
  rows.forEach(([label, ember, tide], i) => {
    const y = 282 + i * 40;
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      rr(ctx, x + 36, y - 17, 548, 34, 8);
      ctx.fill();
    }
    text(ctx, String(ember), x + 121, y, 20, '#ffb3ab');
    text(ctx, label, VIEW.width / 2, y, 16, '#c7d5ee', 'center', 650);
    text(ctx, String(tide), x + 499, y, 20, '#a8d8ff');
  });
  const rect = BUTTONS.rematch;
  const hot = ui.mouse.x >= rect.x && ui.mouse.x <= rect.x + rect.w
    && ui.mouse.y >= rect.y && ui.mouse.y <= rect.y + rect.h;
  drawButton(ctx, rect, '↻  REMATCH', hot);
}

export function drawGame(ctx, state, ui) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, '#0a1224');
  sky.addColorStop(1, '#101d33');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  drawCrowdBand(ctx, CROWD_TOP, 0, 60, VIEW.width, 36, state);
  drawCrowdBand(ctx, CROWD_BOTTOM, 0, 624, VIEW.width, 38, state);
  drawCrowdBand(ctx, CROWD_LEFT, 0, 96, 86, 528, state);
  drawCrowdBand(ctx, CROWD_RIGHT, VIEW.width - 86, 96, 86, 528, state);
  drawPitch(ctx, state);
  drawAimGuide(ctx, state, ui);

  const sorted = [...state.players].sort((a, b) => a.y - b.y);
  for (const player of sorted) drawPlayer(ctx, state, player);
  drawBall(ctx, state);
  drawConfetti(ctx, state);
  drawLanternStrings(ctx, state);

  drawHud(ctx, state, ui);
  drawEventStrip(ctx, state);
  drawGoalBanner(ctx, state);
  drawCover(ctx, state, ui);
  drawResult(ctx, state, ui);
  drawPause(ctx, state);
}
