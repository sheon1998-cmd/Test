/* =====================================================
   GameState
===================================================== */
const GameState = {
  running: false, // start paused until user presses Start (first run)
  elapsed: 0,
  enemyTimer: 0,
  itemTimer: 0,
  bgmStarted: false,
  enableBGM: true // BGM 사용 여부
};

/* =====================================================
   Canvas / Constants
===================================================== */
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const CENTER = { x: canvas.width/2, y: canvas.height/2 };
const LEVEL_RADIUS = 400;

/* =====================================================
   Assets (simple SVGs -> drawn via drawImage)
===================================================== */
const ASSETS = {
  player: new Image(),
  enemy: new Image(),
  item1: new Image(),
  item2: new Image(),
  item3: new Image(),
  projectile: new Image()
};
ASSETS.player.src = 'assets/player.svg';
ASSETS.enemy.src  = 'assets/enemy.svg';
ASSETS.item1.src  = 'assets/item1.svg';
ASSETS.item2.src  = 'assets/item2.svg';
ASSETS.item3.src  = 'assets/item3.svg';
ASSETS.projectile.src = 'assets/projectile.svg';

/* =====================================================
   Utils
===================================================== */
// Optimized: use squared distance to avoid sqrt when possible
const distSq = (a,b,c,d)=>{ const dx=a-c,dy=b-d; return dx*dx+dy*dy; };
const dist = (a,b,c,d)=>Math.hypot(a-c,b-d);
const randomDir = ()=>{
  const a=Math.random()*Math.PI*2;
  return {vx:Math.cos(a),vy:Math.sin(a)};
};
// Cache constants
const PLAYER_HALF = 18;
const PLAYER_RADIUS = 18;
const TWO_PI = Math.PI * 2;
const INVINCIBLE_BLINK_THRESHOLD = 2;
const INVINCIBLE_BLINK_INTERVAL = 0.1;

/* =====================================================
   Input
===================================================== */
const keys={};
window.addEventListener('keydown',e=>keys[e.key.toLowerCase()]=true);
window.addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);

/* =====================================================
   AudioSystem
===================================================== */
const AudioSystem={
  bgm:new Audio('assets/bgm.mp3'),
  ctx:null,
  init(){ if(!this.ctx) this.ctx=new (window.AudioContext||window.webkitAudioContext)(); },
  startBGM(){ if(GameState.bgmStarted || !GameState.enableBGM) return; this.bgm.loop=true; this.bgm.volume=0.4; this.bgm.play(); GameState.bgmStarted=true; },
  beep(freq=600,d=0.1){ if(!this.ctx) return; const o=this.ctx.createOscillator(); const g=this.ctx.createGain(); o.frequency.value=freq; g.gain.value=0.15; o.connect(g); g.connect(this.ctx.destination); o.start(); g.gain.exponentialRampToValueAtTime(0.001,this.ctx.currentTime+d); o.stop(this.ctx.currentTime+d); }
};
window.addEventListener('keydown',()=>AudioSystem.init(),{once:true});
window.addEventListener('mousedown',()=>AudioSystem.init(),{once:true});

// --- Start modal + start logic (first-run only) --------------------------------
function startGame(){
  GameState.running = true;
  AudioSystem.init();
  AudioSystem.startBGM();
}

