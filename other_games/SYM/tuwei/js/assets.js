/* ===================================================================
 * assets.js — Blender 低模资产加载（GLB），失败自动回退程序化模型
 * =================================================================== */
var Assets = (function(){
  var LIST={
    pistol:'assets/models/weapon_pistol.glb',
    rifle:'assets/models/weapon_rifle.glb',
    sniper:'assets/models/weapon_sniper.glb',
    soldier:'assets/models/enemy_soldier.glb',
    crate:'assets/models/crate_wood.glb',
    locker:'assets/models/locker_metal.glb',
    car:'assets/models/car_wreck.glb',
    barrel:'assets/models/barrel_rust.glb'
  };
  var models={}, ready=false, started=false, doneCb=null, loaded=0, total=0, timer=null;
  // 统一的美术色板（按 sRGB 写，进引擎转线性），避免 Blender/GLTF 线性值发白
  var PALETTE={
    Uniform:0x4a5a44, Vest:0x2f352c, Helmet:0x3a4238, Boots:0x1b1c19, Skin:0x8a6a50,
    Gunmetal:0x2b2f2c, Polymer:0x353a32, Accent:0x6b5b3a, Metal:0x4a4f48,
    Wood:0x6b4c2c, Rust:0x5a3a26, Glass:0x162c34, Tire:0x141414,
    Lamp:0xffe6a8, Lens:0x2a5a66, Glove:0x23261f, Sleeve:0x3a4433
  };
  function fixMaterials(root){
    root.traverse(function(o){
      if(!o.isMesh||!o.material)return;
      var mats=Array.isArray(o.material)?o.material:[o.material];
      mats.forEach(function(m){
        var hex=PALETTE[m.name];
        if(hex===undefined)return;
        m.color.setHex(hex).convertSRGBToLinear();
        if(m.name==='Lamp'){m.emissive.setHex(0xffd98a).convertSRGBToLinear();m.emissiveIntensity=0.9;}
        if(m.name==='Lens'){m.emissive.setHex(0x123a44).convertSRGBToLinear();m.emissiveIntensity=0.35;}
      });
    });
  }

  function finish(){
    if(ready)return;
    ready=true;
    if(timer){clearTimeout(timer);timer=null;}
    var cb=doneCb;doneCb=null;
    if(cb)cb();
  }
  function load(cb){
    if(ready){if(cb)cb();return;}
    if(started){doneCb=cb;return;}
    started=true;doneCb=cb;
    // 直接双击打开（file://）时 XHR 会被 CORS 拦，直接用程序化模型
    if(location.protocol==='file:'||typeof THREE==='undefined'||!THREE.GLTFLoader){
      setTimeout(finish,0);return;
    }
    var loader=new THREE.GLTFLoader();
    var keys=Object.keys(LIST);
    total=keys.length;loaded=0;
    keys.forEach(function(k){
      loader.load(LIST[k],function(gltf){
        var scene=gltf.scene;
        fixMaterials(scene);
        scene.traverse(function(o){
          if(!o.isMesh)return;
          o.castShadow=false;o.receiveShadow=false;
          if(o.material){
            // 共享材质在 clone 时会被按需复制；这里只统一渲染面
            o.material.side=THREE.FrontSide;
          }
        });
        models[k]=scene;loaded++;
        if(loaded>=total)finish();
      },undefined,function(err){
        console.warn('[assets] 载入失败，使用程序化回退：',k,err&&err.message);
        loaded++;
        if(loaded>=total)finish();
      });
    });
    // 网络慢时不阻塞开局
    timer=setTimeout(finish,12000);
  }
  function get(k,cloneMat){
    if(!models[k])return null;
    var c=models[k].clone(true);
    if(cloneMat)c.traverse(function(o){if(o.isMesh&&o.material)o.material=o.material.clone();});
    return c;
  }
  function has(k){return !!models[k];}
  function count(){return loaded;}
  return {load:load,get:get,has:has,count:count,list:LIST};
})();
