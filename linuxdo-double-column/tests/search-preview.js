/* 本地集成回归：使用正式启动入口、事件代理、样式、历史及渲染流程。 */
(async () => {
  'use strict';
  const source = await (await fetch('../linuxdo-double-column.user.js')).text();
  const startup = source.lastIndexOf("\n  if (document.readyState === 'loading')");
  if (startup < 0) throw new Error('未找到 userscript 启动入口');
  const $ = selector => document.querySelector(selector);
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function until(predicate) {
    for (let i = 0; i < 150; i++) { if (predicate()) return; await wait(20); }
    throw new Error('等待异步状态超时');
  }
  const settle = async () => { await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); };
  let requests = [], delayTopic = '', releaseTopic = null, failTopic = '', delayBatch = '', releaseBatch = null;
  const nativeClicks = [], copied = [];
  Object.defineProperty(navigator, 'clipboard', { configurable:true, value:{ writeText:async text => { copied.push(text); } } });
  // 按 Discourse 服务端格式模拟 Post Badges 组件的 user_badges：只含所给楼层中带徽章的用户。
  const badgeDefs = {
    47:{ id:47, name:'Devotee', slug:'devotee', description:'连续 365 天访问', icon:'far-eye', image_url:null, badge_type_id:1 },
    102:{ id:102, name:'种子用户', slug:'-', description:'论坛创立前 1 个月内加入的种子用户！', icon:'seedling', image_url:null, badge_type_id:2 },
    130:{ id:130, name:'破界者', slug:'-', description:'图片徽章', icon:'hammer', image_url:'/missing-badge.png', badge_type_id:3 },
  };
  const userBadgeIds = { 7:[47, 102], 8:[130], 9:[102] };
  function userBadgesFor(posts) {
    const users = {}, badges = {};
    for (const { user_id:id } of posts) {
      if (!userBadgeIds[id]) continue;
      users[id] = { id, badge_ids:userBadgeIds[id] };
      for (const badge of userBadgeIds[id]) badges[badge] = badgeDefs[badge];
    }
    return { users, badges };
  }
  // 模拟页面的 Discourse 模块：话题 100 在「福利羊毛 / 福利羊毛, Lv2」子分类并带标签。分类函数返回 SafeString 形式的对象。
  const categories = { 36:{ id:36, name:'福利羊毛', slug:'welfare' } };
  categories[61] = { id:61, name:'福利羊毛, Lv2', slug:'welfare-lv2', predecessors:[categories[36]] };
  const categoryCalls = [];
  const badgeHtml = category => `<a class="badge-category__wrapper" href="/c/${category.slug}/${category.id}"><span class="badge-category" data-category-id="${category.id}"><span class="badge-category__name">${category.name}</span></span></a>`;
  const categoryLinkModule = { categoryLinkHTML:(category, options) => {
    categoryCalls.push({ id:category.id, ancestors:(options?.ancestors || []).map(item => item.id), hideParent:options?.hideParent });
    const html = [...(options?.ancestors || []), category].map(badgeHtml).join('');
    return { toString:() => html };
  } };
  const discourseModules = {
    'discourse/models/topic':{ default:{ create:props => ({ ...props, category:categories[props.category_id] }) } },
    'discourse/helpers/category-link':categoryLinkModule,
    'discourse/lib/render-tags':{ default:(topic, params) => params?.mode === 'list' && topic.tags?.length
      ? `<ul class='discourse-tags'>${topic.tags.map(tag => `<li><a class='discourse-tag box' href='/tag/${tag.slug}/${tag.id}'>${tag.name}</a></li>`).join('')}</ul>` : '' },
  };
  window.require = name => {
    if (!discourseModules[name]) throw new Error(`Could not find module \`${name}\``);
    return discourseModules[name];
  };
  // 正文里的话题链接：话题 100 第 11 楼链到话题 910，910 首帖链到话题 920 第 5 楼和本话题第 5 楼。
  const innerLinks = {
    '100:11':'<a class="inner-topic" href="/t/search-demo/910">另一个话题</a>',
    '910:1':'<a class="inner-topic" href="/t/search-demo/920/5">第三个话题</a> <a class="inner-floor" href="/t/search-demo/910/5">本话题第 5 楼</a>',
  };
  function postsFor(id) {
    return Array.from({ length:60 }, (_, i) => ({
      id:Number(id) * 1000 + i + 1, post_number:i < 2 ? i + 1 : i + 2,
      topic_id:Number(id), username:'local_test', name:'本地测试用户', user_id:i === 1 ? 7 : i === 2 ? 8 : i >= 20 ? 9 : 1,
      avatar_template:i === 1
        ? 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="48" height="48"%3E%3Ctitle%3Esquare%3C/title%3E%3Crect width="48" height="48" fill="%23c9d7f0"/%3E%3C/svg%3E'
        : 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="48" height="48"%3E%3Crect width="48" height="48" rx="24" fill="%23dce8e1"/%3E%3C/svg%3E', created_at:'2026-10-01T10:00:00Z', reply_count:0,
      reply_to_post_number:null, actions_summary:[],
      ...(i === 1 ? { staff:true, admin:true, user_title:'种子用户', primary_group_name:'g-team' } : {}),
      ...(i === 2 ? { user_title:'Merchant Shop', title_is_group:true, primary_group_name:'g-merchant' } : {}),
      boosts:i === 0 ? [
        { id:1, cooked:'<p>前排支持</p>', user:{ username:'boost_user', name:'Boost 用户', avatar_template:'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="48" height="48"%3E%3Crect width="48" height="48" fill="%23f4c7a1"/%3E%3C/svg%3E' } },
        { id:2, cooked:'<p>已注销用户的 Boost</p>', user:null },
      ] : [],
      cooked:`<p>这是话题 ${id} 的第 ${i < 2 ? i + 1 : i + 2} 楼。</p><p>搜索结果点击后在右侧显示对应内容，左侧保留搜索条件和结果。</p>`
        + (innerLinks[`${id}:${i < 2 ? i + 1 : i + 2}`] ? `<p>${innerLinks[`${id}:${i < 2 ? i + 1 : i + 2}`]}</p>` : ''),
    }));
  }
  window.fetch = async (input, options = {}) => {
    const url = new URL(input, location.href);
    requests.push({ path:url.pathname + url.search, headers:options.headers || {} });
    if (options.method && options.method !== 'GET') throw new Error('测试页禁止写操作');
    const topic = url.pathname.match(/^\/t\/(\d+)\.json$/);
    if (topic) {
      const id = topic[1];
      if (id === delayTopic) await new Promise(resolve => { releaseTopic = resolve; });
      if (id === failTopic) return Response.json({}, { status:500 });
      const posts = postsFor(id);
      const classified = id === '100' ? { category_id:61, tags:[{ id:444, name:'人工智能', slug:'444-tag' }, { id:273, name:'Gemini', slug:'gemini' }] } : {};
      return Response.json({ id:Number(id), slug:'search-demo', title:`搜索预览 · 话题 ${id}`, highest_post_number:61, ...classified,
        last_read_post_number:12, post_stream:{ posts:posts.slice(0,20), stream:posts.map(post => post.id) }, user_badges:userBadgesFor(posts.slice(0,20)) });
    }
    const batch = url.pathname.match(/^\/t\/(\d+)\/posts\.json$/);
    if (batch) {
      if (batch[1] === delayBatch) { delayBatch = ''; await new Promise(resolve => { releaseBatch = resolve; }); }
      const posts = postsFor(batch[1]).filter(post => url.searchParams.getAll('post_ids[]').includes(String(post.id)));
      return Response.json({ post_stream:{ posts }, user_badges:userBadgesFor(posts) });
    }
    const numbered = url.pathname.match(/^\/posts\/by_number\/(\d+)\/(\d+)\.json$/);
    if (numbered) {
      const post = postsFor(numbered[1]).find(item => item.post_number === Number(numbered[2]));
      return Response.json(post || {}, { status:post ? 200 : 404 });
    }
    throw new Error(`未模拟的 API: ${url.pathname}`);
  };
  const script = document.createElement('script');
  script.textContent = source.slice(0, startup)
    + '\n  window.searchTestApi = { state, closePanel, setViewMode, clearHoverPreload, posterBadges };\n'
    + source.slice(startup);
  document.head.appendChild(script);
  const { state, closePanel, setViewMode, clearHoverPreload, posterBadges } = window.searchTestApi;
  // 未接管的链接阻止实际离开测试页，记录是否仍可到达站点处理器。
  document.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (link) { nativeClicks.push(link.id); event.preventDefault(); }
  });
  const click = (selector, options = {}) => $(selector).dispatchEvent(new MouseEvent('click', { bubbles:true, cancelable:true, button:0, ...options }));
  const hover = selector => $(selector).dispatchEvent(new PointerEvent('pointerover', { bubbles:true }));
  const article = number => state.list?.querySelector(`article[data-post-number="${number}"]`);
  async function loaded(id) {
    await until(() => state.currentTopicId === String(id) && !state.panel.classList.contains('is-loading') && !state.topicLoadFailed);
    await settle();
  }
  async function close() {
    if (state.open) closePanel();
    await until(() => !history.state?.ldDoubleColumn);
    await settle();
  }
  let running = false;
  async function runTests() {
    if (running) return;
    running = true; $('#run-tests').disabled = true; $('#test-results').replaceChildren();
    if (state.open) await close();
    const base = new URL(location.href); base.hash = ''; base.search = '?q=双栏预览%20in:all&expanded=true';
    history.replaceState({ fixture:true }, '', base.href);
    const originalUrl = location.href;
    const results = [];
    async function test(name, fn) {
      try { await fn(); results.push({ name, pass:true }); }
      catch (error) { results.push({ name, pass:false, error:`${error.message}（话题 ${state.currentTopicId}，楼层 ${state.currentPostNumber}，加载 ${state.panel?.classList.contains('is-loading')}，目标 ${state.currentUrl}）` }); }
      const result = results.at(-1), li = document.createElement('li');
      li.textContent = `${result.pass ? '✓' : '✗'} ${name}${result.error ? ` — ${result.error}` : ''}`;
      $('#test-results').appendChild(li);
    }
    await test('搜索标题悬停预取，且不记录话题浏览', async () => {
      requests = []; hover('#first-result mark'); await wait(120);
      if (innerWidth > 780) {
        assert(requests.some(r => r.path.startsWith('/t/100.json')), '没有预取');
        assert(requests.every(r => !r.headers['Discourse-Track-View']), '预取错误记录浏览');
      } else assert(requests.length === 0, '移动端不应悬停预取');
    });
    await test('标题内高亮文本可打开预览，明确 /1 不被续读位置覆盖', async () => {
      state.viewMode = 'original'; click('#first-result mark'); await loaded(100);
      assert(state.open && state.currentPostNumber === 1, '未显示首帖');
      assert(!nativeClicks.includes('first-result'), '点击继续传播到站点');
      assert(state.parentUrl === originalUrl && location.search === new URL(originalUrl).search, '搜索条件丢失');
      assert(history.state.fixture && history.state.ldDoubleColumn, '历史状态没有保留');
    });
    const topicCategoryRow = () => state.panel.querySelector('.ld-preview-title-block > .ld-preview-heading + .ld-preview-topic-category.topic-category');
    await test('标题下方按原生结构显示父分类、Lv 子分类和标签', async () => {
      const row = topicCategoryRow();
      assert(row && !row.hidden && getComputedStyle(row).display === 'flex', '标题下方没有分类信息行');
      assert(JSON.stringify(categoryCalls.at(-1)) === JSON.stringify({ id:61, ancestors:[36], hideParent:true }), `分类渲染参数错误：${JSON.stringify(categoryCalls.at(-1))}`);
      const names = [...row.querySelectorAll(':scope > a.badge-category__wrapper .badge-category__name')].map(item => item.textContent);
      assert(names.join('|') === '福利羊毛|福利羊毛, Lv2', `分类徽章错误：${names.join('|')}`);
      const tags = [...row.querySelectorAll(':scope > .topic-header-extra > .list-tags > ul.discourse-tags a.discourse-tag')];
      assert(tags.map(tag => tag.textContent).join('|') === '人工智能|Gemini' && tags[0].getAttribute('href') === '/tag/444-tag/444', '标签渲染错误');
      const heading = state.title.getBoundingClientRect(), rect = row.getBoundingClientRect();
      assert(rect.top >= heading.bottom - 1 && rect.height > 0, '分类信息行不在标题下方');
      assert(state.title.textContent === '搜索预览 · 话题 100', '标题文本被改动');
    });
    await test('楼层下方显示 Boost 气泡，已注销用户不显示头像链接', async () => {
      const bubbles = [...article(1).querySelectorAll(':scope > .ld-preview-boosts > .ld-preview-boost')];
      assert(bubbles.length === 2, `Boost 数量不正确：${bubbles.length}`);
      assert(bubbles[0].textContent === '前排支持' && bubbles[0].querySelector('a[href="/u/boost_user"] img'), 'Boost 内容或头像缺失');
      assert(!bubbles[1].querySelector('a, img') && bubbles[1].textContent === '已注销用户的 Boost', '无用户的 Boost 渲染错误');
      assert(!article(2).querySelector('.ld-preview-boosts'), '没有 Boost 的楼层不应渲染容器');
    });
    await test('用户名与头衔沿用 Discourse 类名，站点主题样式生效', async () => {
      const name = article(2).querySelector('.ld-preview-post-header > .ld-preview-author');
      assert(name?.matches('.staff.admin.group--g-team') && name.firstElementChild.matches('a.ld-preview-username[href="/u/local_test"]'), '管理人员名字类名错误');
      assert(getComputedStyle(name.firstElementChild).color === 'rgb(0, 174, 255)', '站点管理人员颜色未生效');
      const title = article(2).querySelector('.ld-preview-user-title');
      assert(title.matches('span.user-title.user-title--种子用户') && getComputedStyle(title).animationName === 'holographic', '站点头衔特效未生效');
      assert(!article(1).querySelector('.ld-preview-author').matches('.staff, .admin, [class*="group--"]'), '普通用户带了多余类名');
      const groupTitle = article(4).querySelector('.ld-preview-user-title');
      assert(groupTitle.matches('.user-title--merchant-shop.user-title--g-merchant') && groupTitle.title === 'g-merchant', '群组头衔类名错误');
      const groupLink = groupTitle.querySelector(':scope > a.user-group[href="/g/g-merchant"]');
      assert(groupLink?.textContent === 'Merchant Shop' && getComputedStyle(groupLink).color === 'rgb(245, 191, 3)', '群组头衔链接或颜色错误');
    });
    await test('名字后显示 Post Badges 徽章图标，按服务端顺序链接到用户徽章页', async () => {
      const icons = [...article(2).querySelectorAll('.ld-preview-post-header > .ld-preview-poster-icons > a')];
      assert(icons.length === 2, `徽章数量不正确：${icons.length}`);
      assert(icons[0].matches('.ld-preview-poster-icon.badge-type-gold[href="/badges/47/devotee?username=local_test"]') && icons[0].title === '连续 365 天访问', '首个徽章链接或说明错误');
      assert(icons[0].querySelector('svg use').getAttribute('href') === '#far-eye' && icons[1].querySelector('svg use').getAttribute('href') === '#seedling', '徽章图标或顺序错误');
      assert(getComputedStyle(icons[0].querySelector('svg')).color === 'rgb(231, 195, 0)' && icons[1].matches('.badge-type-silver'), '徽章颜色错误');
      assert(article(4).querySelector('.ld-preview-poster-icon.badge-type-bronze > img[src="/missing-badge.png"]'), '图片徽章未显示');
      assert(!article(1).querySelector('.ld-preview-poster-icons'), '没有徽章的用户不应渲染容器');
    });
    await test('头像沿用原生 post-avatar 结构，站点光晕与圆角生效，商家光晕照抄', async () => {
      const frame = article(1).querySelector('.ld-preview-post-header > .ld-preview-avatar-frame.post-avatar');
      const avatar = frame?.querySelector(':scope > a.main-avatar[data-user-card="local_test"]:not([href]) > img.ld-preview-avatar.avatar');
      assert(avatar, '头像结构错误');
      const [a, b] = [frame.getBoundingClientRect(), avatar.getBoundingClientRect()];
      assert(a.width === b.width && a.height === b.height && b.width > 0, `头像外框尺寸不符：${a.width}×${a.height} / ${b.width}×${b.height}`);
      assert(getComputedStyle(frame, '::after').boxShadow.includes('rgb(0, 174, 255)'), '站点头像光晕未生效');
      assert(getComputedStyle(avatar).borderRadius === '50%', '默认头像应为圆形');
      assert(getComputedStyle(article(2).querySelector('img.avatar')).borderRadius === '10%', '站点头像圆角未生效');
      const merchant = getComputedStyle(article(4).querySelector('.ld-preview-avatar-frame[data-primary-group="g-merchant"]'), '::after');
      assert(merchant.boxShadow.includes('rgb(245, 191, 3)') && merchant.animationName === 'ld-preview-avatar-pulse', '商家头像光晕错误');
    });
    await test('向下滚动加载的楼层显示 posts.json 返回的徽章', async () => {
      posterBadges.delete(9); state.scroll.scrollTop = state.scroll.scrollHeight;
      await until(() => Boolean(article(22)?.querySelector('.ld-preview-poster-icon[href="/badges/102/-?username=local_test"]')));
    });
    await test('同一话题切换命中回复，跳过已删除楼层仍准确定位', async () => {
      const length = history.length; click('#reply-result'); await until(() => state.currentPostNumber === 4);
      assert(history.length === length, '切换结果堆积历史记录');
      assert(article(4) && state.currentUrl.endsWith('/4'), '命中楼层不正确');
    });
    await test('后退关闭并还原搜索 URL，前进恢复命中回复', async () => {
      history.back(); await until(() => !state.open);
      assert(location.href === originalUrl, '后退没有还原搜索 URL');
      history.forward(); await until(() => state.open); await loaded(100);
      await until(() => state.currentPostNumber === 4);
    });
    await test('关闭按钮保留搜索词、筛选条件及列表滚动位置', async () => {
      await close(); window.scrollTo(0,150); await settle(); const scroll = window.scrollY;
      click('#first-result'); await loaded(100); await close();
      assert(location.href === originalUrl && Math.abs(window.scrollY - scroll) < 2, '关闭没有恢复搜索页状态');
    });
    await test('树状视图可打开首批数据之外的搜索命中回复', async () => {
      state.viewMode = 'tree'; click('#deep-result'); await loaded(200);
      await until(() => Boolean(article(35)));
      assert(requests.some(r => r.path === '/posts/by_number/200/35.json'), '没有按楼层补取命中回复');
    });
    await test('原始视图按实际帖子 ID 定位远端楼层', async () => {
      await setViewMode('original', { persist:false }); click('#deep-result');
      await until(() => state.currentPostNumber === 35); assert(article(35), '命中回复未渲染');
    });
    await test('用户、分类、标签、搜索区外链接保留原生导航', async () => {
      for (const id of ['user-link','category-link','tag-link','outside-search','legacy-user']) {
        click(`#${id}`); assert(nativeClicks.includes(id), `${id} 被错误拦截`);
      }
      assert(state.currentTopicId === '200', '普通链接切换了预览');
    });
    await test('搜索结果中的站外话题链接不被接管', async () => {
      const link = $('#reply-result'), href = link.getAttribute('href'), before = nativeClicks.length;
      link.href = 'https://example.com/t/search-demo/100/4'; click('#reply-result'); link.setAttribute('href', href);
      assert(nativeClicks.length === before + 1 && state.currentTopicId === '200', '站外链接被接管');
    });
    await test('修饰键与中键保留浏览器默认行为', async () => {
      for (const options of [{ ctrlKey:true }, { metaKey:true }, { shiftKey:true }, { altKey:true }, { button:1 }]) {
        const before = nativeClicks.length; click('#first-result', options);
        assert(nativeClicks.length === before + 1 && state.currentTopicId === '200', '修饰键被拦截');
      }
    });
    await test('动态追加的搜索结果无需重新绑定事件', async () => {
      const entry = document.createElement('div'); entry.className = 'fps-result';
      entry.innerHTML = '<div class="fps-topic"><a id="dynamic-result" class="search-link" href="/t/search-demo/400/4">动态结果</a></div>';
      $('.fps-result-entries').appendChild(entry); click('#dynamic-result'); await loaded(400);
      await until(() => state.currentPostNumber === 4); entry.remove();
    });
    await test('搜索结果加载期间再次点击同话题，以最后一次命中楼层为准', async () => {
      delayTopic = '500'; releaseTopic = null; const link = $('#reply-result'), href = link.getAttribute('href');
      link.href = '/t/search-demo/500/4'; click('#reply-result'); await until(() => Boolean(releaseTopic));
      link.href = '/t/search-demo/500/35'; click('#reply-result'); releaseTopic(); delayTopic = '';
      await loaded(500); await until(() => state.currentPostNumber === 35); link.setAttribute('href', href);
    });
    await test('加载失败后再次点击搜索标题可以重试', async () => {
      const link = $('#reply-result'), href = link.getAttribute('href'); failTopic = '600'; link.href = '/t/search-demo/600/4';
      click('#reply-result'); await until(() => state.topicLoadFailed); failTopic = '';
      click('#reply-result'); await loaded(600); await until(() => state.currentPostNumber === 4); link.setAttribute('href', href);
    });
    await test('补载命中楼层期间改点同话题其他结果，最终定位最新结果', async () => {
      const link = $('#reply-result'), href = link.getAttribute('href'); delayBatch = '600'; releaseBatch = null;
      link.href = '/t/search-demo/600/50'; click('#reply-result'); await until(() => Boolean(releaseBatch));
      link.href = '/t/search-demo/600/4'; click('#reply-result'); releaseBatch();
      await until(() => state.currentPostNumber === 4 && !state.panel.classList.contains('is-loading')); link.setAttribute('href', href);
    });
    await test('命中楼层已删除时显示提示，保留当前阅读位置', async () => {
      const link = $('#reply-result'), href = link.getAttribute('href'); const before = state.scroll.scrollTop;
      link.href = '/t/search-demo/600/3'; click('#reply-result');
      await until(() => state.toast.textContent.includes('原楼层暂不可用'));
      assert(Math.abs(state.scroll.scrollTop - before) < 2, '不可用楼层错误跳转到相邻回复'); link.setAttribute('href', href);
    });
    await test('原话题列表标题及回复链接保持可用', async () => {
      click('#legacy-title'); await loaded(300); await until(() => state.currentPostNumber === 13);
      click('#legacy-reply'); await until(() => state.currentPostNumber === 4);
    });
    await test('工具栏与楼层复制链接附带当前用户的分享参数', async () => {
      const button = state.panel.querySelector('.ld-preview-action[aria-label="复制话题链接"]'), before = copied.length;
      button.click(); await until(() => copied.length === before + 1);
      assert(copied.at(-1) === `${location.origin}/t/search-demo/300?u=local_test`, `复制链接不正确：${copied.at(-1)}`);
      assert(state.toast.textContent.includes('链接已复制'), '没有复制提示');
      article(4).querySelector('.ld-preview-post-action[title="复制此楼链接"]').click();
      await until(() => copied.length === before + 2);
      assert(copied.at(-1) === `${location.origin}/t/topic/300/4?u=local_test`, `楼层链接不正确：${copied.at(-1)}`);
    });
    await test('未登录或站点关闭分享用户名时不附带参数', async () => {
      const preloaded = $('#data-preloaded'), original = preloaded.textContent;
      const button = state.panel.querySelector('.ld-preview-action[aria-label="复制话题链接"]'), before = copied.length;
      try {
        preloaded.textContent = JSON.stringify({ ...JSON.parse(original), siteSettings:JSON.stringify({ enable_badges:true, allow_username_in_share_links:false }) });
        button.click(); await until(() => copied.length === before + 1);
        preloaded.textContent = JSON.stringify({ siteSettings:JSON.parse(original).siteSettings });
        button.click(); await until(() => copied.length === before + 2);
        preloaded.remove();
        button.click(); await until(() => copied.length === before + 3);
      } finally {
        preloaded.textContent = original; if (!preloaded.isConnected) document.body.appendChild(preloaded);
      }
      assert(copied.slice(-3).every(url => url === `${location.origin}/t/search-demo/300`), `不应附带参数：${copied.slice(-3).join(' ')}`);
    });
    await test('加载中切换话题时复制正在加载的话题', async () => {
      const button = state.panel.querySelector('.ld-preview-action[aria-label="复制话题链接"]'), before = copied.length;
      const link = $('#reply-result'), href = link.getAttribute('href'); delayTopic = '700'; releaseTopic = null;
      link.href = '/t/search-demo/700/4'; click('#reply-result'); await until(() => Boolean(releaseTopic));
      button.click(); await until(() => copied.length === before + 1);
      assert(copied.at(-1) === `${location.origin}/t/topic/700?u=local_test`, `加载中复制了上一个话题：${copied.at(-1)}`);
      releaseTopic(); delayTopic = ''; await loaded(700); link.setAttribute('href', href);
    });
    await test('加载中清空分类信息，没有分类和标签的话题不显示信息行', async () => {
      const link = $('#reply-result'), href = link.getAttribute('href');
      click('#first-result'); await loaded(100); assert(!topicCategoryRow().hidden, '话题 100 应显示分类');
      delayTopic = '800'; releaseTopic = null; link.href = '/t/search-demo/800/1'; click('#reply-result');
      await until(() => Boolean(releaseTopic));
      assert(topicCategoryRow().hidden && !topicCategoryRow().childElementCount, '加载中仍显示上一个话题的分类');
      releaseTopic(); delayTopic = ''; await loaded(800); link.setAttribute('href', href);
      assert(topicCategoryRow().hidden && getComputedStyle(topicCategoryRow()).display === 'none', '没有分类和标签时应隐藏信息行');
    });
    await test('Discourse 新版模块路径可用，页面不提供渲染函数时不显示', async () => {
      delete discourseModules['discourse/helpers/category-link'];
      discourseModules['discourse/ui-kit/helpers/d-category-link'] = categoryLinkModule;
      try {
        click('#first-result'); await loaded(100);
        assert(!topicCategoryRow().hidden && topicCategoryRow().textContent.includes('福利羊毛, Lv2'), '新版模块路径下没有显示分类');
        const original = window.require; window.require = undefined;
        try {
          click('#legacy-title'); await loaded(300); click('#first-result'); await loaded(100);
          assert(topicCategoryRow().hidden && state.title.textContent === '搜索预览 · 话题 100', '缺少渲染函数时应隐藏信息行且正常显示话题');
        } finally { window.require = original; }
      } finally {
        delete discourseModules['discourse/ui-kit/helpers/d-category-link'];
        discourseModules['discourse/helpers/category-link'] = categoryLinkModule;
      }
    });
    await test('关闭面板清空分类信息', async () => {
      click('#legacy-title'); await loaded(300); click('#first-result'); await loaded(100);
      assert(!topicCategoryRow().hidden, '话题 100 应显示分类');
      await close(); assert(topicCategoryRow().hidden && !topicCategoryRow().childElementCount, '关闭后残留分类信息');
    });
    const backButton = () => state.panel.querySelector('.ld-preview-toolbar > .ld-preview-title-block > .ld-preview-topic-back');
    const offsetOf = number => article(number).getBoundingClientRect().top - state.scroll.getBoundingClientRect().top;
    async function scrollPostTo(number, offset) { state.scroll.scrollTop += offsetOf(number) - offset; await settle(); }
    await test('预览内点击其他话题后标题左侧显示 ←，返回原楼层并还原滚动位置', async () => {
      await close(); state.viewMode = 'original'; click('#first-result'); await loaded(100);
      const button = backButton();
      assert(button?.hidden && getComputedStyle(button).display === 'none', '从搜索结果打开时不应显示返回按钮');
      await scrollPostTo(11, -37); const offset = offsetOf(11), length = history.length;
      article(11).querySelector('a.inner-topic').click(); await loaded(910);
      assert(!button.hidden && getComputedStyle(button).display !== 'none', '没有显示返回按钮');
      assert(button.parentElement === state.title.parentElement && button.nextElementSibling === state.title, '返回按钮不在标题左侧');
      assert(button.title === '返回上一篇：搜索预览 · 话题 100' && button.getAttribute('aria-label') === '返回上一篇', `返回提示错误：${button.title}`);
      assert(history.length === length && history.state.ldPreviewUrl.includes('/910'), '切换话题堆积历史记录');
      button.click(); await loaded(100);
      await until(() => Boolean(article(11)) && Math.abs(offsetOf(11) - offset) < 2);
      assert(button.hidden && state.topicBackStack.length === 0, '回到第一篇后仍显示返回按钮');
      assert(state.currentUrl === `${location.origin}/t/search-demo/100/11?u=test`, `返回地址错误：${state.currentUrl}`);
    });
    await test('多级返回逐级回到来源话题，同话题楼层链接不增加返回记录', async () => {
      article(11).querySelector('a.inner-topic').click(); await loaded(910);
      article(1).querySelector('a.inner-floor').click(); await until(() => state.currentPostNumber === 5);
      assert(state.topicBackStack.length === 1 && backButton().title.endsWith('话题 100'), '同话题跳转改变了返回记录');
      const offset = offsetOf(5);
      article(1).querySelector('a.inner-topic').click(); await loaded(920); await until(() => state.currentPostNumber === 5);
      assert(backButton().title === '返回上一篇：搜索预览 · 话题 910', `第二级返回提示错误：${backButton().title}`);
      backButton().click(); await loaded(910);
      await until(() => Boolean(article(5)) && Math.abs(offsetOf(5) - offset) < 2);
      assert(backButton().title.endsWith('话题 100') && !backButton().hidden, '返回一级后提示错误');
      backButton().click(); await loaded(100); await until(() => Boolean(article(11)));
      assert(backButton().hidden && state.topicBackStack.length === 0, '返回到底后仍有返回记录');
    });
    await test('从列表打开其他话题或关闭面板时清空返回记录', async () => {
      article(11).querySelector('a.inner-topic').click(); await loaded(910);
      assert(!backButton().hidden, '没有显示返回按钮');
      click('#legacy-title'); await loaded(300);
      assert(backButton().hidden && state.topicBackStack.length === 0, '从列表打开后仍可返回');
      click('#first-result'); await loaded(100);
      article(11).querySelector('a.inner-topic').click(); await loaded(910);
      await close(); click('#first-result'); await loaded(100);
      assert(backButton().hidden && state.topicBackStack.length === 0, '关闭面板后仍可返回');
    });
    await test('树状视图同样返回原楼层，目标话题加载失败时仍可返回', async () => {
      await setViewMode('tree', { persist:false }); await until(() => Boolean(article(11))); await settle();
      await scrollPostTo(11, 30); const offset = offsetOf(11);
      const link = article(11).querySelector('a.inner-topic'); failTopic = '930'; link.setAttribute('href', '/t/search-demo/930');
      link.click(); await until(() => state.topicLoadFailed); failTopic = '';
      assert(!backButton().hidden && backButton().title.endsWith('话题 100'), '加载失败时没有返回按钮');
      backButton().click(); await loaded(100);
      await until(() => Boolean(article(11)) && Math.abs(offsetOf(11) - offset) < 2);
      assert(backButton().hidden, '返回后仍显示返回按钮');
      await setViewMode('original', { persist:false });
    });
    await test('← 与标题同行且不撑高标题行，分类和标签与标题文字左对齐', async () => {
      click('#first-result'); await until(() => state.currentPostNumber === 1); await settle();
      const titleLeft = state.title.getBoundingClientRect().left;
      article(11).querySelector('a.inner-topic').click(); await loaded(910);
      const link = article(1).querySelector('a.inner-topic'); link.setAttribute('href', '/t/search-demo/100');
      link.click(); await loaded(100);
      const button = backButton().getBoundingClientRect(), title = state.title.getBoundingClientRect();
      const row = topicCategoryRow().getBoundingClientRect(), center = rect => rect.top + rect.height / 2;
      assert(!topicCategoryRow().hidden && !backButton().hidden, '需要同时显示返回按钮和分类信息行');
      // 分类列让出按钮宽度后标签可能折行，这里只要求按钮本身不增加标题行高度。
      const firstRow = parseFloat(getComputedStyle(state.title.parentElement).gridTemplateRows);
      assert(Math.abs(firstRow - title.height) < 0.5, `返回按钮撑高了标题行：${firstRow} / ${title.height}`);
      assert(Math.abs(center(button) - center(title)) < 1.5, `返回按钮没有与标题同行：${center(button)} / ${center(title)}`);
      assert(button.right <= title.left && Math.abs(row.left - title.left) < 1, `分类信息行没有与标题文字对齐：${row.left} / ${title.left}`);
      assert(Math.abs(button.left + 6 - titleLeft) < 1, `返回按钮起点偏离原标题起点：${button.left} / ${titleLeft}`);
      await close();
    });
    await test('双栏收窄后长搜索标题无横向溢出，关闭恢复布局', async () => {
      await close(); state.viewMode = 'original'; click('#first-result'); await loaded(100); await settle();
      const wrapper = $('#main-outlet-wrapper'), topic = $('#deep-result').closest('.fps-topic');
      assert(topic.scrollWidth <= topic.clientWidth + 1, '长标题撑破搜索结果');
      if (innerWidth > 780) assert(wrapper.getBoundingClientRect().right <= state.panel.getBoundingClientRect().left + 1, '左右栏重叠');
      else assert(getComputedStyle($('#main-outlet')).visibility === 'hidden', '移动端列表未隐藏');
      await close(); assert(!document.body.classList.contains('ld-double-column-open'), '关闭后残留双栏样式');
    });
    const failures = results.filter(result => !result.pass);
    $('#test-status').textContent = `${results.length - failures.length} / ${results.length} 项通过`;
    $('#test-status').dataset.failures = String(failures.length);
    clearHoverPreload(); state.viewMode = 'original'; click('#first-result'); await loaded(100);
    window.scrollTo(0,0); await settle();
    window.searchTestResults = results; running = false; $('#run-tests').disabled = false;
  }
  $('#run-tests').addEventListener('click', runTests);
  await runTests();
})().catch(error => { document.querySelector('#test-status').textContent = `测试启动失败：${error.stack}`; });
