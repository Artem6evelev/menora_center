// Only local image elements and plain text are accepted. The preview is the export canvas.
const W = 1280, H = 720;
export const palettes = [
  ['#111d38', '#263d62', '#fffaf0', '#ffcf75'],
  ['#fff8e9', '#f7d79a', '#222d44', '#935411'],
  ['#361530', '#883949', '#fff6ec', '#ffce85']
];
const clamp = (v, min, max) => Math.min(Math.max(v, min), max);
function wrap(ctx, raw, width) {
  const rows = [];
  let line = '';
  for (const word of raw.trim().split(/\s+/u)) {
    const next = line ? line + ' ' + word : word;
    if (ctx.measureText(next).width <= width) { line = next; continue; }
    if (line) rows.push(line);
    line = '';
    for (const ch of word) {
      if (line && ctx.measureText(line + ch).width > width) { rows.push(line); line = ''; }
      line += ch;
    }
  }
  if (line) rows.push(line);
  return rows;
}
function fit(ctx, value, maxWidth, maxHeight, largest, weight = 800) {
  for (let size = largest; size >= 14; size -= 2) {
    ctx.font = weight + ' ' + size + 'px Arial, sans-serif';
    const rows = wrap(ctx, value, maxWidth);
    if (rows.length * size * 1.09 <= maxHeight) return {rows, step: size * 1.09};
  }
  throw new Error('Сократите текст, чтобы он поместился на обложке.');
}
function write(ctx, value, x, y, width, height, maxSize, color, weight) {
  const {rows, step} = fit(ctx, value, width, height, maxSize, weight);
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  rows.forEach((row, i) => ctx.fillText(row, x, y + (i - (rows.length - 1) / 2) * step, width));
}
function illustration(ctx, gold, paper, bg) {
  ctx.save();
  ctx.translate(973, 371);
  const circle = (r, alpha) => {
    ctx.globalAlpha = alpha;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();
  };
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = gold;
  for (let i=0; i<12; i++) circle(193 + i*12, 0.30 - i*0.021);
  for (let i = 0; i < 84; i++) {
    ctx.rotate(2 * Math.PI / 84);
    ctx.globalAlpha = i % 3 === 0 ? .8 : .38;
    ctx.beginPath();ctx.moveTo(0, -119);ctx.lineTo(0, i % 3 === 0 ? -187 : -166);ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // An open book with a six-pointed star above it.
  ctx.translate(0, -56);
  ctx.lineWidth = 5;ctx.lineJoin = 'round';
  for (const dir of [1,-1]) {
    ctx.beginPath();ctx.moveTo(0,-dir*54);ctx.lineTo(47,dir*27);
    ctx.lineTo(-47,dir*27);ctx.closePath();ctx.stroke();
  }
  ctx.translate(0,56);
  for (const dir of [-1,1]) {
    ctx.save();ctx.scale(dir,1);
    for (let i = 3; i >= 0; i--) {
      const shift = i * 9;
      ctx.beginPath();ctx.moveTo(0, 46 + shift);
      ctx.quadraticCurveTo(63, -10 + shift, 143 + shift, 15 + shift);
      ctx.lineTo(159 + shift, 112 + shift);
      ctx.quadraticCurveTo(70, 80 + shift, 0, 139 + shift);
      ctx.closePath();ctx.fillStyle = bg;ctx.fill();
      ctx.lineWidth = i ? 2.6 : 4.2;ctx.strokeStyle = i ? gold : paper;ctx.stroke();
    }
    ctx.lineWidth = 1.8;ctx.strokeStyle = gold;
    for(let i=0;i<4;i++){
      ctx.beginPath();ctx.moveTo(25,51+i*15);
      ctx.quadraticCurveTo(71,24+i*15,124,34+i*15);ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
export function draw(canvas, data, photo, logo) {
  const ctx = canvas.getContext('2d');
  const [bg, high, ink, accent] = palettes[data.theme];
  ctx.save();
  try {
    ctx.direction='ltr';ctx.textAlign='left';
    let crop = {x:0, y:0};
    ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
    const glow=ctx.createRadialGradient(990,295,10,990,295,625);
    glow.addColorStop(0, high);glow.addColorStop(1,bg);
    ctx.fillStyle = glow;ctx.fillRect(0,0,W,H);
    if (photo) {
      const quarterTurns = data.rotation || 0;
      const sideways = quarterTurns % 2 !== 0;
      const w = sideways ? photo.naturalHeight : photo.naturalWidth;
      const h = sideways ? photo.naturalWidth : photo.naturalHeight;
      const k=Math.max(W/w,H/h)*clamp(data.zoom,1,3);
      crop = {x:Math.max(0,w*k-W), y:Math.max(0,h*k-H)};
      const width=photo.naturalWidth*k, height=photo.naturalHeight*k;
      ctx.save();
      ctx.translate(w*k/2 - crop.x*clamp(data.px,0,1), h*k/2 - crop.y*clamp(data.py,0,1));
      ctx.rotate(quarterTurns*Math.PI/2);
      ctx.drawImage(photo,-width/2,-height/2,width,height);
      ctx.restore();
      const shade=ctx.createLinearGradient(0,0,W,0);
      shade.addColorStop(0,bg+'fb');shade.addColorStop(.41,bg+'ee');
      shade.addColorStop(.63,bg+'96');shade.addColorStop(.88,bg+'16');
      ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
    } else {
      illustration(ctx, accent, ink, bg);
    }
    ctx.strokeStyle=accent;ctx.globalAlpha=.5;ctx.lineWidth=1.4;
    ctx.strokeRect(25,25,W-50,H-50);ctx.globalAlpha=1;
    if (logo) {
      ctx.fillStyle='#ffffff';ctx.beginPath();ctx.arc(110,104,51,0,Math.PI*2);ctx.fill();
      ctx.drawImage(logo,59,53,102,102);
    }
    const markX=logo?181:75;
    ctx.font='700 25px Arial, sans-serif';ctx.textBaseline='middle';ctx.fillStyle=ink;
    ctx.fillText('MENORAH CENTER',markX,91);
    ctx.font='500 19px Arial, sans-serif';ctx.fillStyle=accent;
    ctx.fillText('RISHON LEZION',markX,121);
    const topic=data.topic.trim().toLocaleUpperCase('ru');
    if(topic) write(ctx,topic,75,205,650,55,27,accent,700);
    const top=topic ? 248 : 175;
    const end=data.author.trim()?535:632;
    write(ctx,data.title.trim()||data.placeholder||'Название урока',72,(top+end)/2,661,end-top,86,ink,800);
    if(data.author.trim()){
      ctx.fillStyle=accent;ctx.fillRect(76,563,65,5);
      write(ctx,data.author,75,616,645,73,35,ink,600);
    }
    return crop;
  } finally { ctx.restore(); }
}