function showStartModal(){
  const sm = document.getElementById('startModal');
  sm.style.display = 'flex';
  sm.innerHTML = `
    <div class="modalCard startModal" role="dialog" aria-modal="true" aria-labelledby="start-title">
      <h1 id="start-title">Black Radius</h1>
      <p>Controls: <strong>W/A/S/D</strong> to move. Avoid enemies and collect items.</p>
      <div class="gameInfo">
        <div class="infoSection">
          <h3>ENEMY</h3>
          <div class="infoImages">
            <img src="assets/enemy.svg" alt="Enemy" class="infoImage" />
          </div>
          <p>적을 피하세요. 닿으면 게임 오버입니다.</p>
        </div>
        <div class="infoSection">
          <h3>ITEMS</h3>
          <div class="itemImages">
            <img src="assets/item1.svg" alt="Shield Item" class="itemImage" />
            <img src="assets/item2.svg" alt="Projectile Item" class="itemImage" />
            <canvas id="item3Canvas" class="itemCanvas" width="32" height="32"></canvas>
          </div>
          <p>아이템을 수집하여 능력을 강화하세요.</p>
        </div>
      </div>
      <div class="controls">
        <button id="startBtn" class="btn primary">Start</button>
        <button id="skipBtn" class="btn ghost">Play without BGM</button>
      </div>
    </div>
  `;
  // item3 canvas 그리기 (rainbow 색상)
  const item3Canvas = document.getElementById('item3Canvas');
  if(item3Canvas){
    const item3Ctx = item3Canvas.getContext('2d');
    // canvas 배경을 투명하게 설정
    item3Ctx.clearRect(0, 0, 32, 32);
    let item3StartTime = Date.now();
    function drawItem3(){
      if(!sm.style.display || sm.style.display === 'none') return;
      const elapsed = (Date.now() - item3StartTime) / 1000;
      const hue = (elapsed * 360) % 360;
      item3Ctx.clearRect(0, 0, 32, 32);
      item3Ctx.fillStyle = `hsl(${hue},100%,50%)`;
      item3Ctx.strokeStyle = 'transparent'; // stroke 제거
      item3Ctx.lineWidth = 0;
      item3Ctx.beginPath();
      item3Ctx.arc(16, 16, 11, 0, Math.PI * 2);
      item3Ctx.fill();
      requestAnimationFrame(drawItem3);
    }
    drawItem3();
  }
  
  const startBtn = document.getElementById('startBtn');
  const skipBtn = document.getElementById('skipBtn');
  startBtn.addEventListener('click', ()=>{
    sm.style.display='none';
    sessionStorage.removeItem('disableBGM'); // Start 버튼을 누르면 BGM 활성화
    startGame();
  });
  skipBtn.addEventListener('click', ()=>{
    sm.style.display='none';
    GameState.enableBGM = false; // BGM 비활성화
    sessionStorage.setItem('disableBGM', 'true'); // BGM 비활성화 상태 저장
    GameState.running = true; // play without BGM
  });
}

// on load: show modal only when not started previously
// If try-again triggered a reload and set the skip flag, start immediately (but still wait
// for a user gesture to initialize/play BGM). Otherwise always show the start modal on load.
if(sessionStorage.getItem('skipStartModalOnReload')){
  sessionStorage.removeItem('skipStartModalOnReload');
  // BGM 비활성화 상태 복원
  if(sessionStorage.getItem('disableBGM') === 'true'){
    GameState.enableBGM = false;
  }
  GameState.running = true;
  const startBgmOnGesture = ()=>{ AudioSystem.init(); AudioSystem.startBGM(); };
  window.addEventListener('keydown', startBgmOnGesture, {once:true});
  window.addEventListener('mousedown', startBgmOnGesture, {once:true});
} else {
  showStartModal();
}
// -----------------------------------------------------------------------------

/* =====================================================
   Player
===================================================== */
const Player={
  x:CENTER.x,y:CENTER.y,
  size:36,
  baseSpeed:200,
  speed:200,
  invincible:0,
  shield:0, // 0-3 스택 가능
  update(dt){
    let dx=0,dy=0;
    if(keys.w)dy--; if(keys.s)dy++; if(keys.a)dx--; if(keys.d)dx++;
    if(dx||dy){ 
      const l=Math.hypot(dx,dy); 
      if(l > 0) { dx/=l; dy/=l; }
      this.x+=dx*this.speed*dt; 
      this.y+=dy*this.speed*dt; 
    }
    const maxDist = LEVEL_RADIUS - PLAYER_HALF;
    const dxFromCenter = this.x - CENTER.x;
    const dyFromCenter = this.y - CENTER.y;
    const d=Math.hypot(dxFromCenter, dyFromCenter);
    if(d > maxDist){ 
      const nx = dxFromCenter / d; 
      const ny = dyFromCenter / d; 
      this.x = CENTER.x + nx * maxDist; 
      this.y = CENTER.y + ny * maxDist; 
    }
    if(this.invincible>0){ 
      this.invincible-=dt; 
      if(this.invincible<=0){ this.speed=this.baseSpeed; } 
    }
  }
};

