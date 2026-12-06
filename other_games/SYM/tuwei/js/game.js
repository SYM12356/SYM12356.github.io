/* ===================================================================
 * game.js — 主游戏：状态机、循环、交互、HUD、撤离、移动端控制
 * =================================================================== */
window.game = (function(){
  'use strict';

  var G={
    state:'menu',           // menu / playing / paused / result / panel
    gameTime:0, sessionTime:0,
    signalFired:false,
    noiseEvents:[],
    inventory:null,
    enemies:[],
    interactTarget:null,
    looting:false, lootT:0, lootData:null,
    extracting:false, extractT:0, extractEx:null,
    effects:[],
    tracers:[],
    touchMode:false,
    frameCount:0
  };
  var lastT=0, rafId=0;
  var canvas;
  var API; // 公共接口对象，供 Player/EnemyManager 回调使用

  // ---------- 启动 ----------
  function boot(){
    canvas=$('game-canvas');
    var s=Save.load();
    applySettings(s.settings);
    Audio2.setVolume(s.settings.volume/100);
    UI.renderHelp();
    // 首次进入：触屏设备自动使用低画质，保证帧率
    if(!s.settings.qualityChosen){
      s.settings.quality=IS_HANDHELD?'low':'medium';
      s.settings.qualityChosen=true;
      Save.save();
    }
    G.touchMode=s.settings.control==='mobile'||(s.settings.control!=='pc'&&IS_HANDHELD);
    document.body.classList.toggle('touch-mode',G.touchMode);

    // 加载进度：先载入 Blender 低模资产，再生成场景
    setLoad(10,'载入美术资源…');
    setTimeout(function(){
      Assets.load(function(){
        setLoad(38,'初始化渲染器…');
        var ctx=World.init(canvas,s.settings.quality);
        setLoad(62,'生成学院场景…');
        setTimeout(function(){
          Player.init(World.getCamera());
          ctx.scene.add(World.getCamera()); // 相机加入场景以挂载视图模型
          EnemyManager.init(ctx.scene);
          setLoad(90,'装载系统…');
          setTimeout(function(){
            setLoad(100,'就绪');
            setTimeout(function(){
              hide('screen-loading');show('screen-menu');
              refreshMenu();
              // 线上（HTTP/HTTPS）显示返回个人站入口；本地双击打开时隐藏
              var back=$('btn-back-site');
              if(back)back.hidden=(location.protocol==='file:');
              bindUI();bindMobile();
              lastT=U.now();loop();
            },300);
          },150);
        },120);
      });
    },100);
  }
  function setLoad(p,t){$('load-fill').style.width=p+'%';$('load-text').textContent=t;}

  function applySettings(st){
    if(!st)return;
    sensGlobal=st.sens||8;
    if(Player&&Player.setSens)Player.setSens(sensGlobal);
  }
  var sensGlobal=8;

  function refreshMenu(){
    var s=Save.get();
    $('menu-record').textContent='资产：¥'+s.cash+' · 等级 '+s.level;
    $('menu-meta').textContent='角色：汪义轩 · 高年级成年学员';
  }

  // ---------- UI 绑定 ----------
  function backToMenu(){
    document.querySelectorAll('.screen').forEach(function(sc){
      if(sc.id!=='screen-loading')sc.classList.add('hidden');
    });
    hide('mobile-controls');hide('hud');
    show('screen-menu');refreshMenu();
    G.state='menu';
    Input.setEnabled(false);Input.exitLock();Input.resetTouch();
  }
  function closeTopPanel(){
    var open=document.querySelector('.screen:not(.hidden)');
    if(open&&['screen-menu','screen-loading','screen-pause'].indexOf(open.id)<0){
      if(open.id==='screen-inventory'){hide('screen-inventory');resumeFromPanel();return;}
      if(open.id==='screen-map'){hide('screen-map');resumeFromPanel();return;}
      if(open.id==='screen-skills'){
        hide('screen-skills');
        G.state=window._skillsFrom==='stash'?'panel':'menu';
        return;
      }
      if(open.id==='screen-settings'){
        hide('screen-settings');
        if(window._settingsFrom==='pause'){show('screen-pause');G.state='paused';}
        else backToMenu();
        return;
      }
      hide(open.id);
      if(G.state==='playing')resumeFromPanel();else backToMenu();
      return;
    }
    if(G.state==='playing'){pause();return;}
    if(G.state==='paused'){resume();return;}
  }

  function bindUI(){
    $('btn-start').onclick=function(){Audio2.init();Audio2.resume();openStash();};
    $('btn-explore').onclick=function(){Audio2.init();Audio2.resume();startRaid(true);};
    $('btn-stash-menu').onclick=function(){Audio2.init();openStash();};
    $('btn-skills-menu').onclick=function(){openSkills('menu');};
    $('btn-skills-stash').onclick=function(){openSkills('stash');};
    $('btn-help').onclick=function(){show('screen-help');};
    $('btn-settings').onclick=function(){openSettings('menu');};
    $('btn-go-deploy').onclick=function(){startRaid();};
    $('btn-equip-suggest').onclick=function(){UI.suggestLoadout();};
    $('btn-result-stash').onclick=function(){show('screen-stash');UI.renderStash();hide('screen-result');G.state='panel';};
    $('btn-result-again').onclick=function(){startRaid();};
    $('btn-resume').onclick=function(){resume();};
    $('btn-pause-settings').onclick=function(){openSettings('pause');};
    $('btn-abandon').onclick=function(){hide('screen-pause');
      if(G.exploreMode)endRaid(true,'探索结束 · 战利品已保留');
      else endRaid(false,'放弃行动');
    };
    $('btn-reset-save').onclick=function(){
      if(confirm('确定重置所有存档？此操作不可撤销。')){
        Save.reset();applySettings(Save.get().settings);refreshMenu();
        if(World.applyQuality)World.applyQuality(Save.get().settings.quality);
        $('set-quality').value=Save.get().settings.quality;
        Toast.show('存档已重置','bad');
      }
    };

    // 关闭按钮：关掉面板后一定回到一个可见界面（修复关闭仓库后黑屏）
    document.querySelectorAll('[data-close]').forEach(function(b){
      b.onclick=function(){
        var which=b.getAttribute('data-close');
        hide('screen-'+which);
        if(which==='inventory'){resumeFromPanel();return;}
        if(which==='map'){resumeFromPanel();return;}
        if(which==='skills'){
          if(window._skillsFrom==='stash')G.state='panel';else G.state='menu';
          return;
        }
        if(which==='settings'){
          if(window._settingsFrom==='pause'){show('screen-pause');G.state='paused';}
          else backToMenu();
          return;
        }
        backToMenu();
      };
    });

    // 设置
    var st=Save.get().settings;
    $('set-quality').value=st.quality;
    $('set-fov').value=st.fov;$('fov-val').textContent=st.fov;
    $('set-sens').value=st.sens;$('sens-val').textContent=st.sens;
    $('set-volume').value=st.volume;$('vol-val').textContent=st.volume;
    $('set-control').value=st.control;
    $('set-assist').checked=st.assist!==false;
    $('set-quality').onchange=function(e){
      var q=e.target.value,cfg=Save.get().settings;
      cfg.quality=q;cfg.qualityChosen=true;Save.save();
      if(World.applyQuality)World.applyQuality(q);
      Toast.show('画质已调整（阴影与分辨率即时生效）');
    };
    $('set-fov').oninput=function(e){$('fov-val').textContent=e.target.value;World.getCamera().fov=+e.target.value;World.getCamera().updateProjectionMatrix();Save.get().settings.fov=+e.target.value;Save.save();};
    $('set-sens').oninput=function(e){$('sens-val').textContent=e.target.value;sensGlobal=+e.target.value;if(Player.setSens)Player.setSens(sensGlobal);Save.get().settings.sens=+e.target.value;Save.save();};
    $('set-volume').oninput=function(e){$('vol-val').textContent=e.target.value;Audio2.setVolume(e.target.value/100);Save.get().settings.volume=+e.target.value;Save.save();};
    $('set-control').onchange=function(e){
      var cfg=Save.get().settings;cfg.control=e.target.value;
      G.touchMode=e.target.value==='mobile'||(e.target.value==='auto'&&IS_HANDHELD);
      Input.resetTouch();
      document.body.classList.toggle('touch-mode',G.touchMode);
      if(G.state==='playing'){if(G.touchMode){show('mobile-controls');Input.exitLock();}else{hide('mobile-controls');Input.requestLock(canvas);}}
      Save.save();Toast.show('操作模式：'+e.target.options[e.target.selectedIndex].text);
    };
    $('set-assist').onchange=function(e){
      Save.get().settings.assist=!!e.target.checked;Save.save();
      Toast.show(e.target.checked?'已开启触控辅助瞄准':'已关闭触控辅助瞄准');
    };

    // 菜单快捷键
    document.addEventListener('keydown',function(e){
      if(e.code==='Escape'){closeTopPanel();}
      if(e.code==='Tab'&&G.state==='playing'){e.preventDefault();openInventory();}
      if(e.code==='KeyM'){
        if(G.state==='playing')openMap();
        else if(G.state==='panel'&&!$('screen-map').classList.contains('hidden'))closeMap();
      }
    });

    // 指针锁丢失后，点画面重新锁定（地图/面板关闭后键鼠可继续操作）
    canvas.addEventListener('click',function(){
      if(G.state==='playing'&&!G.touchMode&&!Input.isLocked())Input.requestLock(canvas);
    });

    // 切后台自动暂停，避免手机锁屏/切应用时被打死
    document.addEventListener('visibilitychange',function(){
      if(document.hidden&&G.state==='playing')pause();
    });
  }

  function openSettings(from){
    window._settingsFrom=from;show('screen-settings');
    if(G.state==='menu')G.state='panel';
  }

  function openMap(){
    if(G.state!=='playing')return;
    G.state='panel';Input.setEnabled(false);Input.exitLock();Input.resetTouch();
    hide('mobile-controls');
    TacticalMap.render($('map-canvas'),API);
    var pp=Player.p;
    var near=Extraction.nearest(pp.pos.x,pp.pos.z,G);
    $('map-note').textContent=near.ex?('最近撤离点：'+near.ex.name+' '+Math.round(near.dist)+' m'):'暂无可用撤离点';
    show('screen-map');
  }
  function closeMap(){
    hide('screen-map');
    if(G.state==='panel')resumeFromPanel();
  }
  function openSkills(from){
    window._skillsFrom=from||'menu';
    UI.renderSkills();
    show('screen-skills');
  }

  function openStash(){hide('screen-menu');show('screen-stash');UI.renderStash();G.state='panel';}

  // ---------- 开始一局 ----------
  function startRaid(explore){
    G.exploreMode=!!explore;
    hide('screen-stash');hide('screen-menu');hide('screen-result');hide('screen-settings');hide('screen-help');
    Audio2.init();Audio2.resume();Audio2.startAmbience();
    var s=Save.get();
    // 校验配置
    var lo=s.loadout;
    if(!lo.weapon||!DATA.WEAPONS[lo.weapon]||!Save.hasItem(lo.weapon,1)){
      lo.weapon='w_pistol';
      if(!Save.hasItem('w_pistol',1))Save.addItem('w_pistol',1);
    }
    if(!lo.ammoBox||!DATA.AMMO_BOX[lo.ammoBox])lo.ammoBox='box_normal';
    if(!Save.hasItem(lo.ammoBox,1))lo.ammoBox='box_normal';

    // 构建局内背包
    G.inventory=makeInventory(lo);
    Inv.takeFromStash(G.inventory,{weapon:lo.weapon,ammoBox:lo.ammoBox,mags:lo.mags||2,meds:lo.meds,armor:lo.armor,helmet:lo.helmet});

    Player.reset(lo,s.skills);
    // 同步护甲/头盔到玩家（防脏存档里的无效 id）
    Player.p.armor=lo.armor&&DATA.ARMOR_ITEMS[lo.armor]?DATA.ARMOR_ITEMS[lo.armor].armor:0;
    Player.p.helmet=lo.helmet&&DATA.ARMOR_ITEMS[lo.helmet]?DATA.ARMOR_ITEMS[lo.helmet].armor:0;
    // 同步弹药到武器
    if(Player.p.weapon){
      var bDef=DATA.AMMO_BOX[lo.ammoBox]||DATA.AMMO_BOX.box_normal;
      Player.p.weapon.ammoType=bDef.ammo;
      Player.p.weapon.reserve=G.inventory.ammo[bDef.ammo];
    }
    // 清理上一局敌人掉落的搜刮点（否则每次局都会累积一批幽灵掉落）
    var spots=World.getLootSpots();
    for(var si=spots.length-1;si>=0;si--){if(spots[si]._drop)spots.splice(si,1);}

    EnemyManager.clear();
    if(!G.exploreMode)EnemyManager.spawnAll();
    G.enemies=EnemyManager.getList();

    G.gameTime=0;G.sessionTime=0;G.signalFired=false;
    G.noiseEvents=[];G.effects=[];G.tracers=[];
    G.extracting=false;G.looting=false;G.interactTarget=null;
    // 重置搜刮点
    World.getLootSpots().forEach(function(sp){sp.used=false;sp.mesh.visible=true;});
    // 相机 FOV
    World.getCamera().fov=s.settings.fov;World.getCamera().updateProjectionMatrix();

    show('hud');
    Input.resetTouch();
    Input.setEnabled(true);
    document.body.classList.toggle('touch-mode',G.touchMode);
    if(G.touchMode){
      show('mobile-controls');Input.exitLock();
    }else{hide('mobile-controls');Input.requestLock(canvas);}
    G.state='playing';
    if(G.exploreMode)Toast.show('探索模式 · 无敌人 · 自由搜刮');
    else Toast.show('已进入云杉学院 · 搜刮后沿指引撤离');
    if(G.touchMode&&!G._touchHintShown){
      G._touchHintShown=true;
      setTimeout(function(){Toast.show('左摇杆移动 · 右侧滑动视角 · 摇杆推满冲刺','good',2800);},1200);
    }
    updateHUD();
  }

  // ---------- 暂停/恢复 ----------
  function pause(){
    if(G.state!=='playing')return;
    G.state='paused';Input.setEnabled(false);Input.exitLock();Input.resetTouch();
    hide('mobile-controls');
    show('screen-pause');
  }
  function resume(){
    hide('screen-pause');hide('screen-settings');
    G.state='playing';Input.setEnabled(true);Input.resetTouch();
    if(G.touchMode)show('mobile-controls');else Input.requestLock(canvas);
    lastT=U.now();
  }
  function openInventory(){
    if(G.state!=='playing')return;
    G.state='panel';Input.setEnabled(false);Input.exitLock();Input.resetTouch();
    hide('mobile-controls');
    UI.renderInventory(G);show('screen-inventory');
  }
  function resumeFromPanel(){
    if(G.state==='panel'){
      G.state='playing';Input.setEnabled(true);Input.resetTouch();
      if(G.touchMode)show('mobile-controls');else Input.requestLock(canvas);
      lastT=U.now();
    }
  }

  // ---------- 主循环 ----------
  function loop(){
    rafId=requestAnimationFrame(loop);
    var t=U.now(),dt=Math.min(0.05,t-lastT||0.016);lastT=t;
    G.frameCount++;

    if(G.state==='playing'){
      G.gameTime+=dt;G.sessionTime+=dt;
      Player.update(dt,API);
      Player.updateMed(dt);
      EnemyManager.update(dt,API);
      updateInteract(dt);
      updateExtraction(dt);
      updateEffects(dt);
      World.update(dt,G.gameTime);
      // 清理噪声
      G.noiseEvents=G.noiseEvents.filter(function(n){return (U.now()-n.time)<0.5;});
      // 触屏设备降低 DOM/小地图刷新频率，把主线程留给渲染
      var hudEvery=G.touchMode?3:1;
      if(G.frameCount%hudEvery===0)updateHUD();
      if(G.frameCount%(G.touchMode?4:1)===0)renderMinimap();
    }else if(G.state==='paused'||G.state==='panel'){
      World.update(dt*0.2,G.gameTime);
    }
    World.getRenderer().render(World.getScene(),World.getCamera());
    Input.clearJust();
  }

  // ---------- 交互（搜刮/配电箱）----------
  function updateInteract(dt){
    var pp=Player.p;
    if(G.looting){
      G.lootT-=dt;
      $('loot-bar-fill').style.width=((1-G.lootT/G.lootDur)*100)+'%';
      if(G.lootT<=0){finishLoot();}
      return;
    }
    // 找最近可交互对象
    var target=null,bd=3.2;
    // 地面容器/配电箱：在屋顶（y 高）时不能隔空互动
    var onGroundLevel=pp.pos.y<3.5;
    if(onGroundLevel)World.getLootSpots().forEach(function(sp){
      if(sp.used)return;
      var d=U.dist(pp.pos.x,pp.pos.z,sp.x,sp.z);
      if(d<bd){bd=d;target={type:'loot',spot:sp,dist:d};}
    });
    if(onGroundLevel)DATA.MAP.levers.forEach(function(l){
      if(World.leverActivated(l.id))return;
      var d=U.dist(pp.pos.x,pp.pos.z,l.x,l.z);
      if(d<bd){bd=d;target={type:'lever',lever:l,dist:d};}
    });
    // 检修梯：攀爬/下屋顶
    var ladder=World.getLadder();
    if(ladder){
      if(pp.pos.y>=ladder.topY-1){
        // 已在屋顶：走到梯子顶端附近可下来
        var rd=U.dist(pp.pos.x,pp.pos.z,ladder.topX,ladder.topZ);
        if(rd<4){bd=rd;target={type:'ladderDown',dist:rd};}
      }else if(pp.pos.y<3){
        // 地面：靠近梯子底部可上去
        var ld=U.dist(pp.pos.x,pp.pos.z,ladder.x,ladder.z);
        if(ld<3.2){bd=ld;target={type:'ladderUp',dist:ld};}
      }
    }
    G.interactTarget=target;
    var prompt=$('hud-prompt');
    if(target){
      var label=target.type==='loot'?'搜刮容器':target.type==='lever'?'激活 '+target.lever.label:
        target.type==='ladderUp'?'攀爬检修梯':'沿检修梯下到地面';
      prompt.textContent=(G.touchMode?'互动 · ':'[F] ')+label;
      prompt.classList.remove('hidden');
      var ib=$('btn-interact');if(ib)ib.classList.add('hot');
      if(Input.down('KeyF')||Input.touch.interact){
        if(target.type==='loot')startLoot(target.spot);
        else if(target.type==='ladderUp'){
          pp.pos.set(ladder.topX,ladder.topY+pp.height,ladder.topZ);pp.vy=0;pp.onGround=true;
          Toast.show('已攀上体育馆屋顶');Audio2.step();
        }else if(target.type==='ladderDown'){
          pp.pos.set(ladder.x,pp.height,ladder.z);pp.vy=0;pp.onGround=true;
          Toast.show('已下到地面');Audio2.step();
        }else if(target.type==='lever'){
          World.activateLever(target.lever.id);
          Toast.show('已激活 '+target.lever.label+' · 西侧检修门开放','good');
          Audio2.beep(680,0.2,0.1);
          makeNoise(target.lever.x,target.lever.z,25);
        }
      }
    }else{
      prompt.classList.add('hidden');
      var ib2=$('btn-interact');if(ib2)ib2.classList.remove('hot');
    }
  }
  function startLoot(spot){
    var skill=Save.get().skills.s_scav||0;
    G.looting=true;
    G.lootDur=Math.max(0.8,2.6-skill*0.2);
    G.lootT=G.lootDur;
    G.lootSpot=spot;
    G.lootData=LootGen.generate(spot.tier);
    $('hud-loot-progress').classList.remove('hidden');
    Audio2.beep(200,0.1,0.04);
  }
  function finishLoot(){
    G.looting=false;
    $('hud-loot-progress').classList.add('hidden');
    var spot=G.lootSpot;
    spot.used=true;spot.mesh.visible=false;
    var gained=[];
    G.lootData.forEach(function(it){
      var def=DATA.ITEMS[it.id];if(!def)return;
      var ok=false;
      if(def.category==='ammo'){Inv.addAmmo(G.inventory,def.ammo,def.count*it.qty);ok=true;}
      else if(def.category==='med'){
        // 医疗品只记在 meds 栏；若同时塞进 items，撤离结算会重复入库
        G.inventory.meds[it.id]=(G.inventory.meds[it.id]||0)+it.qty;
        Inv.calcWeight(G.inventory);ok=true;
      }else ok=Inv.add(G.inventory,it.id,it.qty);
      if(ok)gained.push(def.name+'×'+it.qty);
    });
    if(gained.length){
      Toast.show('获得：'+gained.slice(0,4).join('、')+(gained.length>4?' 等':''),'good');
      Progress.updateQuest('loot',gained.length);
      Audio2.beep(600,0.1,0.07);
    }else Toast.show('背包已满','bad');
    makeNoise(spot.x,spot.z,12);
    updateHUD();
  }

  // ---------- 撤离 ----------
  function trySignal(){
    if(G.state!=='playing'||G.signalFired)return false;
    var pp=Player.p;
    var roof=DATA.MAP.extracts.find(function(e){return e.id==='roof';});
    if(!roof)return false;
    if(U.dist(pp.pos.x,pp.pos.z,roof.x,roof.z)<10&&pp.pos.y>8){
      G.signalFired=true;
      Toast.show('信号弹已发射 · 屋顶撤离点开放','good');Audio2.beep(880,0.4,0.15);
      makeNoise(pp.pos.x,pp.pos.z,80);
      return true;
    }
    Toast.show('需要在体育馆屋顶发射信号弹','bad');
    return false;
  }
  function updateExtraction(dt){
    var pp=Player.p;
    var near=Extraction.nearest(pp.pos.x,pp.pos.z,G);
    // 信号弹发射（PC 按 G / 触屏点「信号」）
    if(Input.pressed('KeyG'))trySignal();
    if(G.extracting){
      G.extractT-=dt;
      $('extract-countdown').textContent=U.fmtTime(G.extractT);
      if(U.dist(pp.pos.x,pp.pos.z,G.extractEx.x,G.extractEx.z)>5||Math.abs(pp.pos.y-(G.extractEx.y||0))>3.5){
        G.extracting=false;$('hud-extract').classList.add('hidden');Toast.show('离开撤离区，倒计时取消','bad');
      }else if(G.extractT<=0){
        endRaid(true,'成功从'+G.extractEx.name+'撤离');
      }
      return;
    }
    if(near.ex&&near.dist<4&&Math.abs(pp.pos.y-(near.ex.y||0))<3.5){
      var open=Extraction.status(near.ex,G);
      if(open){
        if(!G._extractPrompted){Toast.show('到达 '+near.ex.name+' · '+(G.touchMode?'点「互动」撤离':'长按 F 撤离'));G._extractPrompted=true;}
        if(Input.down('KeyF')||Input.touch.interact){
          G.extracting=true;G.extractT=6;G.extractEx=near.ex;
          $('hud-extract').classList.remove('hidden');
          Toast.show('开始撤离，保持在该区域 6 秒');
        }
      }else{
        $('hud-prompt').textContent='[锁定] '+near.ex.name+' · '+near.ex.label;
        $('hud-prompt').classList.remove('hidden');
      }
    }else{
      G._extractPrompted=false;
    }
  }

  // ---------- 结束一局 ----------
  function endRaid(success,reason){
    if(G.state==='result')return;
    G.state='result';
    Input.setEnabled(false);Input.exitLock();Input.resetTouch();Audio2.stopAmbience();
    hide('hud');hide('mobile-controls');hide('hud-extract');hide('screen-pause');

    var s=Save.get();
    s.stats=s.stats||{};
    var lootValue=0,lootLines=[];
    if(success){
      // 结算战利品
      G.inventory.items.forEach(function(it){
        var def=DATA.ITEMS[it.id];
        if(def&&def.category==='valuable'){lootValue+=def.cost*it.qty;}
        if(def)lootLines.push({name:def.name,qty:it.qty,val:def.cost*it.qty});
      });
      // 变卖贵重物，其余存入仓库
      G.inventory.items=G.inventory.items.filter(function(it){
        return !DATA.ITEMS[it.id]||DATA.ITEMS[it.id].category!=='valuable';
      });
      Inv.bankToStash(G.inventory);
      Save.addCash(lootValue);
      Save.addXP(150+Player.p.kills*20+lootLines.length*5);
      s.stats.extracts=(s.stats.extracts||0)+1;
      Progress.updateQuest('extract',1);
    }else{
      // 休闲模式：阵亡仅损失拾取物与医疗，保留主武器与护甲，避免卡死
      var lo=s.loadout;
      if(lo.weapon&&DATA.WEAPONS[lo.weapon])Save.addItem(lo.weapon,1);
      if(lo.armor&&DATA.ARMOR_ITEMS[lo.armor])Save.addItem(lo.armor,1);
      s.stats.deaths=(s.stats.deaths||0)+1;
    }
    s.stats.kills=(s.stats.kills||0)+Player.p.kills;
    s.stats.elites=(s.stats.elites||0)+EnemyManager.elitesKilled();
    s.stats.loot=(s.stats.loot||0)+lootLines.length;
    Save.save();
    Progress.updateQuest('kill',Player.p.kills);
    Progress.updateQuest('elite',EnemyManager.elitesKilled());

    // 显示结算
    $('result-title').textContent=success?'撤离成功':'行动失败';
    $('result-title').className=success?'':'fail';
    $('result-sub').textContent=reason;
    $('result-stats').innerHTML=
      '<div class="stat">击倒<b>'+Player.p.kills+'</b></div>'+
      '<div class="stat">爆头<b>'+Player.p.headshots+'</b></div>'+
      '<div class="stat">战利品<b>'+lootLines.length+'</b></div>'+
      '<div class="stat">收益<b>¥'+lootValue+'</b></div>'+
      '<div class="stat">时长<b>'+U.fmtTime(G.sessionTime)+'</b></div>';
    $('result-loot').innerHTML=lootLines.length?
      lootLines.map(function(l){return '<div class="loot-line"><span>'+l.name+' ×'+l.qty+'</span><b>'+(l.val>0?'¥'+l.val:'存入仓库')+'</b></div>';}).join('')
      :'<div style="text-align:center">没有带回战利品</div>';
    show('screen-result');
    refreshMenu();
  }

  // ---------- 事件回调 ----------
  function onEnemyKilled(e){
    Player.p.kills++;
    Audio2.beep(240,0.15,0.08);
    killfeed('你击倒了 '+e.typeDef.name);
    // 掉落物生成在尸体处
    var drops=LootGen.fromEnemy(e);
    drops.forEach(function(it){
      // 直接加入可搜刮点
      World.getLootSpots().push({
        x:e.pos.x,z:e.pos.z,mesh:{visible:true,children:[],material:null},used:false,tier:e.typeDef.lootTier,
        _drop:true,_items:[it]
      });
    });
  }
  function onPlayerDeath(){
    setTimeout(function(){endRaid(false,'你在行动中阵亡，带入与拾取物资已损失');},1200);
  }
  function onPlayerDamaged(amount){
    updateHUD();
  }
  function onHit(part,amount,enemy){
    var hm=$('hud-hitmarker');hm.style.opacity='1';
    setTimeout(function(){hm.style.opacity='0';},120);
    if(part==='head')killfeed('爆头！');
  }
  function killfeed(msg){
    var kf=el('div','kf',msg);
    $('hud-killfeed').appendChild(kf);
    setTimeout(function(){kf.style.opacity='0';kf.style.transition='opacity .4s';setTimeout(function(){kf.remove();},420);},3200);
  }
  function makeNoise(x,z,radius){
    G.noiseEvents.push({x:x,z:z,radius:radius,time:U.now()});
  }
  function spawnImpact(point,obj){
    if(!point)return;
    var m=new THREE.Mesh(new THREE.SphereGeometry(0.06,5,4),new THREE.MeshBasicMaterial({color:0xcccccc,transparent:true,opacity:0.8}));
    m.position.copy(point);World.getScene().add(m);
    G.effects.push({mesh:m,life:0.6,max:0.6});
  }
  function spawnTracer(from,to){
    var geo=new THREE.BufferGeometry().setFromPoints([from,to]);
    var mat=new THREE.LineBasicMaterial({color:0xffaa44,transparent:true,opacity:0.7});
    var line=new THREE.Line(geo,mat);World.getScene().add(line);
    G.effects.push({mesh:line,life:0.12,max:0.12});
  }
  function updateEffects(dt){
    for(var i=G.effects.length-1;i>=0;i--){
      var e=G.effects[i];e.life-=dt;
      if(e.life<=0){World.getScene().remove(e.mesh);G.effects.splice(i,1);}
      else if(e.mesh.material)e.mesh.material.opacity=0.8*(e.life/e.max);
    }
  }

  // ---------- HUD ----------
  function updateHUD(){
    if(!Player.p)return;
    var pp=Player.p;
    $('health-fill').style.width=(pp.hp/pp.maxHp*100)+'%';
    $('health-fill').style.background=pp.hp/pp.maxHp>0.5?'var(--good)':pp.hp/pp.maxHp>0.25?'var(--warn)':'var(--danger)';
    $('health-num').textContent=Math.ceil(pp.hp);
    $('stam-fill').style.width=(pp.stam/pp.maxStam*100)+'%';
    // 部位
    document.querySelectorAll('#hud-parts .part').forEach(function(el){
      var v=pp.parts[el.getAttribute('data-part')];
      el.className='part'+(v<=0?' black':v<50?' hurt':'');
    });
    // 状态
    var st=[];if(pp.status.bleed)st.push('出血');if(pp.status.pain)st.push('疼痛');if(pp.status.fracture)st.push('骨折');
    $('hud-status').innerHTML=st.map(function(s){return '<span class="status-chip">'+s+'</span>';}).join('');

    if(pp.weapon){
      $('weapon-name').textContent=pp.weapon.def.name;
      $('ammo-mag').textContent=pp.weapon.mag;
      $('ammo-res').textContent=pp.weapon.reserve;
      $('ammo-type').textContent=DATA.AMMO[pp.weapon.ammoType].name;
      $('fire-mode').textContent=pp.weapon.def.auto?'全自动':'半自动';
    }else{
      $('weapon-name').textContent='未装备';$('ammo-mag').textContent='--';$('ammo-res').textContent='--';
    }
    // 罗盘（相机朝 -Z 为北，yaw 增大朝西，故取负）
    var deg=((-pp.yaw*180/Math.PI)%360+360)%360;
    var dirs=['N','NE','E','SE','S','SW','W','NW'];
    $('compass-dir').textContent=dirs[Math.round(deg/45)%8];
    $('compass-deg').textContent=String(Math.round(deg)).padStart(3,'0')+'°';
    // 准星 ADS / 狙击镜覆盖层
    $('hud-crosshair').classList.toggle('ads',pp.ads);
    var scoped=pp.ads&&pp.isMarksman&&pp.adsT>0.55;
    var scopeEl=$('scope-overlay');
    scopeEl.classList.toggle('hidden',!scoped);
    scopeEl.classList.toggle('bolting',!!pp.bolt);
    if(scoped){
      var zoom=pp.weapon&&pp.weapon.def.type==='sniper'?4:2;
      $('scope-zoom').textContent=zoom.toFixed(1)+'×';
      var br=$('scope-breath');br.classList.toggle('active',!!pp.breath);
      br.textContent=pp.breath?'屏息中…':(pp.stam<10?'体力不足':'屏息 [Shift]');
      var dir=new THREE.Vector3();World.getCamera().getWorldDirection(dir);
      var hit=World.raycast(World.getCamera().position,dir,260);
      $('scope-range').textContent=hit.hit?Math.round(hit.dist)+' m':'---- m';
    }
    // 触控按钮状态
    if(G.touchMode){
      var stance=pp.prone?'趴姿':pp.crouch?'蹲姿':'站姿';
      var sb=$('btn-stance');if(sb&&sb.textContent!==stance)sb.textContent=stance;
      var ab=$('btn-ads');if(ab)ab.classList.toggle('on',!!pp.ads);
      var sigBtn=$('btn-signal');
      if(sigBtn&&!G.signalFired){
        var roof=DATA.MAP.extracts.filter(function(e){return e.id==='roof';})[0];
        var ok=!!roof&&pp.pos.y>8&&U.dist(pp.pos.x,pp.pos.z,roof.x,roof.z)<10;
        sigBtn.classList.toggle('hot',ok);
      }else if(sigBtn){sigBtn.classList.remove('hot');}
    }
    // 快捷槽
    document.querySelectorAll('#hud-quick .slot').forEach(function(s,i){
      s.classList.toggle('active',i===pp.activeSlot);
    });
    // 目标 / 撤离
    if(!G.extracting){
      $('objective-text').textContent=G.exploreMode?
        '【探索模式】自由搜刮 · 沿指引撤离':
        '搜刮物资 · 寻找撤离点 · 已击倒 '+pp.kills;
    }
    // 区域标签
    var zone=DATA.MAP.zones.find(function(z){return Math.abs(pp.pos.x-z.x)<z.w/2&&Math.abs(pp.pos.z-z.z)<z.d/2;});
    $('zone-label').textContent=zone?zone.name:'校外区域';
    // 撤离指引：最近可用撤离点方位与距离
    if(G.state==='playing'){
      var near=Extraction.nearest(pp.pos.x,pp.pos.z,G);
      if(near.ex){
        $('eg-name').textContent=near.ex.name;
        $('eg-dist').textContent=Math.round(near.dist)+' m';
        // 相对朝向箭头（0=正前）
        var toEx=Math.atan2(near.ex.z-pp.pos.z,near.ex.x-pp.pos.x);
        var rel=toEx-(Math.PI/2-pp.yaw); // 前为 -Z 时 yaw=0
        $('eg-arrow').style.transform='rotate('+(-rel*180/Math.PI)+'deg)';
      }else{
        $('eg-name').textContent='等待开放';$('eg-dist').textContent='-- m';
      }
    }
  }
  function renderMinimap(){
    var c=$('minimap'),ctx=c.getContext('2d');
    World.drawMinimap(ctx,Player.p.pos.x,Player.p.pos.z,EnemyManager.getList(),DATA.MAP.extracts,null,Player.p.yaw);
  }
  function toastCompass(){
    var ex=Extraction.available(G);
    Toast.show('可用撤离点：'+(ex.length?ex.map(function(e){return e.name;}).join('、'):'暂无撤离点开放'));
  }

  // ---------- 移动端控制 ----------
  function bindMobile(){
    var P=window.PointerEvent;
    var stick=$('stick-base'),knob=$('stick-knob');
    var stickId=null,scx=0,scy=0,smax=44;
    function stickReset(){
      stickId=null;knob.style.transform='';
      Input.touch.moveX=0;Input.touch.moveY=0;Input.touch.sprint=false;
    }
    function stickDown(e){
      if(G.state!=='playing'||stickId!==null)return;
      e.preventDefault();
      stickId=e.pointerId;
      var r=stick.getBoundingClientRect();
      scx=r.left+r.width/2;scy=r.top+r.height/2;smax=Math.max(28,r.width*0.38);
      try{stick.setPointerCapture(e.pointerId);}catch(_){}
      stickMove(e);
    }
    function stickMove(e){
      if(e.pointerId!==stickId)return;
      e.preventDefault();
      var dx=e.clientX-scx,dy=e.clientY-scy;
      var d=Math.hypot(dx,dy);
      if(d>smax){dx=dx/d*smax;dy=dy/d*smax;d=smax;}
      knob.style.transform='translate('+dx.toFixed(1)+'px,'+dy.toFixed(1)+'px)';
      Input.touch.moveX=dx/smax;Input.touch.moveY=dy/smax;
      // 推满摇杆 = 冲刺（不额外占一个按钮）
      Input.touch.sprint=(d/smax)>=0.92;
    }
    if(P){
      stick.addEventListener('pointerdown',stickDown,{passive:false});
      stick.addEventListener('pointermove',stickMove,{passive:false});
      stick.addEventListener('pointerup',stickReset);
      stick.addEventListener('pointercancel',stickReset);
      stick.addEventListener('lostpointercapture',stickReset);
    }

    // 视角区：按 pointerId 跟踪，避免左手摇杆抢走右手视角（原 touches[0] 的经典 bug）
    var look=$('look-zone'),lookId=null,lx=0,ly=0;
    function lookDown(e){
      if(G.state!=='playing'||lookId!==null)return;
      e.preventDefault();lookId=e.pointerId;lx=e.clientX;ly=e.clientY;
      try{look.setPointerCapture(e.pointerId);}catch(_){}
    }
    function lookMove(e){
      if(e.pointerId!==lookId)return;
      e.preventDefault();
      var dx=e.clientX-lx,dy=e.clientY-ly;
      lx=e.clientX;ly=e.clientY;
      Input.touch.lookX+=dx*1.35;Input.touch.lookY+=dy*1.35;
    }
    function lookUp(e){if(e.pointerId===lookId)lookId=null;}
    if(P){
      look.addEventListener('pointerdown',lookDown,{passive:false});
      look.addEventListener('pointermove',lookMove,{passive:false});
      look.addEventListener('pointerup',lookUp);
      look.addEventListener('pointercancel',lookUp);
      look.addEventListener('lostpointercapture',lookUp);
    }

    // 通用按钮：按下即触发，抬起/取消都会清理，避免“卡住一直开火”
    function mbtn(id,on,off){
      var b=$(id);if(!b)return;
      b.addEventListener('pointerdown',function(e){
        if(G.state!=='playing'&&id!=='btn-pause')return;
        e.preventDefault();e.stopPropagation();
        b.classList.add('pressed');
        try{b.setPointerCapture(e.pointerId);}catch(_){}
        if(on)on();
      },{passive:false});
      function end(e){
        if(e)e.stopPropagation();
        b.classList.remove('pressed');
        if(off)off();
      }
      b.addEventListener('pointerup',end);
      b.addEventListener('pointercancel',end);
      b.addEventListener('lostpointercapture',function(){b.classList.remove('pressed');if(off)off();});
    }

    mbtn('btn-fire',function(){Input.touch.fire=true;Audio2.resume();},function(){Input.touch.fire=false;});
    mbtn('btn-ads',function(){
      Input.touch.ads=!Input.touch.ads;
      var b=$('btn-ads');if(b)b.classList.toggle('on',Input.touch.ads);
      Audio2.beep(Input.touch.ads?520:420,0.05,0.05);
    });
    mbtn('btn-reload',function(){Player.reload();});
    mbtn('btn-jump',function(){if(Player.p.onGround&&!Player.p.prone){Player.p.vy=6.2;Player.p.onGround=false;Audio2.step();}});
    mbtn('btn-stance',function(){
      var p=Player.p;
      if(!p.crouch&&!p.prone)p.crouch=true;
      else if(p.crouch){p.crouch=false;p.prone=true;}
      else {p.prone=false;p.crouch=false;}
      Audio2.beep(300,0.05,0.04);updateHUD();
    });
    mbtn('btn-interact',function(){
      Input.touch.interact=true;
      clearTimeout(mbtn._it);
      mbtn._it=setTimeout(function(){Input.touch.interact=false;},200);
    });

    // 辅助功能
    mbtn('btn-pause',function(){pause();});
    mbtn('btn-inventory',function(){openInventory();});
    mbtn('btn-med',function(){Player.useMed(API);});
    mbtn('btn-signal',function(){trySignal();});
    mbtn('btn-map',function(){openMap();});
    mbtn('btn-weapon',function(){
      var p=Player.p;
      if(!p.weapons||p.weapons.length<2){Toast.show('只有一把武器，去仓库配置副武器','bad');return;}
      Player.switchWeapon((p.activeSlot+1)%p.weapons.length);
    });
  }

  // ---------- 调试：暴露给测试 ----------
  function _debug(){
    return {
      startRaid:startRaid,endRaid:endRaid,pause:pause,resume:resume,openInventory:openInventory,
      trySignal:trySignal,closeTopPanel:closeTopPanel,openMap:openMap,openSkills:openSkills,
      getState:function(){return G.state;},
      getGame:function(){return G;},
      teleport:function(x,z){Player.p.pos.x=x;Player.p.pos.z=z;},
      killAll:function(){EnemyManager.getList().forEach(function(e){if(e.alive)e.die(API);});}
    };
  }

  API = {onEnemyKilled:onEnemyKilled,onPlayerDeath:onPlayerDeath,onPlayerDamaged:onPlayerDamaged,
    onHit:onHit,makeNoise:makeNoise,spawnImpact:spawnImpact,spawnTracer:spawnTracer,
    updateHUD:updateHUD,killfeed:killfeed,startRaid:startRaid,endRaid:endRaid,pause:pause,resume:resume,
    openInventory:openInventory,_debug:_debug,G:G};
  // 把状态字段镜像到 API，供 Player/EnemyManager/UI 通过同一对象访问
  ['inventory','enemies','noiseEvents','touchMode','gameTime','signalFired','extracting'].forEach(function(k){
    Object.defineProperty(API,k,{get:function(){return G[k];},set:function(v){G[k]=v;}});
  });

  document.addEventListener('DOMContentLoaded',boot);

  return API;
})();
