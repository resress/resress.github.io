(() => {
  'use strict';

  const W = 16;
  const H = 10;
  const TILE = 40;
  const families = ['葉芽獸','齒輪獸','泡泡獸','石像獸','水晶獸','星影獸'];
  const familyIndex = stage => Math.floor(stage / 3) % families.length;
  const layouts = [
    ['晨露林徑','forest','3,2 4,2 11,3 11,4 6,6 7,6'],
    ['花果小鎮','town','4,3 4,4 5,4 9,2 9,3 12,6'],
    ['清泉診所','clinic','5,2 5,3 10,5 10,6 11,6 3,7'],
    ['藍帆港灣','harbor','3,4 4,4 5,4 10,2 11,2 9,6'],
    ['橡果營地','forest','5,3 6,3 6,4 10,6 11,6 12,6'],
    ['風車廣場','town','3,6 4,6 4,7 9,3 10,3 11,3'],
    ['彩虹照護站','clinic','3,3 4,3 7,2 7,3 10,6 10,7'],
    ['潮聲碼頭','harbor','3,2 3,3 8,5 9,5 10,5 12,7'],
    ['星徽城門','castle','4,2 5,2 6,2 9,7 10,7 11,7'],
    ['嫩芽森林','forest','3,5 4,5 4,6 9,2 10,2 11,2'],
    ['鈴蘭市集','town','5,2 6,2 6,3 8,6 9,6 9,7'],
    ['白雲診療室','clinic','3,7 4,7 8,3 8,4 11,6 12,6'],
    ['貝殼海灣','harbor','3,2 4,2 5,2 10,5 11,5 12,5'],
    ['松鼠丘陵','forest','4,4 4,5 7,6 8,6 11,2 11,3'],
    ['日光街道','town','3,6 5,2 5,3 9,3 9,4 12,7'],
    ['綠葉健康站','clinic','4,2 4,3 8,7 9,7 11,5 11,6'],
    ['金砂渡口','harbor','3,3 3,4 7,2 8,2 10,6 11,6'],
    ['守護者王城','castle','3,2 4,2 5,2 10,7 11,7 12,7']
  ];
  const point = (x,y) => ({x,y});
  const key = (x,y) => x + ',' + y;

  function getMap(stageIndex, boss, monsterCount) {
    const index = Math.max(0, Math.trunc(stageIndex) || 0);
    const [name,theme,obstacles] = layouts[index % layouts.length];
    const isBoss = boss ?? (index === 8 || index === 17);
    const limit = isBoss ? 2 : 5;
    const count = Math.max(1, Math.min(limit, Math.trunc(monsterCount) || limit));
    const variant = index % layouts.length;
    const routeY = 3 + variant % 4;
    const branchX = 6 + Math.floor(variant / 4) % 5;
    const spawn = point(2, 4 + variant % 3);
    const exit = point(13 + variant % 2, routeY);
    const bigBoss = point(exit.x, routeY > 4 ? routeY - 2 : routeY + 2);
    const shop = point(2 + variant % 2, variant % 4 < 2 ? 2 : 7);
    const positions = isBoss
      ? [point(branchX, routeY),point(10 + variant % 3, routeY + 1)]
      : [
        point(4 + variant % 3, routeY),
        point(branchX, 2 + variant % 2),
        point(7 + variant % 3, 7),
        point(10 + variant % 2, routeY + 1),
        point(12, 2 + variant % 2)
      ];
    const protectedTiles = new Set([spawn,exit,shop,...positions].map(({x,y}) => key(x,y)));
    const lanes = new Set();
    function route(from,to) {
      for (let x=Math.min(from.x,to.x);x<=Math.max(from.x,to.x);x++) lanes.add(key(x,from.y));
      for (let y=Math.min(from.y,to.y);y<=Math.max(from.y,to.y);y++) lanes.add(key(to.x,y));
    }
    const junction = point(branchX,routeY);
    route(spawn,junction);
    route(junction,exit);
    route(exit,bigBoss);
    route(shop,point(shop.x,spawn.y));
    route(point(shop.x,spawn.y),spawn);
    for (const position of positions) route(junction,position);
    return {
      name,theme,boss:isBoss,stage:index,family:families[familyIndex(index)],lanes,
      blocked:new Set(obstacles.split(' ').filter(tile => !protectedTiles.has(tile) && !lanes.has(tile))),
      spawn,exit,shop,bigBoss,
      monsters:positions.slice(0,count)
    };
  }

  function getCamp() {
    const lanes = new Set();
    const npcs = [
      {id:'tf',name:'是非',x:3,y:3},
      {id:'mc',name:'選擇',x:6,y:3},
      {id:'check',name:'勾選',x:9,y:3},
      {id:'mark',name:'圈叉',x:12,y:3}
    ];
    for (let x=2;x<=13;x++) lanes.add(key(x,5));
    for (const {x} of npcs) {
      for (let y=3;y<=5;y++) lanes.add(key(x,y));
    }
    lanes.add(key(2,6));
    lanes.add(key(13,6));
    return {
      name:'守護者練習營地',theme:'town',camp:true,stage:18,lanes,
      blocked:new Set(['5,7','6,7','9,7','10,7','4,2','11,2']),
      spawn:point(2,6),exit:point(13,6),monsters:[],npcs
    };
  }

  function canWalk(map,x,y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    const radius = 0.21;
    for (const px of [x-radius,x+radius]) {
      for (const py of [y-radius,y+radius]) {
        const tx = Math.round(px);
        const ty = Math.round(py);
        if (tx < 1 || ty < 1 || tx >= W-1 || ty >= H-1 || map.blocked.has(key(tx,ty))) return false;
      }
    }
    return true;
  }

  const palettes = [
    {base:'#b9d5a2',shade:'#668e70',road:'#e8d0a2',rim:'#b7a37d'},
    {base:'#d9d1a4',shade:'#8eaa87',road:'#edce9e',rim:'#bd9e75'},
    {base:'#b9d8c3',shade:'#609996',road:'#f1d9b0',rim:'#b8ab86'},
    {base:'#c9c2ad',shade:'#8b9688',road:'#e7caaa',rim:'#b19d8a'},
    {base:'#c5c6d6',shade:'#8e9cad',road:'#e5d4be',rim:'#b6a6ae'},
    {base:'#c6c9c1',shade:'#8c9b9c',road:'#ebd4b1',rim:'#b7a28b'}
  ];
  const directions = ['down','left','right','up'];
  const wornRows = {'boots':0,'hat':1,'cape':2,'goggles':3,'shield':4,'wand':5,'wind-boots':6,'star-cape':7,'tower-shield':8};
  const npcColumns = {tf:0,mc:1,check:2,mark:3};

  function draw(canvas,map,player,view = {}) {
    const ctx = canvas.getContext('2d');
    if (canvas.width !== W*TILE*2) canvas.width = W*TILE*2;
    if (canvas.height !== H*TILE*2) canvas.height = H*TILE*2;
    ctx.setTransform(2,0,0,2,0,0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const art = window.HealthArt;
    const elapsed = view.elapsed || 0;
    const region = map.camp ? 1 : familyIndex(map.stage);
    const palette = palettes[region];
    const width = W*TILE;
    const height = H*TILE;
    const foot = p => ({x:(p.x+.5)*TILE,y:(p.y+.5)*TILE+11});
    const actors = map.monsters.map((p,i) => ({...p,kind:'monster',i}));
    for (const npc of map.npcs || []) actors.push({...npc,kind:'npc'});
    if (map.bigBoss && view.bigBoss === true) actors.push({...map.bigBoss,kind:'majorBoss'});
    actors.push({...player,kind:'hero'});
    const signs = [];

    function ellipse(x,y,rx,ry,color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
      ctx.fill();
    }
    function roundRect(x,y,w,h,r) {
      const radius = Math.min(r,w/2,h/2);
      ctx.beginPath();
      ctx.moveTo(x+radius,y);
      ctx.arcTo(x+w,y,x+w,y+h,radius);
      ctx.arcTo(x+w,y+h,x,y+h,radius);
      ctx.arcTo(x,y+h,x,y,radius);
      ctx.arcTo(x,y,x+w,y,radius);
      ctx.closePath();
    }
    function plaque(text,x,y,w,ink='#345b58',focus=false) {
      ctx.save();
      ctx.shadowColor = '#314f4133';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;
      roundRect(x-w/2,y,w,21,7);
      ctx.fillStyle = focus ? '#fff7d6' : '#fff9e9f5';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = focus ? 1.7 : 1;
      ctx.strokeStyle = focus ? '#d69c4e' : '#aebfaf';
      ctx.stroke();
      ctx.font = 'bold 12px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ink;
      ctx.fillText(text,x,y+11,w-8);
      ctx.restore();
    }
    function groundShadow(p,size=26) {
      const q = foot(p);
      ellipse(q.x,q.y+1,size/2,4,'#345c4a22');
      ellipse(q.x,q.y,size/2.7,2.6,'#345c4a16');
    }
    function focusRing(p,focused,color='#e8be62',size=31) {
      if (!focused) return;
      const q = foot(p);
      ctx.save();
      const pulse = .85 + Math.sin(elapsed*3)*.1;
      ctx.globalAlpha = pulse;
      ctx.lineWidth = 2;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.ellipse(q.x,q.y+1,size/2,6,0,0,Math.PI*2);
      ctx.stroke();
      ellipse(q.x-19,q.y-4,2,2,'#fff6c1');
      ellipse(q.x+19,q.y-6,1.6,1.6,'#fff6c1');
      ctx.restore();
    }
    function imageCell(image,col,row,cellW,cellH,p,w,h,anchorX,anchorY,offsetY=0) {
      const q = foot(p);
      ctx.drawImage(image,col*cellW,row*cellH,cellW,cellH,
        q.x-anchorX/cellW*w,q.y-anchorY/cellH*h+offsetY,w,h);
    }
    function prop(col,row,p,w,h,alpha=1) {
      ctx.save();
      ctx.globalAlpha *= alpha;
      imageCell(art.images.props,col,row,160,192,p,w,h,80,176);
      ctx.restore();
    }

    ctx.clearRect(0,0,width,height);
    ctx.fillStyle = '#e7eee1';
    ctx.fillRect(0,0,width,height);
    if (!art || art.status !== 'ready') {
      const mist = ctx.createLinearGradient(0,0,width,height);
      mist.addColorStop(0,'#e9f1e4');
      mist.addColorStop(1,'#fff1d8');
      ctx.fillStyle = mist;
      ctx.fillRect(0,0,width,height);
      ctx.fillStyle = '#4c7669';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 21px "Microsoft JhengHei", sans-serif';
      ctx.fillText(art?.status === 'error' ? '繪本圖片載入未完成' : '繪本世界準備中…',width/2,height/2);
      return;
    }

    // Every painted ground tile and every road uses the original collision grid.
    ctx.fillStyle = palette.base;
    ctx.fillRect(0,0,width,height);
    for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
      ctx.drawImage(art.images.terrain,(region%3)*128,Math.floor(region/3)*128,128,128,x*TILE,y*TILE,TILE,TILE);
    }
    const sunlight = ctx.createLinearGradient(0,0,width,height);
    sunlight.addColorStop(0,'#fff7ce20');
    sunlight.addColorStop(.65,'#ffffff00');
    sunlight.addColorStop(1,'#668c8a13');
    ctx.fillStyle = sunlight;
    ctx.fillRect(0,0,width,height);

    function roadLayer(stroke,size) {
      ctx.strokeStyle = stroke;
      ctx.fillStyle = stroke;
      ctx.lineWidth = size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (const tile of map.lanes) {
        const [x,y] = tile.split(',').map(Number);
        const cx=(x+.5)*TILE,cy=(y+.5)*TILE+5;
        if (map.lanes.has(key(x+1,y))) {ctx.moveTo(cx,cy);ctx.lineTo(cx+TILE,cy);}
        if (map.lanes.has(key(x,y+1))) {ctx.moveTo(cx,cy);ctx.lineTo(cx,cy+TILE);}
      }
      ctx.stroke();
      for (const tile of map.lanes) {
        const [x,y] = tile.split(',').map(Number);
        ellipse((x+.5)*TILE,(y+.5)*TILE+5,size/2,size/2,stroke);
      }
    }
    roadLayer(palette.rim+'58',35);
    roadLayer(palette.road,30);
    roadLayer('#fff8df24',23);
    for (const tile of map.lanes) {
      const [x,y] = tile.split(',').map(Number);
      const seed = (x*19+y*31+map.stage*7)%29;
      const cx=(x+.5)*TILE,cy=(y+.5)*TILE+5;
      ellipse(cx-8+seed%7,cy-6+seed%9,2.6,1,'#fdf5df80');
      ellipse(cx+5+seed%4,cy+5-seed%7,1.6,.8,'#aa8b6340');
    }

    // Small low plants decorate open grass without implying extra collision tiles.
    const anchors = [...actors,map.exit,...(map.shop ? [map.shop] : [])];
    for (let y=1;y<H-1;y++) for (let x=1;x<W-1;x++) {
      const seed = (x*23+y*17+map.stage*11)%37;
      if (seed%9 || map.lanes.has(key(x,y)) || map.blocked.has(key(x,y))) continue;
      if (anchors.some(p => Math.hypot(p.x-x,p.y-y)<1.1)) continue;
      prop(seed%2 ? 5 : 4,1,{x:x+.12,y:y-.17},seed%2 ? 19 : 23,seed%2 ? 23 : 27,.8);
    }

    const scene = [];
    for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
      if (x===0 || y===0 || x===W-1 || y===H-1 || map.blocked.has(key(x,y))) {
        scene.push({kind:'obstacle',x,y,boundary:x===0 || y===0 || x===W-1 || y===H-1});
      }
    }
    if (map.shop) scene.push({...map.shop,kind:'shop'});
    scene.push({...map.exit,kind:'exit'});
    scene.push(...actors);
    scene.sort((a,b) => a.y-b.y || (a.kind==='obstacle' ? -1 : b.kind==='obstacle' ? 1 : 0));

    function badge(label,p,color,y=-51) {
      const q = foot(p);
      ctx.save();
      ellipse(q.x,q.y+y,8,8,'#fff9e9');
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(q.x,q.y+y,7.5,0,Math.PI*2);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = 'bold 12px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label,q.x,q.y+y+.5);
      ctx.restore();
    }
    function hero(p) {
      const face = directions.includes(p.direction) ? p.direction : 'down';
      const col = directions.indexOf(face);
      const gear = p.gear || [];
      const frame = p.moving ? Math.floor(elapsed*8)%4 : 1;
      const sway = p.moving && frame%2 ? -1 : 0;
      const q = foot(p);
      const cape = gear.includes('star-cape') ? 'star-cape' : gear.includes('cape') ? 'cape' : null;
      const boots = gear.includes('wind-boots') ? 'wind-boots' : gear.includes('boots') ? 'boots' : null;
      const shield = gear.includes('tower-shield') ? 'tower-shield' : gear.includes('shield') ? 'shield' : null;
      function wear(id,x,y,w,h) {
        if (!id) return;
        ctx.drawImage(art.images.wornGear,col*96,wornRows[id]*96,96,96,q.x+x-w/2,q.y+y-h/2+sway,w,h);
      }
      function drawBoots() {
        if (!boots) return;
        if (!p.moving || face==='left' || face==='right') {wear(boots,0,-4.5,20,18);return;}
        const stride = [0,1.3,0,-1.3][frame];
        const sourceY = wornRows[boots]*96;
        ctx.drawImage(art.images.wornGear,col*96,sourceY,48,96,q.x-10,q.y-13.5+sway+stride,10,18);
        ctx.drawImage(art.images.wornGear,col*96+48,sourceY,48,96,q.x,q.y-13.5+sway-stride,10,18);
      }
      groundShadow(p,27);
      if (cape && face!=='up') wear(cape,face==='left' ? 2 : face==='right' ? -2 : 0,-15,24,27);
      if (gear.includes('wand') && face!=='down') wear('wand',face==='left' ? 10 : face==='up' ? 12 : -10,-21,21,30);
      if (shield && face==='up') wear(shield,-12,-15,shield==='tower-shield' ? 22 : 18,shield==='tower-shield' ? 29 : 22);
      const characterImage = p.character === 'girl' ? art.images.heroGirl : art.images.hero;
      imageCell(characterImage,frame,col,128,160,p,43,54,64,148);
      if (cape && face==='up') wear(cape,0,-15,24,27);
      drawBoots();
      if (gear.includes('goggles')) wear('goggles',face==='left' ? -2 : face==='right' ? 2 : 0,-29,face==='up' ? 22 : 17,face==='up' ? 12 : 15);
      if (gear.includes('hat')) wear('hat',0,-42,26,26);
      if (gear.includes('wand') && face==='down') wear('wand',-13,-21,21,30);
      if (shield && face!=='up') wear(shield,face==='left' ? -12 : 12,-15,shield==='tower-shield' ? 22 : 18,shield==='tower-shield' ? 29 : 22);
    }

    for (const item of scene) {
      const q = foot(item);
      if (item.kind==='obstacle') {
        const size = item.boundary ? 49 : region===1 ? 53 : 54;
        // Foreground foliage becomes translucent around any person or challenge.
        const overlapsActor = anchors.some(p => p.y<item.y+.08 && item.y-p.y<1.25 && Math.abs(p.x-item.x)<.85);
        const alpha = overlapsActor ? .48 : item.boundary ? .96 : 1;
        if (region===1 && item.boundary) {
          // A low hedge reads as the town edge; occasional roofs keep it lively.
          const landmark = (item.y===0 || item.y===H-1)
            ? item.x>0 && item.x<W-1 && item.x%5===2
            : item.y===3 || item.y===7;
          groundShadow(item,landmark ? 29 : 33);
          prop(4,1,item,45,37,alpha*.86);
          if (landmark) prop(1,0,item,39,46.8,alpha*.9);
        } else {
          groundShadow(item,size*.65);
          prop(region,0,item,size,size*1.2,alpha);
        }
      } else if (item.kind==='shop') {
        groundShadow(item,44);
        focusRing(item,view.focus==='shop','#e9bb64',39);
        prop(0,1,item,58,69.6);
        signs.push({text:'旅行商店',x:q.x,y:q.y-79,w:68,ink:'#815d38',focus:view.focus==='shop'});
      } else if (item.kind==='exit') {
        const open = !!view.exitOpen;
        groundShadow(item,39);
        if (open) {
          const glow = ctx.createRadialGradient(q.x,q.y-25,2,q.x,q.y-25,31);
          glow.addColorStop(0,'#eaffc391');
          glow.addColorStop(1,'#c6fce100');
          ctx.fillStyle = glow;
          ctx.fillRect(q.x-31,q.y-56,62,62);
        }
        focusRing(item,view.focus==='exit',open ? '#69b39c' : '#b6a99a',37);
        ctx.save();
        if (!open) ctx.globalAlpha=.67;
        prop(1,1,item,47,56.4);
        ctx.restore();
        if (!open) badge('鎖',item,'#746c79',-28);
        signs.push({text:map.camp ? '回關卡' : open ? '出口已開' : '出口鎖定',x:q.x,y:q.y-67,w:66,ink:open ? '#347b70' : '#6d6872',focus:view.focus==='exit'});
      } else if (item.kind==='hero') {
        hero(item);
      } else if (item.kind==='npc') {
        const focus = view.focus==='npc-'+item.id;
        const count = view.npcs?.[item.id];
        groundShadow(item,28);
        focusRing(item,focus,'#e6b862',32);
        imageCell(art.images.npcs,npcColumns[item.id],0,128,160,item,44,55,64,148);
        signs.push({text:item.name+(Number.isFinite(count) ? count ? ' '+count+'題' : ' ✓' : ''),x:q.x,y:q.y-67,w:64,focus});
      } else if (item.kind==='majorBoss') {
        groundShadow(item,48);
        focusRing(item,view.focus==='boss','#e8bd61',56);
        imageCell(art.images.monsters,region,1,128,160,item,70,88,64,148,Math.sin(elapsed*2)*.8);
        signs.push({text:'大 BOSS',x:q.x,y:q.y-98,w:70,ink:'#735250',focus:view.focus==='boss'});
      } else {
        const state = view.monsters?.[item.i] || {};
        const resolved = state.status==='cleared';
        const retry = state.status==='retry';
        const boss = map.boss && view.bigBoss === undefined;
        const focus = state.active || view.focus===item.i;
        groundShadow(item,boss ? 33 : 27);
        focusRing(item,focus,'#e8bb5b',33);
        ctx.save();
        if (resolved) ctx.globalAlpha=.76;
        imageCell(art.images.monsters,region,boss ? 1 : 0,128,160,item,boss ? 47 : 40,boss ? 59 : 50,64,148,Math.sin(elapsed*2.1+item.i)*.7);
        ctx.restore();
        if (resolved || retry || state.active) signs.push({badge:true,label:resolved ? '✓' : retry ? '↻' : '!',item,color:resolved ? '#43856d' : retry ? '#b07942' : '#7b6493'});
      }
    }
    // Interaction labels sit above the scene so a tree can never hide them.
    for (const sign of signs) {
      if (sign.badge) badge(sign.label,sign.item,sign.color);
      else plaque(sign.text,sign.x,Math.max(5,sign.y),sign.w,sign.ink,sign.focus);
    }
  }

  window.HealthWorld = {getMap,getCamp,canWalk,draw};
})();
