# 美术资产源文件

`build_assets.py` 用 Blender 4.5 生成游戏用的低模 GLB：

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b -P art_src/build_assets.py
```

输出到 `assets/models/`。改完脚本后同时更新浏览器缓存版本（`?v=` 或强刷）。

## 资产与体积

| 文件 | 用途 | 大小 |
|---|---|---|
| weapon_pistol.glb | 第一人称手枪 | ~104 KB |
| weapon_rifle.glb | 第一人称步枪 | ~218 KB |
| weapon_sniper.glb | 第一人称狙击枪 | ~170 KB |
| enemy_soldier.glb | 敌兵 | ~257 KB |
| crate_wood.glb | 木箱 / 搜刮容器 | ~61 KB |
| locker_metal.glb | 铁柜 / 搜刮容器 | ~68 KB |
| car_wreck.glb | 废弃车辆 | ~115 KB |
| barrel_rust.glb | 油桶 | ~29 KB |

合计约 1.0 MB，单文件最大约 257 KB，属于普通 Git 合理范围；**不提交** `.blend`、预览视频等大文件。
Git LFS 在 GitHub Pages 上会返回指针文件、GLB 无法解析，所以这些小 GLB 不走 LFS；将来若加入
4K 贴图/动画/音源等大文件，再单独放 GitHub Releases（或本地 CDN），不塞进仓库。