/* =====================================================
   EntityManager
===================================================== */
const enemies=[];
const items=[];
const projectiles=[];

/* =====================================================
   Spawner
===================================================== */
const Spawner={
  // keep last two spawned item types to avoid 3x same in a row
  lastTwo: [],
  enemy(){ const a=Math.random()*Math.PI*2; const r=LEVEL_RADIUS-24; const d=randomDir(); enemies.push({x:CENTER.x+Math.cos(a)*r,y:CENTER.y+Math.sin(a)*r,vx:d.vx*150,vy:d.vy*150,r:10}); AudioSystem.startBGM(); },
  item(){
    const pickType = ()=>{ const roll=Math.random(); return roll < 0.4 ? 1 : roll < 0.8 ? 2 : 3; };
    let type = pickType();
    // if last two are identical and would form a triple, re-roll (bounded attempts)
    if(this.lastTwo.length >= 2 && this.lastTwo[0] === this.lastTwo[1]){
      let attempts = 0;
      while(type === this.lastTwo[0] && attempts < 10){ type = pickType(); attempts++; }
    }
    const a=Math.random()*Math.PI*2; const r=LEVEL_RADIUS-24; const d=randomDir();
    const itemR = 12; // 모든 아이템 동일한 크기 (diameter 24)
    items.push({x:CENTER.x+Math.cos(a)*r,y:CENTER.y+Math.sin(a)*r,vx:d.vx*120,vy:d.vy*120,r:itemR,type});
    // update recent history
    this.lastTwo.push(type);
    if(this.lastTwo.length > 2) this.lastTwo.shift();
  }
};

// Bounce helper: reflect velocity when entity passes arena boundary
function bounce(ent, r){
  const dx = ent.x - CENTER.x;
  const dy = ent.y - CENTER.y;
  const d = Math.hypot(dx, dy);
  const maxDist = LEVEL_RADIUS - r;
  if(d > maxDist){
    const nx = dx / d;
    const ny = dy / d;
    // 강제로 위치를 경계 안으로 이동
    ent.x = CENTER.x + nx * maxDist;
    ent.y = CENTER.y + ny * maxDist;
    // 속도 반사
    const dot = ent.vx * nx + ent.vy * ny;
    ent.vx -= 2 * dot * nx;
    ent.vy -= 2 * dot * ny;
  }
}

/* =====================================================
   CollisionSystem
   - resolveElastic: perfect elastic collision for equal-mass circular bodies
     swaps normal velocity components, preserves tangential components
     also separates overlapping pairs to avoid sticking
===================================================== */
function resolveElastic(a,b){
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  let d = Math.hypot(dx, dy);
  if(d === 0){ dx = 0.01; dy = 0; d = 0.01; }
  const nx = dx / d, ny = dy / d; // normal unit

  // preserve original speed magnitudes for each body
  const aSpeed = Math.hypot(a.vx, a.vy);
  const bSpeed = Math.hypot(b.vx, b.vy);

  // decompose velocities into normal and tangential components
  const aNormal = a.vx * nx + a.vy * ny;
  const bNormal = b.vx * nx + b.vy * ny;
  const aTangentX = a.vx - aNormal * nx;
  const aTangentY = a.vy - aNormal * ny;
  const bTangentX = b.vx - bNormal * nx;
  const bTangentY = b.vy - bNormal * ny;

  // swap normal components (equal-mass behavior), then renormalize to original speeds
  const aNormalAfter = bNormal;
  const bNormalAfter = aNormal;

  let aNewX = aTangentX + aNormalAfter * nx;
  let aNewY = aTangentY + aNormalAfter * ny;
  let bNewX = bTangentX + bNormalAfter * nx;
  let bNewY = bTangentY + bNormalAfter * ny;

  const aNewLen = Math.hypot(aNewX, aNewY);
  const bNewLen = Math.hypot(bNewX, bNewY);

  if(aSpeed > 0 && aNewLen > 0){ const s = aSpeed / aNewLen; a.vx = aNewX * s; a.vy = aNewY * s; } else { a.vx = 0; a.vy = 0; }
  if(bSpeed > 0 && bNewLen > 0){ const s = bSpeed / bNewLen; b.vx = bNewX * s; b.vy = bNewY * s; } else { b.vx = 0; b.vy = 0; }

  // simple positional correction to prevent overlap
  const overlap = (a.r + b.r) - d;
  if(overlap > 0){ const push = overlap / 2; a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push; }
}

