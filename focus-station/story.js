(() => {
  const one = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const chapters = all('main section');
  const links = all('nav a');
  const steps = all('.steps button');
  const swatches = all('.finishes button');
  const surfaces = all('.wood');
  const footer = one('footer');
  const next = one('.next');
  const url = new URL(location.href);
  // The T123 block embeds the CDN page. Only the store owns purchase links.
  const store = url.searchParams.get('store');
  const embedded = window.parent !== window && store &&
    (store === 'https://geeknook.ru' || store === 'https://www.geeknook.ru' ||
     /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(store));
  if (embedded) {
    one('.catalog').href = store + '/#boards';
    one('.catalog').target = one('.buy').target = '_top';
  }
  function syncHost() {
    if (embedded) window.parent.postMessage({
      type: 'gn:focus', finish: document.body.dataset.wood, hash: location.hash
    }, store);
  }
  const finishes = [
    ['walnut', 'Американский орех', one('#finish p').textContent],
    ['oak', 'Дуб', 'Светлый шпон дуба с тонкими прожилками подчёркивает контраст со стальными опорами.'],
    ['black', 'Чёрный', 'Тёмная полка и опоры сливаются в один силуэт. В боковом свете виден рисунок дерева.']
  ];
  function select(index) {
    const [id, title, description] = finishes[index];
    const label = swatches[index].getAttribute('aria-label');
    swatches.forEach((button, i) => button.setAttribute('aria-pressed', i === index));
    surfaces.forEach((surface, i) => surface.style.opacity = Number(i === index));
    document.body.dataset.wood = id;
    document.body.style.setProperty('--finish-image', 'url(media/' + id + '.webp)');
    one('.finishes span').textContent = label;
    one('#finish h2').textContent = title;
    one('#finish p').textContent = description;
    one('.choice').textContent = '· ' + label;
    const product = new URL('/?product=focus-station-' + id, embedded ? store : location.href);
    for (const [key, value] of url.searchParams) {
      if (/^utm_(source|medium|campaign|content|term)$/.test(key)) product.searchParams.set(key, value);
    }
    one('.buy').href = product.href;
  }
  select(Math.max(0, finishes.findIndex(([id]) => id === url.searchParams.get('finish'))));
  swatches.forEach((button, i) => button.onclick = () => {
    select(i);
    const current = new URL(location.href);
    current.searchParams.set('finish', finishes[i][0]);
    history.replaceState(history.state, '', current);
    syncHost();
  });
  footer.hidden = false;
  syncHost();
  window.addEventListener('hashchange', syncHost);
  function mark(index) {
    for (const group of [steps, links]) {
      group.forEach((button,i) => i === index ? button.setAttribute('aria-current','location') : button.removeAttribute('aria-current'));
    }
  }
  // With reduced motion or missing animation libraries, leave the four sections in normal flow.
  const observer = new IntersectionObserver(entries => {
    if (document.body.classList.contains('motion')) return;
    for (const entry of entries) if (entry.isIntersecting) mark(chapters.indexOf(entry.target));
  }, {rootMargin:'-45% 0px -45% 0px'});
  chapters.forEach(section => observer.observe(section));
  if (!window.ScrollTrigger || !window.gsap) return;
  gsap.registerPlugin(ScrollTrigger);
  gsap.matchMedia().add({
    motion:'(prefers-reduced-motion: no-preference) and (min-height:320px) and ((min-width:551px) or (min-height:541px))',
    phone:'(max-width:820px) and (min-height:541px)'
  }, context => {
    if (!context.conditions.motion) return;
    const mobile = context.conditions.phone;
    const bar = one('.counter i');
    const scene = one('.scene');
    const drop = () => Math.min(innerHeight * (mobile ? .082 : .16), scene.offsetWidth * .28);
    let active = -1;
    document.body.classList.add('motion');
    function update(progress) {
      bar.style.transform = 'scaleX(' + (.25 + .75 * progress) + ')';
      const index = Math.round(progress * 3);
      if (index === active) return;
      active = index;
      footer.classList.toggle('end',index === 3);
      mark(index);
      one('.counter span').textContent = '0' + (index + 1);
      next.setAttribute('aria-label', one('.next span').textContent = index === 3 ? 'В начало' : 'Листайте вниз');
      one('.next svg').style.rotate = index === 3 ? '180deg' : '0deg';
      const hash = index ? '#' + chapters[index].id : '';
      if (location.hash !== hash) history.replaceState(history.state,'',location.pathname + location.search + hash);
      syncHost();
    }
    function go(index, behavior = 'instant') {
      // Let scrub animate mobile chapter jumps, even during orientation changes.
      scrollTo({top:(document.documentElement.scrollHeight - innerHeight) * index / 3, behavior});
    }
    function navigate(event) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      go(chapters.findIndex(el => '#' + el.id === event.currentTarget.hash), 'smooth');
    }
    const anchors = all('header a[href^="#"]');
    anchors.forEach(el => el.addEventListener('click',navigate));
    steps.forEach((button,i) => button.onclick = () => go(i));
    next.onclick = () => go((active + 1) % 4, 'smooth');
    function followHash(event) {
      const hash = new URL(event?.newURL || location.href).hash;
      const index = chapters.findIndex(el => '#' + el.id === hash);
      if (index >= 0) {
        go(index);
        update(index / 3);
      }
    }
    let viewportWidth = innerWidth;
    function resize() {
      // Ignore the mobile address bar opening during a gesture.
      if (viewportWidth === innerWidth) return;
      viewportWidth = innerWidth;
      const hash = location.href;
      ScrollTrigger.refresh();
      followHash({newURL:hash});
    }
    window.addEventListener('hashchange',followHash);
    window.addEventListener('resize',resize);
    followHash();
    gsap.set(scene,{xPercent:-50,yPercent:-50,x:0,y:0});
    gsap.set('.model',{rotation:mobile ? -6 : 4});
    gsap.from('.intro > *',{opacity:0,y:24,stagger:.09,duration:.85,ease:'power3.out'});
    gsap.from('.model',{opacity:0,y:38,rotation:4,duration:1.1,ease:'power3.out'});
    const tl = gsap.timeline({defaults:{ease:'power2.inOut'},scrollTrigger:{
      trigger:'main',start:'top top',end:'bottom bottom',scrub:.38,invalidateOnRefresh:true,
      onUpdate:self => update(self.progress),
      onRefresh:self => {
        scene.style.setProperty('--drop',drop() + 'px');
        update(self.progress);
      }
    }});
    tl.to('.intro',{yPercent:-45,autoAlpha:0,duration:.4},0)
      .to(scene,{x:mobile?'6vw':'51vw',y:mobile?'6vh':'7vh',scale:mobile?1.63:2.1,rotation:mobile?8:-12,duration:.91},0)
      .fromTo('#finish',{autoAlpha:0},{autoAlpha:1,duration:.4},.38)
      .from('#finish .copy > *',{y:32,opacity:0,stagger:.06,duration:.36},.46)
      .to('#finish',{autoAlpha:0,y:-28,duration:.32},1.08)
      .to(scene,{scale:mobile ? .82 : .63,x:mobile?'0vw':'-22vw',y:mobile?'6vh':'-15vh',rotation:mobile?14:3,duration:.83},1.06)
      .to('.leg',{y:drop,stagger:.055,duration:.48},1.38)
      .to('.guides',{opacity:1,duration:.22},1.68)
      .fromTo('#design',{autoAlpha:0},{autoAlpha:1,duration:.35},1.53)
      .from('#design .copy > *',{opacity:0,y:28,stagger:.055,duration:.29},1.55)
      .to('.guides',{opacity:0,duration:.12},2.07)
      .to('#design',{autoAlpha:0,duration:.3},2.1)
      .to('.leg',{y:0,duration:.32},2.12)
      .to(scene,{x:0,y:0,rotation:0,scale:.72,duration:.42},2.12)
      .fromTo('#space',{autoAlpha:0},{autoAlpha:1,duration:.38},2.46)
      .from('.desk',{scale:1.13,duration:.54},2.46)
      .fromTo('#space .copy > *',{y:24,opacity:0},{y:0,opacity:1,duration:.25,stagger:.05},2.55)
      .to('.finishes',{autoAlpha:0,duration:.16},2.32);
    ScrollTrigger.refresh();
    return () => {
      window.removeEventListener('hashchange',followHash);
      window.removeEventListener('resize',resize);
      anchors.forEach(el => el.removeEventListener('click',navigate));
      document.body.classList.remove('motion');
      scene.style.removeProperty('--drop');
      steps.forEach(button => button.onclick = null);
      next.onclick = null;
      go(active);
    };
  });
})();
