(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };
  const range = (v, a, b) => clamp((v - a) / (b - a));
  const content = window.PORTFOLIO_CONTENT;
  const photoHero = !!(content.heroImage && content.heroHelmetImage);
  document.body.classList.toggle('hero-photo-mode', photoHero);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(pointer: fine)');
  window.PortfolioViewport = () => $('#viewport-metric')?.offsetHeight || innerHeight;
  const stage = $('.stage'), hero = $('.hero-scene'), portrait = $('.hero-portrait');
  const message = $('.message-scene'), split = $('.split-scene');
  const signature = $('.message-signature'), signaturePath = $('path', signature);
  const header = $('.site-header'), progress = $('.scroll-progress>span');
  const menu = $('.site-menu'), toggle = $('.menu-toggle');
  const cursor = $('.custom-cursor'), dialog = $('.image-dialog');
  let unit = innerHeight, portraitHeight = 0, current = scrollY, target = scrollY, frame = 0, lastTime = 0;
  let menuOpen = false, activeChapter = -1, cursorActive = false;
  let mouseX = 0, mouseY = 0, aimX = 0, aimY = 0;
  const TOTAL_HEIGHT = 5.6;
  const TIMELINE_SCALE = 1.5;
  const SCROLL_DAMPING_MS = 210;
  const POINTER_DAMPING_MS = 90;
  let lastWrittenScroll = scrollY, navigation = null;
  let homeSuspended = false;
  let entryReady=false,entryElapsed=0,entryPaintKey='';

  // Each section's distance is expressed in viewport heights, not wheel events.
  // Native scrolling also supports trackpads, touch, keyboard, and scrollbars.
  const CHAPTERS = { intro: 0, message: 3.35, gallery: 6, explore: 6 };
  function addImage(parent, path, alt, options = {}) {
    if (!path) return;
    const img = document.createElement('img');
    img.alt = alt; img.decoding = 'async';
    if(options.lazy) img.loading = 'lazy';
    if(options.srcset) { img.srcset = options.srcset; img.sizes = options.sizes; }
    img.src = path;
    img.addEventListener('error', () => { img.remove(); });
    parent.append(img);
  }
  function fillUserImage(container, path) {
    if (!path) return;
    const img = $('.user-image', container);
    if(container===portrait&&content.heroImageSmall){img.srcset=`${content.heroImageSmall} 864w, ${path} 1448w`;img.sizes='(max-width:600px) 100vw, 1448px';}
    if(container===portrait)img.fetchPriority='high';
    else {const left=container.classList.contains('split-portrait-left');img.srcset=`assets/entry/${left?'pitcher-left':'player-right'}-small-v2.webp 640w, ${path} ${left?1024:1155}w`;img.sizes='(max-width:600px) 60vw, 33vw';}
    img.src = path;
    img.addEventListener('load', () => { img.hidden = false; $('svg', container).style.visibility = 'hidden'; });
  }
  $('.wordmark>span').textContent = content.name[0];
  $('.wordmark>strong').textContent = content.name[1];
  $$('.message-marquee').forEach((row, i) => {
    const line = content.message?.lines[i] || 'TEXT PLACEHOLDER';
    const group = Array(3).fill(line).join(' / ') + ' / ';
    row.replaceChildren(...Array.from({ length: 2 }, () => {
      const span = document.createElement('span');
      span.textContent = group;
      span.setAttribute('aria-hidden', 'true');
      return span;
    }));
  });
  $('.message-marquees').setAttribute('aria-label', content.message.lines.join(' / '));
  if(!/^#(?:work|life)(?:\/|$)/.test(location.hash))fillUserImage(portrait, content.heroImage);
  if (content.heroImage) $('.portrait-label').hidden = true;
  // Keep stable element references out of the animation loop.
  const ui = {
    heroLight: $('.hero-light'), orbits: [$('.orbit-one'), $('.orbit-two')],
    shells: $$('.floating-shell'), heroCopy: $('.hero-bottom-copy'),
    heroMeta: ['.corner-card','.scroll-prompt','.portrait-label'].map(s => $(s)),
    heroContours: $('.hero-contours'), messageContours: $('.message-contours'),
    marqueeGroup: $('.message-marquees'),
    messageEyebrow: $('.message-eyebrow'), messageFooter: $('.message-footer'),
    splitPortraits: $$('.split-portrait'), splitOptions: $('.split-options'),
    splitParts: $$('.split-option').map(option=>['.option-index','.split-heading em','.split-heading strong','.entry-description','.square-arrow'].map(selector=>$(selector,option))),
    splitContours: $('.split-contours'), centerMark: $('.center-mark', header),
    chapterLinks: $$('.chapter-navigation a'), liveStatus: $('.live-status')
  };
  $$('.split-option').forEach((button, i) => {
    const entry = content.entries[i];
    $('.split-heading em', button).textContent = entry.title[0];
    $('.split-heading strong', button).textContent = entry.title[1];
    const hasChinese = /\p{Script=Han}/u.test(entry.title.join(''));
    $('.split-heading', button).classList.toggle('is-cjk', hasChinese);
    if (entry.eyebrow) $('.option-index', button).textContent = entry.eyebrow;
    const entryName = entry.title.join(hasChinese ? '' : ' ');
    button.setAttribute('aria-label', `查看${entryName}`);
    if (entry.description) { const desc = $('.entry-description', button); desc.className = 'entry-description'; desc.textContent = entry.description; }

    button.addEventListener('click', () => window.PortfolioPages?.open(i === 0 ? 'work' : 'life'));
  });

  let entryImagesLoaded=false;
  function loadEntryImages(){if(entryImagesLoaded)return;entryImagesLoaded=true;ui.splitPortraits.forEach((el,i)=>fillUserImage(el,content.entries[i].image));}

  // Original, code-drawn contour field; no external imagery or runtime libraries.
  const contours = `<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g>
    <path d="M-100 83C110 215 255 25 371-74M-108 158C147 302 316 99 443-78M-85 223C204 381 354 132 526-81M1180-80C969 119 1062 212 1208 232s96 155 227 176 122-96 229-96M1284-64c-192 189-137 221 12 255s76 143 219 152 128-59 214-37"/>
    <path d="M673-50c-119 186-124 329 37 401s218-12 177-134S1037 41 1041-47M609-73C476 134 449 314 638 398s267 30 251 181-283 70-312 229 155 170 135 292M518-81C393 106 329 314 534 449s267 46 223 173-252 83-282 245 117 176 115 237"/>
    <path d="M-50 398c244-5 306 91 254 184S-43 683 49 796s296 63 379 171M-56 454c197-2 251 76 198 140S-89 723-8 839s223 74 305 185M-100 323c170-10 406 39 399 203S58 666 166 777s290 85 353 267"/>
    <path d="M1710 567c-251-46-332 75-307 195s-114 217-231 234M1706 485c-307-36-427 110-398 240s-104 186-197 213-204 77-230 139M1747 388c-317-19-554 142-525 298s-158 109-251 204-76 141-60 210M1623-40c-102 174-235 146-253 326s-156 174-198 135-140-65-150 32 169 146 130 261-147 62-177 147"/>
    <path d="M-5 975c187-130 336-73 483-15s257 64 364 34M27-40c55 127 171 192 165 325s62 161 115 150M1463 1105c-38-183 202-241 176-416M784 5c-114 176-92 226-12 246s65-94 143-145"/>
  </g></svg>`;
  $$('.contours').forEach(el => el.innerHTML = contours);
  function ripplePath(radius,phase){
    const points=Array.from({length:24},(_,i)=>{const a=i*Math.PI/12,r=radius+18*Math.sin(3*a+phase)+9*Math.sin(5*a-phase);return [780+Math.cos(a)*r*1.22+28*Math.sin(phase),480+Math.sin(a)*r*.78+18*Math.cos(phase)];});
    const fmt=p=>p.map(n=>n.toFixed(1)).join(' ');
    let d='M'+fmt(points[0]);
    for(let i=0;i<24;i++){const a=points[(i+23)%24],b=points[i],c=points[(i+1)%24],e=points[(i+2)%24];d+='C'+fmt(b.map((v,k)=>v+(c[k]-a[k])/6))+' '+fmt(c.map((v,k)=>v-(e[k]-b[k])/6))+' '+fmt(c);}
    return d+'Z';
  }
  const ripplePaths=Array.from({length:9},(_,i)=>{const shapes=[0,.5,1,1.5,2].map(p=>ripplePath(125+i*132,p*Math.PI+i*.42));return `<path d="${shapes[0]}"><animate attributeName="d" values="${shapes.join(';')}" keyTimes="0;.25;.5;.75;1" calcMode="spline" keySplines=".42 0 .58 1;.42 0 .58 1;.42 0 .58 1;.42 0 .58 1" dur="8s" repeatCount="indefinite"/></path>`;}).join('');
  ui.heroContours.innerHTML=`<svg class="water-ripples" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g>${ripplePaths}</g></svg>`;
  const rippleSvg=$('svg',ui.heroContours);let ripplesRunning=false;
  rippleSvg.pauseAnimations?.();rippleSvg.dataset.motion='paused';
  function setOpeningMotion(active){
    if(document.body.classList.contains('opening-motion')!==active)document.body.classList.toggle('opening-motion',active);
    if(ripplesRunning===active)return;
    ripplesRunning=active;rippleSvg.dataset.motion=active?'rippling':'paused';
    if(active)rippleSvg.unpauseAnimations?.();else rippleSvg.pauseAnimations?.();
  }

  function openPreview(path, caption) {
    navigation = null; target = current;
    aimX = aimY = 0; requestTick();
    cursorActive = false; cursor.classList.remove('visible');
    const holder = $('.dialog-image'); holder.innerHTML = '<span class="slot-cross"></span>';
    addImage(holder, path, caption); $('.dialog-label').textContent = caption;
    window.PortfolioLanguage?.refresh(dialog);dialog.showModal(); document.body.style.overflow = 'hidden';
  }
  function closePreview() { dialog.close(); }
  $('.dialog-close').addEventListener('click', closePreview);
  dialog.addEventListener('click', e => { if (e.target === dialog || e.target === $('.dialog-image')) closePreview(); });
  dialog.addEventListener('close', () => { document.body.style.overflow = menuOpen ? 'hidden' : ''; $('.dialog-image').replaceChildren(); });

  function setMenu(open) {
    navigation = null; target = current;
    aimX = aimY = 0;
    menuOpen = open; document.body.classList.toggle('menu-open', open);
    menu.inert = !open; $('.stage').inert = open; $('.chapter-navigation').inert = open;
    toggle.setAttribute('aria-expanded', String(open)); toggle.setAttribute('aria-label', open ? '关闭导航' : '打开导航');window.PortfolioLanguage?.refresh(toggle);
    document.body.style.overflow = open ? 'hidden' : '';
    document.dispatchEvent(new CustomEvent('portfolio:menu', { detail: { open } }));
    if (open) { cursor.classList.remove('visible'); $('a', menu).focus({preventScroll:true}); }
    else toggle.focus({preventScroll:true});
    requestTick();
  }
  toggle.addEventListener('click', () => setMenu(!menuOpen));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menuOpen) setMenu(false);
    if (menuOpen && e.key === 'Tab') {
      const controls = [toggle, ...$$('a', menu)], first = controls[0], last = controls.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  function go(chapter, { duration, focusDestination = false, immediate = false } = {}) {
    if (!(chapter in CHAPTERS)) return;
    if (menuOpen) setMenu(false);
    if (homeSuspended) { window.PortfolioPages?.home(chapter, { immediate }); return; }
    target = CHAPTERS[chapter] * unit / TIMELINE_SCALE;
    const onComplete = focusDestination && chapter === 'explore'
      ? () => $('.split-option', ui.splitOptions).focus({ preventScroll: true }) : null;
    if (reduced.matches || immediate) {
      current = target; navigation = null; writeScroll(current); render(current); onComplete?.();
    } else navigation = {
      from: current, to: target, started: null,
      duration: duration ?? clamp(Math.abs(target-current)/unit*95, 320, 720), onComplete
    };
    requestTick();
    history.replaceState(null, '', '#' + chapter);
  }
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const id = a.getAttribute('href').slice(1);
    if (id in CHAPTERS) {
      e.preventDefault();
      go(id, { focusDestination: id==='explore', immediate: a.hasAttribute('data-menu-home') });
    }
  }));
  $$('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));

  // Scroll and pointer movement share one reversible, frame-rate-independent timeline.
  function render(y) {
    const t = y / unit * TIMELINE_SCALE, mobile = innerWidth <= 600;
    if(t>=3)loadEntryImages();
    entryReady=t>=5.65;if(!entryReady)entryElapsed=0;
    const openingMotion=t<2&&!menuOpen&&!homeSuspended&&!document.hidden&&!reduced.matches;
    setOpeningMotion(openingMotion);
    const px = reduced.matches ? 0 : mouseX, py = reduced.matches ? 0 : mouseY;
    const heroP = smooth(range(t, 0, 1.7));
    const thumb = smooth(range(t, 1.7, 3.05));
    const heroPX = px * (1-thumb), heroPY = py * (1-thumb);
    const messageOut = smooth(range(t, 4.25, 5.1));
    const splitEnter=smooth(range(t,4.25,6));
    split.style.opacity=splitEnter;
    const marqueeVisible=t>1.65&&t<5.3;
    if(document.body.classList.contains('message-visible')!==marqueeVisible)document.body.classList.toggle('message-visible',marqueeVisible);
    if(t<5.3){
    const heroScale = mix(mix(photoHero ? .91 : 1.18, photoHero ? .80 : .95, heroP), mobile ? .55 : .64, thumb);
    const heroY = mix(mix(1, -4, heroP), photoHero ? (mobile ? 6 : 3) : (mobile ? -9 : -13), thumb);
    const thumbWidth = mobile ? .86 : innerWidth < 1100 ? .62 : .36;
    const cardHeight = Math.min(unit * (mobile ? .42 : .46), innerWidth * thumbWidth / (mobile ? 1.25 : 1.63));
    const insetY = (1-cardHeight/unit)*50*thumb;
    const insetX = (1-thumbWidth)*50*thumb;
    if (photoHero) {
      const frameBottom = unit * (1 - insetY / 100);
      // Preserve the established framing, but never expose the PNG's cut edge
      // above the frame. A bottom origin keeps that edge level during parallax.
      const nominalBottom = unit * (mobile ? .92 : .94) + heroY * portraitHeight / 100
        + (heroScale - 1) * portraitHeight * .43 + heroPY * 15;
      const coveredBottom = frameBottom + 2;
      const distance = nominalBottom - coveredBottom;
      const portraitBottom = (nominalBottom + coveredBottom + Math.hypot(distance, 4)) / 2;
      portrait.style.transform = `translate3d(calc(-50% + ${heroPX*26}px),${portraitBottom-unit}px,0) perspective(1300px) rotateY(${heroPX*3}deg) scale(${heroScale})`;
    } else {
      portrait.style.transform = `translate3d(calc(-50% + ${heroPX*26}px),calc(${heroY}% + ${heroPY*15}px),0) perspective(1300px) rotateX(${-heroPY*5}deg) rotateY(${heroPX*10}deg) scale(${heroScale})`;
    }
    hero.style.clipPath = `inset(${insetY}% ${insetX}%)`;
    hero.style.opacity = 1-messageOut;
    hero.style.setProperty('--thumb-tone',thumb*(photoHero ? .60 : .88));
    hero.style.setProperty('--thumb-progress',thumb);
    if (photoHero) hero.style.filter = `grayscale(${thumb})`;
    window.HeroFluid?.setThumbnail(thumb);
    hero.style.transform = `translate3d(0,${-messageOut*unit*.2}px,0) scale(${mix(1,.88,messageOut)})`;
    ui.heroLight.style.opacity = 1-thumb*.5;
    ui.heroLight.style.setProperty('--light-x',`${50+heroPX*35}%`);
    ui.heroLight.style.setProperty('--light-y',`${40+heroPY*30}%`);
    ui.orbits[0].style.transform = `translate(-50%,-50%) rotate(${mix(-18,28,heroP)+px*14}deg) scale(${mix(1,1.35,heroP)})`;
    ui.orbits[1].style.transform = `translate(-50%,-50%) rotate(${mix(35,-24,heroP)-px*18}deg)`;
    const shells = smooth(range(t,.6,1.5))*(1-thumb);
    ui.shells.forEach((s,i)=>{
      s.style.opacity=shells*.8;
      s.style.transform=`translate3d(calc(${mix(i?95:-85,i?-35:55,heroP)}% + ${px*(i?-35:25)}px),${mix(20,-12,heroP)+py*6}%,0) rotate(${mix(i?45:-40,i?-12:20,heroP)+px*8}deg)`;
    });
    ui.heroCopy.style.opacity = 0;
    ui.heroMeta.forEach(el=>el.style.opacity=1-thumb);
    ui.heroContours.style.transform=`translate3d(${-heroPX*24}px,${-t*1.8-heroPY*1.5}%,0) rotate(${t*.5}deg)`;
    message.style.opacity=smooth(range(t,1.65,2.3));
    message.style.visibility=t>6?'hidden':'visible';
    ui.messageContours.style.transform=`translate3d(${-px*18}px,${py*-12}px,0) rotate(${(t-3)*.8}deg)`;
    const messageText=smooth(range(t,2.1,2.9))*(1-messageOut);
    ui.marqueeGroup.style.opacity=messageText;
    ui.messageEyebrow.style.opacity=smooth(range(t,2.35,2.9))*(1-messageOut);
    ui.messageFooter.style.opacity=messageText;
    const draw=smooth(range(t,2.65,3.35));
    signature.style.opacity=smooth(range(t,2.45,2.7))*(1-messageOut);
    signaturePath.style.strokeDashoffset=1-draw;
    signature.style.transform=`translate3d(calc(-50% + ${-heroPX*22}px),calc(-50% + ${-heroPY*14}px),0) rotate(${heroPX*3}deg) scale(${mix(.92,1,draw)})`;

    }
    if(t>4.2){
    // Fade the whole white scene in over the signature scene, without a spatial wipe.
    split.style.transform='none';
    const endP=smooth(range(t,4.25,5.65));
    const entryKey=[endP,entryElapsed,unit,innerWidth,reduced.matches].join(':');
    if(entryKey!==entryPaintKey){entryPaintKey=entryKey;
    const dist=mobile?28:32;
    ui.splitPortraits[0].style.transform=`translate3d(${mix(-dist,0,endP)}%,0%,0) scaleX(${content.entries[0].image?1:-1})`;
    ui.splitPortraits[1].style.transform=`translate3d(${mix(dist,0,endP)}%,0%,0)`;
    ui.splitOptions.style.opacity=smooth(range(t,4.3,4.8));
    ui.splitOptions.style.transform='translate(-50%,-48%)';
    ui.splitOptions.style.setProperty('--entry-brush-reveal',reduced.matches?1:entryReady?smooth(range(entryElapsed,760,1320)):0);
    ui.splitParts.forEach((parts,column)=>parts.forEach((part,index)=>{
      if(!part)return;
      const start=100+index*130+column*80;
      const reveal=reduced.matches?1:entryReady?smooth(range(entryElapsed,start,start+650)):0;
      part.style.opacity=reveal;
      // Stagger whole lines rather than creating per-letter animation work.
      part.style.translate='0 0';
      if(index<4){const cut=(1-clamp(reveal/.5))*100;part.style.clipPath=column===0?`inset(-25% ${cut}% -25% 0)`:`inset(-25% 0 -25% ${cut}%)`;part.style.setProperty('--entry-cover',reduced.matches?0:reveal<.45?reveal/.45:(1-reveal)/.55);}
    }));
    ui.splitContours.style.transform=`rotate(${mix(-6,0,endP)}deg) scale(${mix(1.15,1,endP)})`;
    }
    }
    const isDark=menuOpen||thumb>.12&&splitEnter<.7;
    const headerColor=isDark?'#f3f3eb':'#0a2447';if(document.documentElement.style.getPropertyValue('--header-color')!==headerColor)document.documentElement.style.setProperty('--header-color',headerColor);
    ui.centerMark.style.opacity=1-smooth(range(t,1.4,2.2));
    const chapter=t<2.2?0:t<5.25?1:2;
    if(chapter!==activeChapter){
      activeChapter=chapter;
      ui.chapterLinks.forEach((a,i)=>{a.classList.toggle('active',i===chapter);if(i===chapter)a.setAttribute('aria-current','step');else a.removeAttribute('aria-current');});
      [hero,message,split].forEach((scene,i)=>{scene.inert=chapter!==i;scene.setAttribute('aria-hidden',String(chapter!==i));});
      ui.liveStatus.textContent=['01 / 开场','02 / 缩小画面','03 / 双栏入口'][chapter];window.PortfolioLanguage?.refresh(ui.liveStatus);
    }
    const max=Math.max(1,unit*TOTAL_HEIGHT-innerHeight);
    progress.style.transform=`scaleX(${clamp(y/max)})`;
    hero.style.visibility=t>5.2?'hidden':'visible';
    message.style.visibility=t>6?'hidden':'visible';
    signature.style.visibility=t>5.2?'hidden':'visible';
    split.style.visibility=t<4.2?'hidden':'visible';
    window.HeroFluid?.setActive(t<5.2&&!menuOpen&&!homeSuspended);
  }
  function writeScroll(value){
    lastWrittenScroll=value;
    window.scrollTo({top:value,behavior:'instant'});
  }
  function tick(time){
    frame=0;
    if (homeSuspended||document.hidden) { lastTime = 0; return; }
    let onComplete = null;
    const dt=lastTime?Math.min(64,time-lastTime):16.67;lastTime=time;
    if(navigation){
      if(navigation.started===null)navigation.started=time;
      const p=clamp((time-navigation.started)/navigation.duration);
      current=mix(navigation.from,navigation.to,1-Math.pow(1-p,3));
      if(p===1){current=target;onComplete=navigation.onComplete;navigation=null;}
    }else{
      const factor=reduced.matches?1:1-Math.exp(-dt/SCROLL_DAMPING_MS);
      current=mix(current,target,factor);
      if(Math.abs(target-current)<.35)current=target;
    }
    const pointerFactor=reduced.matches?1:1-Math.exp(-dt/POINTER_DAMPING_MS);
    mouseX=mix(mouseX,aimX,pointerFactor);mouseY=mix(mouseY,aimY,pointerFactor);
    if(Math.abs(mouseX-aimX)<.0001)mouseX=aimX;
    if(Math.abs(mouseY-aimY)<.0001)mouseY=aimY;
    // The native scroll position and visible frame move together, with no second trailing filter.
    if(current!==lastWrittenScroll)writeScroll(current);
    if(entryReady&&!menuOpen)entryElapsed=Math.min(1600,entryElapsed+dt);
    render(current);
    onComplete?.();
    if(navigation||current!==target||mouseX!==aimX||mouseY!==aimY||(entryReady&&!reduced.matches&&!menuOpen&&entryElapsed<1600))frame=requestAnimationFrame(tick);else lastTime=0;
  }
  function requestTick(){if(!homeSuspended&&!document.hidden&&!frame)frame=requestAnimationFrame(tick);}
  let hiddenAt=null;
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){hiddenAt=performance.now();setOpeningMotion(false);cancelAnimationFrame(frame);frame=0;lastTime=0;}
    else {if(navigation?.started!=null&&hiddenAt!==null)navigation.started+=performance.now()-hiddenAt;hiddenAt=null;requestTick();}
  });
  addEventListener('scroll',()=>{
    if (homeSuspended) return;
    const actual=scrollY;
    if(Math.abs(actual-lastWrittenScroll)<1)return;
    navigation=null;current=target=lastWrittenScroll=actual;requestTick();
  },{passive:true});
  addEventListener('resize',()=>{
    if(homeSuspended)return;
    const previousUnit=unit;
    unit=window.PortfolioViewport();
    portraitHeight=portrait.offsetHeight;
    // Keep the same story frame across rotation and browser toolbar changes.
    current=current/previousUnit*unit;target=current;navigation=null;
    writeScroll(current);requestTick();
  },{passive:true});
  addEventListener('touchstart',()=>{navigation=null;target=current;},{passive:true});
  reduced.addEventListener('change',()=>{if(reduced.matches){navigation=null;aimX=aimY=0;}requestTick();});
  document.addEventListener('pointermove',e=>{
    if (homeSuspended) return;
    if(!finePointer.matches||e.pointerType==='touch')return;
    if(current/unit*TIMELINE_SCALE<5.3&&!menuOpen&&!dialog.open&&!reduced.matches){aimX=clamp(e.clientX/innerWidth*2-1,-1,1);aimY=clamp(e.clientY/innerHeight*2-1,-1,1);requestTick();}
    const slot=e.target.closest?.('.image-slot');
    if(slot&&!reduced.matches){const rect=slot.getBoundingClientRect();const rx=(e.clientY-rect.top)/rect.height-.5,ry=(e.clientX-rect.left)/rect.width-.5;slot.style.transform=`perspective(700px) rotateX(${-rx*7}deg) rotateY(${ry*7}deg)`;}
    cursor.style.translate=`${e.clientX-34.5}px ${e.clientY-34.5}px`;
    cursor.style.transform='none';
    const hover=!!e.target.closest?.('.image-slot')&&!menuOpen&&!dialog.open;
    if(hover!==cursorActive){cursorActive=hover;cursor.classList.toggle('visible',hover);}
  },{passive:true});
  document.addEventListener('pointerleave',()=>{aimX=aimY=0;cursorActive=false;cursor.classList.remove('visible');requestTick();});
  $$('.image-slot').forEach(slot=>slot.addEventListener('pointerleave',()=>{slot.style.transform='';}));
  addEventListener('wheel',e=>{
    if (homeSuspended) return;
    if(menuOpen||dialog.open||e.ctrlKey||reduced.matches||!e.cancelable||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
    const delta=e.deltaY*(e.deltaMode===1?18:e.deltaMode===2?unit:1);
    if(!delta)return;
    e.preventDefault();
    if(navigation||delta*(target-current)<0)target=current;
    navigation=null;
    // Coarse mouse wheels need more travel; trackpads keep their native precision and momentum.
    const coarse=e.deltaMode!==0||(Math.abs(e.deltaY)>=50&&Number.isInteger(e.deltaY)&&e.deltaX===0);
    const gain=coarse?1.35:1;
    const max=document.documentElement.scrollHeight-innerHeight;
    target=clamp(target+clamp(delta,-unit*2.5,unit*2.5)*gain,0,max);
    requestTick();
  },{passive:false});
  unit=window.PortfolioViewport();
  portraitHeight=portrait.offsetHeight;
  const initial=location.hash.slice(1);
  if(initial==='gallery')history.replaceState(null,'','#explore');
  if(initial in CHAPTERS)writeScroll(CHAPTERS[initial]*unit/TIMELINE_SCALE);
  current=target=scrollY;render(current);if(entryReady)requestTick();
  window.PortfolioHome = {
    pause() {
      homeSuspended = true;
      setOpeningMotion(false);
      window.HeroFluid?.setActive(false);
      if (frame) cancelAnimationFrame(frame);
      frame = 0; navigation = null; target = current; lastTime = 0;
      aimX = aimY = mouseX = mouseY = 0;
      cursorActive = false; cursor.classList.remove('visible');
      if (menuOpen) setMenu(false);
      return { scroll: current };
    },
    resume(chapter = 'explore', savedScroll) {
      homeSuspended = false;
      if(!$('.user-image',portrait).getAttribute('src'))fillUserImage(portrait,content.heroImage);
      unit = window.PortfolioViewport();
      portraitHeight = portrait.offsetHeight;
      current = target = savedScroll ?? (CHAPTERS[chapter] ?? CHAPTERS.explore) * unit / TIMELINE_SCALE;
      activeChapter = -1; lastTime = 0; writeScroll(current); render(current);if(entryReady)requestTick();
    },
    preview: openPreview,
    closeMenu() { if (menuOpen) setMenu(false); }
  };
  document.documentElement.classList.add('ready');
})();