/* =====================================================
   Update Loop
===================================================== */
function update(dt){
  if(!GameState.running) return;
  GameState.elapsed += dt;
  Player.update(dt);

  // move enemies
  enemies.forEach(e=>{ e.x += e.vx * dt; e.y += e.vy * dt; bounce(e, e.r); });

  // move items
  items.forEach(it=>{ it.x += it.vx * dt; it.y += it.vy * dt; bounce(it, it.r); });

  // move projectiles and check projectile->enemy collisions
  projectiles.forEach(p=>{
    p.x += p.vx * dt; p.y += p.vy * dt; bounce(p, p.r);
    const rSum = p.r + 10; // enemy radius is always 10
    const rSumSq = rSum * rSum;
    enemies.forEach(e=>{ 
      if(!e.dead && distSq(p.x,p.y,e.x,e.y) < rSumSq){ 
        e.dead = true; p.dead = true; AudioSystem.beep(1200); 
      }
    });
  });

  // pairwise collisions: enemies <-> enemies
  for(let i=0;i<enemies.length;i++){
    const a = enemies[i];
    if(a.dead) continue;
    const rSum = a.r + 10; // enemy radius is always 10
    const rSumSq = rSum * rSum;
    for(let j=i+1;j<enemies.length;j++){
      const b = enemies[j];
      if(b.dead) continue;
      if(distSq(a.x,a.y,b.x,b.y) < rSumSq) resolveElastic(a,b);
    }
  }

  // pairwise collisions: items <-> items
  for(let i=0;i<items.length;i++){
    const a = items[i];
    if(a.dead) continue;
    for(let j=i+1;j<items.length;j++){
      const b = items[j];
      if(b.dead) continue;
      const rSum = a.r + b.r;
      const rSumSq = rSum * rSum;
      if(distSq(a.x,a.y,b.x,b.y) < rSumSq) resolveElastic(a,b);
    }
  }

  // collisions: items <-> enemies
  for(let i=0;i<items.length;i++){
    const a = items[i];
    if(!a || a.dead) continue;
    const enemyR = 10; // enemy radius is always 10
    for(let j=0;j<enemies.length;j++){
      const b = enemies[j];
      if(!b || b.dead) continue;
      const rSum = a.r + enemyR;
      const rSumSq = rSum * rSum;
      if(distSq(a.x,a.y,b.x,b.y) < rSumSq) resolveElastic(a,b);
    }
  }

  // after pairwise physics, handle interactions with player
  const playerR = PLAYER_RADIUS;
  const playerRSq = playerR * playerR;
  enemies.forEach(e=>{
    const rSum = e.r + playerR;
    const rSumSq = rSum * rSum;
    if(distSq(e.x,e.y,Player.x,Player.y) < rSumSq){
      if(Player.invincible > 0){ e.dead = true; AudioSystem.beep(1000); }
      else if(Player.shield > 0){ Player.shield--; e.dead = true; AudioSystem.beep(300); }
      else endGame();
    }
  });

  items.forEach(it=>{
    const rSum = it.r + playerR;
    const rSumSq = rSum * rSum;
    if(distSq(it.x,it.y,Player.x,Player.y) < rSumSq){
      AudioSystem.beep(800);
      if(it.type===1) { if(Player.shield < 3) Player.shield++; }
      if(it.type===2){ 
        const angleStep = TWO_PI / 8;
        for(let k=0;k<8;k++){ 
          const a = angleStep * k; 
          projectiles.push({x:Player.x,y:Player.y,vx:Math.cos(a)*250,vy:Math.sin(a)*250,r:13}); 
        }
      }
      if(it.type===3){ Player.invincible = 8; Player.speed = 350; }
      it.dead = true;
    }
  });

  // cleanup - optimized: filter is faster for sparse removals
  let eLen = enemies.length;
  for(let i=eLen-1;i>=0;i--) if(enemies[i].dead) enemies.splice(i,1);
  let iLen = items.length;
  for(let i=iLen-1;i>=0;i--) if(items[i].dead) items.splice(i,1);
  let pLen = projectiles.length;
  for(let i=pLen-1;i>=0;i--) if(projectiles[i].dead) projectiles.splice(i,1);
}

