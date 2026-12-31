
import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const ASSET = `${import.meta.env.BASE_URL}`;
const characters = [
  { id: "barbarian", name: "Barbarian", description: "Close-range melee • quick strikes", attack: "melee" },
  { id: "archer", name: "Archer", description: "Fast arrows • precise range", attack: "arrow" },
  { id: "mage", name: "Mage", description: "Slow fireballs • area damage", attack: "fireball" }
];

function App() {
  const canvasRef = useRef(null);
  const gameRef = useRef(null);
  const [screen, setScreen] = useState("menu");
  const [selected, setSelected] = useState("barbarian");
  const [hud, setHud] = useState({ lives: 3, bossHp: 5, kills: 0 });
  const [muted, setMuted] = useState(false);
  const touchPointers = useRef({ left: new Set(), right: new Set() });
  const pendingTouches = useRef(new Map());
  const HOLD_TO_MOVE_MS = 300;

  const startMove = (direction, e) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);

    // A short press is a jump. Only a deliberate hold starts walking.
    const touch = { direction, moving: false, timer: null };
    touch.timer = window.setTimeout(() => {
      touch.moving = true;
      touchPointers.current[direction].add(e.pointerId);
      const game = gameRef.current;
      if(game) game.keys[direction === "left" ? "ArrowLeft" : "ArrowRight"] = true;
    }, HOLD_TO_MOVE_MS);
    pendingTouches.current.set(e.pointerId, touch);
  };

  const stopMove = (direction, e) => {
    const touch = pendingTouches.current.get(e.pointerId);
    if(!touch) return;

    window.clearTimeout(touch.timer);
    pendingTouches.current.delete(e.pointerId);

    if(touch.moving) {
      touchPointers.current[touch.direction].delete(e.pointerId);
      const game = gameRef.current;
      if(game) game.keys[touch.direction === "left" ? "ArrowLeft" : "ArrowRight"] =
        touchPointers.current[touch.direction].size > 0;
    } else if(e.type === "pointerup") {
      // Released before the hold threshold: treat it as a tap.
      gameRef.current && (gameRef.current.jumpQueued = true);
    }
  };

  const touchJump = (e) => {
    e.preventDefault();
    gameRef.current && (gameRef.current.jumpQueued = true);
  };

  const touchAttack = (e) => {
    e.preventDefault();
    e.stopPropagation();
    gameRef.current?.attack?.();
  };

  const clearTouchMovement = () => {
    for(const touch of pendingTouches.current.values()) {
      window.clearTimeout(touch.timer);
    }
    pendingTouches.current.clear();
    touchPointers.current.left.clear();
    touchPointers.current.right.clear();
    const game = gameRef.current;
    if(game) {
      game.keys.ArrowLeft = false;
      game.keys.ArrowRight = false;
    }
  };

  useEffect(() => {
    if(screen !== "playing") clearTouchMovement();
  }, [screen]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const W = 960, H = 540;
    const img = {};
    const paths = {
      bg: "graveyard-background.webp", barbarian: "Barbarian.gif", archer: "Archer.gif",
      mage: "Wizard.gif", enemy: "skeleton-enemy.gif", boss: "skeleton-boss.gif",
      pirateBg: "piratebackground.webp", pirateBoss: "pirate-boss-transparent.gif",
      anchor1: "anchor1.png", anchor2: "anchor2.png", anchor3: "anchor3.png"
    };
    let loaded = 0;
    Object.entries(paths).forEach(([key, file]) => {
      img[key] = new Image();
      img[key].src = ASSET + file;
      img[key].onload = () => { loaded++; };
    });

    const game = {
      active: false, last: 0, camera: 0, world: 4200, player: null,
      platforms: [], enemies: [], projectiles: [], effects: [], boss: null,
      keys: {}, jumpQueued: false, lastShot: 0, invuln: 0, spawnTimer: 0, bossOrbTimer: 0,
      onHud: (v) => setHud(v), onScreen: (v) => setScreen(v),
      character: selected, images: img
    };
    gameRef.current = game;

    const makeLevel = () => {
  game.level = 1;
  game.world = 4200;
  // Separate ground sections create gaps and raised terrain.
  game.platforms = [
    {x:0,y:472,w:720,h:90,ground:true},
    {x:790,y:472,w:540,h:90,ground:true},
    {x:1390,y:450,w:590,h:90,ground:true},
    {x:2050,y:472,w:560,h:90,ground:true},
    {x:2670,y:450,w:620,h:90,ground:true},
    {x:3370,y:472,w:830,h:90,ground:true}
  ];

  // Raised ledges and stepped terrain.
  const ledges = [
    [250,390,160],[500,330,140],
    [880,390,170],[1120,325,160],
    [1500,360,150],[1740,300,170],
    [2140,385,170],[2400,320,160],
    [2770,355,170],[3020,295,160],
    [3460,390,160],[3720,330,170]
  ];

  ledges.forEach(([x,y,w]) =>
    game.platforms.push({x,y,w,h:22})
  );

  game.enemies = [];

  // Place skeletons on the surface of a platform.
  const addEnemy = (platform, x, direction=1) => {
    const minX = platform.x + 8;
    const maxX = platform.x + platform.w - 60;

    game.enemies.push({
      x:Math.max(minX,Math.min(maxX,x)),
      y:platform.y-42,
      vx:direction*0.65,
      minX,
      maxX,
      w:34,
      h:42,
      hp:1,
      alive:true,
      state:"walk",
      anim:0,
      death:0
    });
  };

  // Ground enemies.
  addEnemy(game.platforms[0],430);
  addEnemy(game.platforms[1],1050);
  addEnemy(game.platforms[2],1650);
  addEnemy(game.platforms[3],2300);
  addEnemy(game.platforms[4],2900);
  addEnemy(game.platforms[5],3650);

  // Elevated-platform enemies.
  addEnemy(game.platforms[6],300,-1);
  addEnemy(game.platforms[7],540,1);
  addEnemy(game.platforms[8],930,-1);
  addEnemy(game.platforms[9],1160,1);
  addEnemy(game.platforms[10],1530,1);
  addEnemy(game.platforms[11],1780,-1);
  addEnemy(game.platforms[12],2180,1);
  addEnemy(game.platforms[13],2430,-1);
  addEnemy(game.platforms[14],2800,1);
  addEnemy(game.platforms[15],3060,-1);
  addEnemy(game.platforms[16],3490,1);
  addEnemy(game.platforms[17],3750,-1);

  game.projectiles = [];
  game.effects = [];
  game.boss = {x:3890,y:335,w:170,h:137,hp:5,alive:true,anim:0};

  game.player = {
    x:70,y:410,vx:0,vy:0,w:42,h:62,
    face:1,onGround:false,lives:3,hit:0,
    state:"idle",attack:0,anim:0,dead:false
  };

  game.camera=0;
  game.keys={};
  game.jumpQueued=false;
  game.lastShot=0;
  game.invuln=0;
  game.spawnTimer=2.6;
  game.bossOrbTimer=1.8;
  game.active=true;

  game.onHud({lives:3,bossHp:5,kills:0});
  game.onScreen("playing");
};
    const makePirateLevel = () => {
      game.level = 2;
      game.world = 960;
      game.platforms = [
        {x:0,y:480,w:960,h:100,ground:true},
        {x:115,y:365,w:205,h:24},
        {x:378,y:292,w:205,h:24},
        {x:640,y:365,w:205,h:24}
      ];
      game.enemies = [];
      game.projectiles = [];
      game.effects = [];
      game.boss = {x:0,y:0,w:0,h:0,hp:0,alive:false,anim:0};
      game.anchors = [
        {image:"anchor1", label:"ANCHOR 1", angle:-Math.PI/2, radius:205, speed:0.72, spin:0.9, size:54},
        {image:"anchor2", label:"ANCHOR 2", angle:Math.PI/2, radius:145, speed:-1.05, spin:-1.35, size:48},
        {image:"anchor3", label:"ANCHOR 3", angle:0, radius:245, speed:1.48, spin:1.9, size:58}
      ];
      game.levelTime = 60;
      game.player = {
        x:458,y:418,vx:0,vy:0,w:42,h:62,
        face:1,onGround:false,lives:3,hit:0,
        state:"idle",attack:0,anim:0,dead:false
      };
      game.camera = 0;
      game.keys = {};
      game.jumpQueued = false;
      game.lastShot = 0;
      game.invuln = 0;
      game.spawnTimer = 0;
      game.bossOrbTimer = 0;
      game.active = true;
      game.onHud({lives:3,bossHp:0,kills:0,level:2,time:60});
      game.onScreen("playing");
    };

    game.start = makeLevel;
    game.startPirateLevel = makePirateLevel;

    const drawKeyed = (image, sx, sy, sw, sh, dx, dy, dw, dh, keyMode="sheet") => {
      if (!image?.complete || !image.naturalWidth) return false;
      const off = document.createElement("canvas"); off.width=sw; off.height=sh;
      const o=off.getContext("2d",{willReadFrequently:true});
      o.drawImage(image,sx,sy,sw,sh,0,0,sw,sh);
      try {
        const data=o.getImageData(0,0,sw,sh), p=data.data;
        for(let i=0;i<p.length;i+=4){
          const r=p[i],g=p[i+1],b=p[i+2];
          if(keyMode==="sheet"){
            // The uploaded character sheets use a three-tone slate checker/stripe background.
            const neutral=Math.max(r,g,b)-Math.min(r,g,b)<24;
            if(neutral && r>48 && r<105 && g>43 && g<100 && b>52 && b<115) p[i+3]=0;
          } else if(keyMode==="panel"){
            // Remove the dark-purple presentation panel behind the skeleton knight.
            if(r<65 && g<60 && b<78 && Math.max(r,g,b)-Math.min(r,g,b)<25) p[i+3]=0;
          } else if(keyMode==="boss"){
            if(r<95 && g<95 && b<95 && Math.max(r,g,b)-Math.min(r,g,b)<22) p[i+3]=0;
          }
        }
        o.putImageData(data,0,0);
      } catch(e) {}
      ctx.save(); ctx.imageSmoothingEnabled=false;
      ctx.drawImage(off,dx,dy,dw,dh); ctx.restore();
      return true;
    };

    const sprite = (kind, state, x, y, w, h, face=1, anim=0) => {
      const im=img[kind];
      if(!im?.complete || !im.naturalWidth) return false;
      let r;
      if(kind==="barbarian"){
        r = {idle:[180,70,160,165],walk:[385,48,150,165],attack:[585,70,170,170],hit:[370,265,160,155],death:[570,265,165,155]}[state] || [180,70,160,165];
      } else if(kind==="archer"){
        r = {idle:[35,55,110,125],walk:[165,55,110,125],attack:[295,55,110,125],hit:[425,55,110,125],death:[555,55,110,125]}[state] || [35,55,110,125];
      } else if(kind==="mage"){
        r = {idle:[80,130,145,155],walk:[335,130,145,155],attack:[585,130,145,155],hit:[200,290,145,150],death:[470,290,145,150]}[state] || [80,130,145,155];
      } else if(kind==="enemy"){
        r=[72,120,120,150];
      } else if(kind==="boss"){
        r=[0,0,800,860];
      }
      const [sx,sy,sw,sh]=r;
      ctx.save();
      if(face<0){ctx.translate(x+w,y);ctx.scale(-1,1);x=0;y=0;} 
      const ok=drawKeyed(im,sx,sy,sw,sh,x,y,w,h,kind==="enemy"?"panel":kind==="boss"?"boss":"sheet");
      ctx.restore();
      return ok;
    };

    const drawFallbackHero=(x,y,w,h,color="#e5b46c")=>{
      ctx.fillStyle=color;ctx.fillRect(x+12,y+8,18,22);
      ctx.fillStyle="#292536";ctx.fillRect(x+10,y+30,24,22);
      ctx.fillRect(x+8,y+50,10,12);ctx.fillRect(x+26,y+50,10,12);
    };

    const draw = (dt) => {
      ctx.clearRect(0,0,W,H);
      if(game.level === 2) {
        const bg = img.pirateBg;
        if(bg?.complete && bg.naturalWidth) {
          const scale = Math.max(W/bg.naturalWidth, H/bg.naturalHeight);
          const sw = W/scale, sh = H/scale;
          ctx.drawImage(bg,(bg.naturalWidth-sw)/2,(bg.naturalHeight-sh)/2,sw,sh,0,0,W,H);
        } else {
          ctx.fillStyle="#54b7d8";ctx.fillRect(0,0,W,H);
        }

        // Animated pirate boss stays in the distance as scenery.
        const pirate = img.pirateBoss;
        if(pirate?.complete && pirate.naturalWidth) {
          ctx.imageSmoothingEnabled=false;
          ctx.drawImage(pirate,424,94,112,112);
        }
        ctx.fillStyle="#fff";ctx.textAlign="center";ctx.font="bold 15px monospace";
        ctx.shadowColor="#24303b";ctx.shadowBlur=4;
        ctx.fillText("PIRATE BOSS",480,88);
        ctx.shadowBlur=0;

        // Three wooden ledges, with a plank-and-beam treatment.
        game.platforms.forEach((pl,i)=>{
          if(pl.ground) return;
          ctx.fillStyle="#57351f";ctx.fillRect(pl.x,pl.y,pl.w,pl.h);
          ctx.fillStyle="#a66b36";ctx.fillRect(pl.x,pl.y,pl.w,6);
          ctx.fillStyle="#d29a58";ctx.fillRect(pl.x+4,pl.y+7,pl.w-8,3);
          for(let bx=pl.x+22;bx<pl.x+pl.w;bx+=48){
            ctx.fillStyle="#714323";ctx.fillRect(bx,pl.y+2,3,pl.h-3);
            ctx.fillStyle="#e0ad6a";ctx.fillRect(bx+8,pl.y+12,4,4);
          }
          ctx.fillStyle="#704323";ctx.fillRect(pl.x+12,pl.y+pl.h,10,18);
          ctx.fillRect(pl.x+pl.w-22,pl.y+pl.h,10,18);
        });
        // Ground deck.
        ctx.fillStyle="#714323";ctx.fillRect(0,480,W,60);
        ctx.fillStyle="#b77a3f";ctx.fillRect(0,480,W,7);
        for(let x=0;x<W;x+=58){
          ctx.fillStyle="#4d2d1b";ctx.fillRect(x,488,3,52);
          ctx.fillStyle="#d29a58";ctx.fillRect(x+12,500,5,5);
        }

        // Anchors orbit the arena and rotate independently.
        game.anchors.forEach(a=>{
          const ax=480+Math.cos(a.angle)*a.radius;
          const ay=270+Math.sin(a.angle)*a.radius*0.56;
          const anchor=img[a.image];
          if(anchor?.complete && anchor.naturalWidth){
            ctx.save();ctx.translate(ax,ay);ctx.rotate(a.angle*a.spin);
            ctx.imageSmoothingEnabled=false;
            ctx.drawImage(anchor,-a.size/2,-a.size/2,a.size,a.size);
            ctx.restore();
          }
          ctx.fillStyle="#fff";ctx.font="10px monospace";ctx.textAlign="center";
          ctx.shadowColor="#26313b";ctx.shadowBlur=3;
          ctx.fillText(a.label,ax,ay-a.size/2-7);ctx.shadowBlur=0;
        });

        const p=game.player;
        if(p){
          if(p.hit>0 && Math.floor(p.hit*18)%2===0) ctx.globalAlpha=.35;
          sprite(game.character,p.state,p.x-13,p.y-16,68,82,p.face,p.anim) || drawFallbackHero(p.x,p.y,p.w,p.h);
          ctx.globalAlpha=1;
        }

        // White countdown clock, kept legible over the background.
        const secs=Math.max(0,Math.ceil(game.levelTime));
        ctx.textAlign="center";ctx.font="bold 25px monospace";
        ctx.fillStyle="#fff";ctx.shadowColor="#18222c";ctx.shadowBlur=5;
        ctx.fillText(`TIME ${String(Math.floor(secs/60)).padStart(2,"0")}:${String(secs%60).padStart(2,"0")}`,480,38);
        ctx.shadowBlur=0;
        ctx.fillStyle="rgba(20,17,28,.65)";ctx.fillRect(14,12,270,30);
        ctx.fillStyle="#fff";ctx.font="12px monospace";ctx.textAlign="left";
        ctx.fillText("← → MOVE   ↑ JUMP",24,32);
        return;
      }
      // Parallax graveyard background.
      if(img.bg?.complete && img.bg.naturalWidth){
        ctx.drawImage(img.bg,0,0,480,270,0,0,W,H);
        ctx.globalAlpha=.45;ctx.drawImage(img.bg,0,0,480,270, -game.camera*.18%W,0,W,H);ctx.globalAlpha=1;
      } else {ctx.fillStyle="#252333";ctx.fillRect(0,0,W,H);}
      ctx.save();ctx.translate(-game.camera,0);
      // distant mist and moonlit atmosphere
      ctx.fillStyle="rgba(24,20,35,.20)";ctx.fillRect(game.camera,0,W,H);
      // Platforms and graveyard stonework
      game.platforms.forEach((p)=>{
        if(p.ground){
          ctx.fillStyle="#25202c";ctx.fillRect(p.x,p.y,p.w,p.h);
          ctx.fillStyle="#435b3b";ctx.fillRect(p.x,p.y,p.w,8);
          for(let x=p.x;x<p.x+p.w;x+=34){ctx.fillStyle=(Math.floor(x/34)%2?"#51424b":"#5d4b50");ctx.fillRect(x,p.y+10,31,18);ctx.fillStyle="#332d39";ctx.fillRect(x,p.y+30,31,3);}
        } else {
          ctx.fillStyle="#55515e";ctx.fillRect(p.x,p.y,p.w,p.h);
          ctx.fillStyle="#918b91";ctx.fillRect(p.x,p.y,p.w,5);
          ctx.fillStyle="#373440";ctx.fillRect(p.x+4,p.y+6,p.w-8,p.h-7);
          for(let x=p.x+20;x<p.x+p.w;x+=48){ctx.fillStyle="#716b75";ctx.fillRect(x,p.y+7,2,10);}
        }
      });
      // Enemy patrols
      game.enemies.forEach(e=>{
        if(!e.alive) {
          if(e.death<.5){ctx.globalAlpha=1-e.death*2;sprite("enemy","death",e.x-8,e.y-16,52,60,e.vx>0?1:-1,e.anim);ctx.globalAlpha=1;}
          return;
        }
        sprite("enemy","walk",e.x-8,e.y-18,52,60,e.vx>0?1:-1,e.anim) || drawFallbackHero(e.x,e.y,34,42,"#ded4ad");
      });
      // Boss encounter
      if(game.boss?.alive){
        sprite("boss","idle",game.boss.x,game.boss.y,game.boss.w,game.boss.h,1,game.boss.anim);
        ctx.fillStyle="#211d2a";ctx.fillRect(game.boss.x+25,game.boss.y-18,120,9);
        ctx.fillStyle="#a83f52";ctx.fillRect(game.boss.x+25,game.boss.y-18,120*(game.boss.hp/5),9);
      }
      // Player projectiles and melee effect
      game.projectiles.forEach(p=>{
        if(p.type==="arrow"){ctx.fillStyle="#d7c18d";ctx.fillRect(p.x,p.y,24,4);ctx.fillStyle="#e7e1d0";ctx.fillRect(p.x+(p.vx>0?20:0),p.y-2,5,8);}
        else if(p.type==="fireball"){ctx.fillStyle="#ff9b36";ctx.beginPath();ctx.arc(p.x,p.y,12,0,Math.PI*2);ctx.fill();ctx.fillStyle="#fff0a1";ctx.beginPath();ctx.arc(p.x,p.y,6,0,Math.PI*2);ctx.fill();}
        else {ctx.fillStyle="#15121d";ctx.beginPath();ctx.arc(p.x,p.y,12,0,Math.PI*2);ctx.fill();ctx.fillStyle="#69616d";ctx.beginPath();ctx.arc(p.x-3,p.y-3,4,0,Math.PI*2);ctx.fill();}
      });
      game.effects.forEach(e=>{ctx.globalAlpha=Math.max(0,1-e.t/.35);ctx.strokeStyle="#ffd27c";ctx.lineWidth=5;ctx.beginPath();ctx.arc(e.x,e.y,16+e.t*55,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;});
      const p=game.player;
      if(p){
        if(p.hit>0 && Math.floor(p.hit*18)%2===0) ctx.globalAlpha=.35;
        sprite(game.character,p.state,p.x-13,p.y-16,68,82,p.face,p.anim) || drawFallbackHero(p.x,p.y,p.w,p.h);
        ctx.globalAlpha=1;
      }
      ctx.restore();
      // Controls hint
      ctx.fillStyle="rgba(20,17,28,.65)";ctx.fillRect(14,12,310,34);
      ctx.fillStyle="#f5e9cf";ctx.font="13px monospace";ctx.fillText("← → MOVE     ↑ JUMP     SPACE ATTACK",25,34);
    };

    const damagePlayer=()=>{
      const p=game.player;if(!p||p.hit>0)return;
      p.lives--;p.hit=1.25;p.vy=-6;
      game.onHud({lives:p.lives,bossHp:game.boss.hp,kills:game.enemies.filter(e=>!e.alive).length});
      if(p.lives<=0){game.active=false;game.onScreen("lost");}
    };
    const damageBoss=()=>{
      if(!game.boss.alive)return;
      game.boss.hp--;
      game.effects.push({x:game.boss.x+75,y:game.boss.y+70,t:0});
      game.onHud({lives:game.player.lives,bossHp:game.boss.hp,kills:game.enemies.filter(e=>!e.alive).length});
      if(game.boss.hp<=0){game.boss.alive=false;game.active=false;game.onScreen("level1won");}
    };
    const attack=()=>{
      const p=game.player;if(!game.active||p.attack>0)return;
      const now=performance.now()/1000;
      if(game.character==="barbarian"){
        p.attack=.38;
        game.effects.push({x:p.x+p.face*48,y:p.y+25,t:0,melee:true,face:p.face});
        if(game.boss.alive && Math.abs((p.x+p.face*55)-game.boss.x)<115)damageBoss();
        game.enemies.forEach(e=>{if(e.alive&&Math.abs((p.x+p.face*45)-e.x)<65){e.alive=false;e.death=0;}});
      } else if(game.character==="archer"){
        if(now-game.lastShot<.22)return;p.attack=.22;game.lastShot=now;
        game.projectiles.push({type:"arrow",x:p.x+p.face*35,y:p.y+24,vx:p.face*10,vy:0,life:1.3});
      } else {
        if(now-game.lastShot<1.05)return;p.attack=.65;game.lastShot=now;
        game.projectiles.push({type:"fireball",
  x:p.x+p.face*35,
  y:p.y+24,
  startY:p.y+24,
  vx:p.face*5,
  vy:0,
  life:1.8
});
      }
    };

    game.attack = attack;

    const update=(dt)=>{
      if(!game.active)return;
      const p=game.player;
      p.anim+=dt*9;
      p.hit=Math.max(0,p.hit-dt);p.attack=Math.max(0,p.attack-dt);
      p.vx=0;
      if(game.keys.ArrowLeft){p.vx=-3.1;p.face=-1;}
      if(game.keys.ArrowRight){p.vx=3.1;p.face=1;}
      p.x=Math.max(0,Math.min(game.world-p.w,p.x+p.vx));
      if(game.jumpQueued && p.onGround){p.vy=-10.8;p.onGround=false;}
      game.jumpQueued=false;
      p.vy=Math.min(12,p.vy+.52);
      const oldY=p.y;p.y+=p.vy;p.onGround=false;
      game.platforms.forEach(pl=>{
        if(p.x+p.w>pl.x&&p.x<pl.x+pl.w&&oldY+p.h<=pl.y+8&&p.y+p.h>=pl.y&&p.vy>=0){p.y=pl.y-p.h;p.vy=0;p.onGround=true;}
      });
      if(p.y>H+80)damagePlayer();
      p.state=p.hit>0?"hit":p.attack>0?"attack":p.vx!==0?"walk":"idle";

      if(game.level === 2) {
        game.levelTime = Math.max(0, game.levelTime-dt);
        game.anchors.forEach(a=>{
          a.angle += a.speed*dt;
          const ax=480+Math.cos(a.angle)*a.radius;
          const ay=270+Math.sin(a.angle)*a.radius*0.56;
          const px=p.x+p.w/2, py=p.y+p.h/2;
          if(p.hit<=0 && Math.hypot(px-ax,py-ay)<a.size*0.58+22) damagePlayer();
        });
        game.camera=0;
        game.onHud({lives:p.lives,bossHp:0,kills:0,level:2,time:game.levelTime});
        if(game.levelTime<=0 && game.active) {
          game.active=false;
          game.onScreen("level2won");
        }
        return;
      }

      game.enemies.forEach(e=>{
  if(!e.alive){
    e.death+=dt;
    return;
  }

  e.anim += dt * 8;
e.x += e.vx * dt * 60;

if(e.x <= e.minX) {
  e.x = e.minX;
  e.vx = Math.abs(e.vx);
} else if(e.x >= e.maxX) {
  e.x = e.maxX;
  e.vx = -Math.abs(e.vx);
}

  // Check actual overlap between player and skeleton.
  const overlapping =
    p.x < e.x+e.w &&
    p.x+p.w > e.x &&
    p.y < e.y+e.h &&
    p.y+p.h > e.y;

  if(overlapping){
    // A stomp only works when falling onto the skeleton.
    if(p.vy>0 && oldY+p.h<=e.y+14){
      e.alive=false;
      e.death=0;
      p.vy=-7;
      p.y=e.y-p.h;
    } else {
      damagePlayer();
    }
  }
});
      game.projectiles.forEach(pr=>{
        pr.x += pr.vx;

if(pr.type === "fireball") {
  pr.y = pr.startY;
} else {
  pr.y += pr.vy;
}

pr.life -= dt;
        if(pr.type==="orb"){
          if(Math.hypot(pr.x-(p.x+p.w/2),pr.y-(p.y+p.h/2))<27){pr.life=0;damagePlayer();}
        } else {
          game.enemies.forEach(e=>{if(e.alive&&Math.abs(pr.x-e.x)<28&&Math.abs(pr.y-e.y)<35){e.alive=false;e.death=0;pr.life=0;}});
          if(game.boss.alive&&Math.abs(pr.x-(game.boss.x+80))<100&&Math.abs(pr.y-(game.boss.y+70))<90){
            pr.life=0;
            if(pr.type==="arrow")damageBoss();
            else {damageBoss();game.effects.push({x:pr.x,y:pr.y,t:0});}
          }
        }
      });
      game.projectiles=game.projectiles.filter(pr=>pr.life>0&&pr.x>-100&&pr.x<game.world+100);
      game.effects.forEach(e=>e.t+=dt);game.effects=game.effects.filter(e=>e.t<.35);
      game.boss.anim+=dt*3;
      if(game.boss.alive){
        game.bossOrbTimer-=dt;
        if(game.bossOrbTimer<=0){
          game.projectiles.push({type:"orb",x:game.boss.x+35,y:game.boss.y+78,vx:-3.7,vy:(p.y<game.boss.y?-.4:.4),life:3});
          game.bossOrbTimer=2.1;
        }
        game.spawnTimer-=dt;
        if(game.spawnTimer<=0){
          const nearbyPlatforms = game.platforms.filter(pl =>
  pl.x < game.boss.x-100 &&
  pl.x+pl.w > game.boss.x-520
);

const pl = nearbyPlatforms[
  Math.floor(Math.random()*nearbyPlatforms.length)
];

if(pl){
  const minX=pl.x+8;
  const maxX=pl.x+pl.w-42;
  const sx=Math.max(minX,Math.min(maxX,game.boss.x-230));

  game.enemies.push({
    x:sx,
    y:pl.y-60,
    vx:-0.8,
    minX,
    maxX,
    w:34,
    h:42,
    hp:1,
    alive:true,
    state:"walk",
    anim:0,
    death:0
  });
}
          game.spawnTimer=4.3;
        }
      }
      game.camera=Math.max(0,Math.min(game.world-W,p.x-W*.38));
      if(p.x>game.boss.x-210)game.camera=Math.min(game.world-W,game.boss.x-W*.78);
      game.onHud({lives:p.lives,bossHp:game.boss.hp,kills:game.enemies.filter(e=>!e.alive).length});
    };

    let raf;
    const loop=(t)=>{
      const dt=Math.min(.033,(t-game.last)/1000||0);game.last=t;
      update(dt);draw(dt);raf=requestAnimationFrame(loop);
    };
    raf=requestAnimationFrame(loop);

    const keydown=(e)=>{
      if(["ArrowLeft","ArrowRight","ArrowUp","Space"].includes(e.code))e.preventDefault();
      game.keys[e.code==="Space"?"Space":e.code]=true;
      if(e.code==="ArrowUp" && !e.repeat)game.jumpQueued=true;
      if(e.code==="Space")attack();
    };
    const keyup=(e)=>{game.keys[e.code==="Space"?"Space":e.code]=false;};
    window.addEventListener("keydown",keydown);window.addEventListener("keyup",keyup);
    return ()=>{cancelAnimationFrame(raf);window.removeEventListener("keydown",keydown);window.removeEventListener("keyup",keyup);game.active=false;};
  }, [selected]);

  const begin = () => {
    clearTouchMovement();
    if(gameRef.current) gameRef.current.keys = {};
    gameRef.current?.start();
  };
  return <main className="app">
    <header><div className="brand"><span className="sigil">✥</span><div><div className="eyebrow">A SIDE-SCROLLING ADVENTURE</div><h1>GRAVEYARD QUEST</h1></div></div><div className="header-note">THREE LIVES. ONE HAUNTED ROAD.</div></header>
    <section className="stage">
      <canvas ref={canvasRef} width="960" height="540" />
      {screen==="menu" && <div className="overlay">
        <div className="panel title-panel"><div className="eyebrow">THE DEAD HAVE RISEN</div><h2>Choose Your Hero</h2><p>Cross the haunted graveyard. Survive the skeleton horde. Defeat the Warden.</p>
          <div className="choices">{characters.map(c=><button key={c.id} className={"choice "+(selected===c.id?"selected":"")} onClick={()=>setSelected(c.id)}>
            <div className={"portrait "+c.id}>{c.id==="barbarian"?"⚔":c.id==="archer"?"➶":"✧"}</div><strong>{c.name}</strong><small>{c.description}</small>
          </button>)}</div>
          <button className="primary" onClick={begin}>BEGIN ADVENTURE</button>
        </div>
      </div>}
      {screen==="playing" && <>
        <div className="hud"><span>♥ {hud.lives} LIVES</span>{hud.level===2 ? <span>LEVEL 2 · SURVIVE THE ANCHORS</span> : <><span>☠ {hud.kills} SKELETONS</span><span className="boss-hud">WARDEN {hud.bossHp}/5</span></>}</div>
        <div className="touch-controls" aria-label="Touch game controls" onPointerDown={touchJump}>
          <div
            className="touch-move touch-move-left"
            aria-label="Hold to move left"
            onPointerDown={(e)=>startMove("left",e)}
            onPointerUp={(e)=>stopMove("left",e)}
            onPointerCancel={(e)=>stopMove("left",e)}
            onLostPointerCapture={(e)=>stopMove("left",e)}
          />
          <div
            className="touch-move touch-move-right"
            aria-label="Hold to move right"
            onPointerDown={(e)=>startMove("right",e)}
            onPointerUp={(e)=>stopMove("right",e)}
            onPointerCancel={(e)=>stopMove("right",e)}
            onLostPointerCapture={(e)=>stopMove("right",e)}
          />
          <div className="touch-action-buttons">
            <button className="touch-button attack-button" aria-label="Attack" onPointerDown={touchAttack}>ATTACK</button>
          </div>
        </div>
      </>}
      {screen==="level1won" && <div className="overlay"><div className="panel result"><div className="eyebrow">LEVEL 1 COMPLETE</div><h2>THE WARDEN FALLS!</h2><p>The graveyard is behind you. A pirate arena awaits.</p><button className="primary" onClick={()=>gameRef.current?.startPirateLevel?.()}>ENTER LEVEL 2</button></div></div>}
      {screen==="level2won" && <div className="overlay"><div className="panel result"><div className="eyebrow">LEVEL 2 COMPLETE</div><h2>YOU SURVIVED!</h2><p>You outlasted all three spinning anchors.</p><button className="primary" onClick={()=>setScreen("menu")}>BACK TO HERO SELECT</button></div></div>}
      {screen==="lost" && <div className="overlay"><div className="panel result"><div className="eyebrow">THE DEAD CLAIM ANOTHER</div><h2>GAME OVER</h2><p>Your three lives are gone. The graveyard awaits another attempt.</p><button className="primary" onClick={()=>setScreen("menu")}>BACK TO HERO SELECT</button></div></div>}
    </section>
    <footer><span>MOVE: ← → / HOLD SCREEN SIDES</span><span>JUMP: ↑ / TAP ANYWHERE</span><span>ATTACK: SPACE / TAP ATTACK</span><span>DEFEAT THE WARDEN: 5 HITS</span></footer>
  </main>;
}
createRoot(document.getElementById("root")).render(<App />);