/* =====================================================
   RenderSystem
===================================================== */
function draw(){ 
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.beginPath();
  ctx.arc(CENTER.x,CENTER.y,LEVEL_RADIUS,0,TWO_PI);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#fff';
  ctx.stroke();

  ctx.save();
  // Blink warning: when invincible and <= 2s remaining, toggle visibility every 0.1s
  const isInv = Player.invincible > 0;
  let showPlayer = true;
  if(isInv && Player.invincible <= INVINCIBLE_BLINK_THRESHOLD){
    const phase = Math.floor(Player.invincible / INVINCIBLE_BLINK_INTERVAL);
    showPlayer = (phase % 2) === 0; // alternates every 0.1s as invincible counts down
  }

  const PW = 36, PH = 36;
  const playerX = Player.x, playerY = Player.y;
  const playerHalfW = PW/2, playerHalfH = PH/2;
  if(isInv && showPlayer){
    const hue = (GameState.elapsed * 360) % 360;
    // Draw image normally, then overlay a semi-transparent hue rectangle using
    // 'source-atop' so the tint appears on top of the image (not behind it).
    if(ASSETS.player.complete){
      ctx.drawImage(ASSETS.player, playerX - playerHalfW, playerY - playerHalfH, PW, PH);
      ctx.save();
      // tint the image with the current hue
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = `hsla(${hue},100%,50%,0.55)`;
      ctx.fillRect(playerX - playerHalfW, playerY - playerHalfH, PW, PH);
      // subtle tint over player (avoid hard circular fill that creates visible ring)
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `hsla(${hue},100%,50%,0.12)`;
      ctx.fillRect(playerX - playerHalfW, playerY - playerHalfH, PW, PH);
      ctx.restore();
    }
  } else if(isInv && !showPlayer){
    // during blink-off draw player image at 10% opacity instead of ghost rect
    ctx.save();
    ctx.globalAlpha = 0.10; // 10% visible
    if(ASSETS.player.complete) ctx.drawImage(ASSETS.player, playerX - playerHalfW, playerY - playerHalfH, PW, PH);
    ctx.restore();
  } else {
    // normal draw using image (no white stroke when using image)
    if(ASSETS.player.complete) {
      ctx.drawImage(ASSETS.player, playerX - playerHalfW, playerY - playerHalfH, PW, PH);
    }
  }

  if(Player.shield > 0){
    // 스택형 보호막: 각 보호막마다 6px씩 큰 반지름 (34, 40, 46)
    ctx.save();
    ctx.strokeStyle = '#007AFF';
    ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(0,122,255,1)';
    ctx.shadowBlur = 6;
    const baseRadius = 30;
    const radiusIncrement = 6;
    // 외각(가장 큰) 보호막부터 그리기 (3개면 46, 40, 34 순서)
    for(let i = Player.shield - 1; i >= 0; i--){
      const radius = baseRadius + (i * radiusIncrement);
      ctx.beginPath();
      ctx.arc(playerX, playerY, radius, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.restore();
  }
  // additional soft blurred halo when invincible for a smoother glow
  if(isInv){
    const hue = (GameState.elapsed * 360) % 360;
    ctx.save();
    ctx.filter = 'blur(16px)';
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(playerX, playerY, 0, playerX, playerY, 40);
    g.addColorStop(0, `hsla(${hue},100%,70%,0.36)`);
    g.addColorStop(0.6, `hsla(${hue},100%,60%,0.14)`);
    g.addColorStop(1, `hsla(${hue},100%,60%,0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(playerX, playerY, 40, 0, TWO_PI); ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // enemies (use image)
  enemies.forEach(e=>{
    const s = e.r * 2;
    const halfS = s / 2;
    if(ASSETS.enemy.complete) ctx.drawImage(ASSETS.enemy, e.x - halfS, e.y - halfS, s, s);
    else { ctx.fillStyle='red'; ctx.beginPath(); ctx.arc(e.x,e.y,e.r,0,TWO_PI); ctx.fill(); }
  });

  // items (use type-specific images; type 3 reverted to dynamic rainbow fill)
  items.forEach(it=>{
    const s = it.r * 2;
    const halfS = s / 2;
    if(it.type===1){ 
      if(ASSETS.item1.complete) ctx.drawImage(ASSETS.item1, it.x - halfS, it.y - halfS, s, s); 
      else { ctx.fillStyle='#007AFF'; ctx.beginPath(); ctx.arc(it.x,it.y,it.r,0,TWO_PI); ctx.fill(); } 
    }
    else if(it.type===2){ 
      if(ASSETS.item2.complete) ctx.drawImage(ASSETS.item2, it.x - halfS, it.y - halfS, s, s); 
      else { ctx.fillStyle='#34C759'; ctx.beginPath(); ctx.arc(it.x,it.y,it.r,0,TWO_PI); ctx.fill(); } 
    }
    else { // type 3: dynamic rainbow color (reverted)
      ctx.fillStyle = `hsl(${(GameState.elapsed*360)%360},100%,50%)`;
      ctx.strokeStyle = 'transparent';
      ctx.lineWidth = 0;
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.filter = 'none';
      ctx.beginPath(); ctx.arc(it.x,it.y,it.r,0,TWO_PI); ctx.fill();
    }
  });

  // projectiles (use SVG projectile image)
  projectiles.forEach(p=>{
    const s = p.r * 2;
    const halfS = s / 2;
    if(ASSETS.projectile.complete){
      const ang = Math.atan2(p.vy, p.vx);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.drawImage(ASSETS.projectile, -halfS, -halfS, s, s);
      ctx.restore();
    } else { ctx.fillStyle='#34C759'; ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,TWO_PI); ctx.fill(); }
  });
}

/* =====================================================
   Game Loop
===================================================== */
const timerEl = document.getElementById('timer');
let lastTimerUpdate = 0;
function loop(ts){ 
  const t=ts/1000; 
  const dt=Math.min(t-(GameState.last||t), 0.1); // clamp dt to prevent large jumps
  GameState.last=t;
  if(GameState.running){
    GameState.enemyTimer+=dt; GameState.itemTimer+=dt;
    if(GameState.enemyTimer>1){ Spawner.enemy(); GameState.enemyTimer=0; }
    if(GameState.itemTimer>8){ Spawner.item(); GameState.itemTimer=0; }
  }
  update(dt); 
  draw(); 
  // Update timer only every 0.1s to reduce DOM updates
  if(t - lastTimerUpdate >= 0.1){
    timerEl.textContent = format(GameState.elapsed);
    lastTimerUpdate = t;
  }
  requestAnimationFrame(loop); 
}
requestAnimationFrame(loop);

function format(t){ const m=Math.floor(t/60).toString().padStart(2,'0'); const s=Math.floor(t%60).toString().padStart(2,'0'); const ms=Math.floor((t%1)*100).toString().padStart(2,'0'); return `${m}:${s}:${ms}`; }

function endGame(){
  GameState.running = false;
  AudioSystem.bgm.pause();
  const go = document.getElementById('gameOver');
  go.style.display = 'flex';
  go.innerHTML = `
    <div class="modalCard" role="dialog" aria-modal="true" aria-labelledby="go-title">
      <h1 id="go-title">Game Over</h1>
      <p class="go-time">${format(GameState.elapsed)}</p>
      <div class="controls">
        <button id="tryBtn" class="btn primary">Try Again</button>
      </div>
    </div>
  `;

  const tryBtn = document.getElementById('tryBtn');
  tryBtn.addEventListener('click', ()=>{ 
    sessionStorage.setItem('skipStartModalOnReload','true');
    // 현재 BGM 비활성화 상태 저장
    if(!GameState.enableBGM){
      sessionStorage.setItem('disableBGM', 'true');
    } else {
      sessionStorage.removeItem('disableBGM');
    }
    location.reload(); 
  });
}
