# 咳嗽模拟实验室 V3 制作源码

本目录生成 33.6 秒、1920×1080、60 帧的本地动画。人物在 Blender 4.5.12 制作，源文件为 `model/actor.blend`，可重跑的建模脚本为 `model/build_actor.py`，GLB 为 `model/actor.glb`。Three.js 从 GLB 骨骼计算每帧姿势。音轨使用一条公共领域的真实咳嗽录音，其他拟音为原创非音乐音效，无配乐、无旁白。橙点表示呼吸道分泌物的视觉示意，不代表病毒数量、传播距离或感染概率。

## 本地制作

在本目录执行以下命令。

```powershell
python -X utf8 audio/make_audio.py
node render.cjs preview 0 3.2 9.7 11.4 18.3 26.8 33.4
node render.cjs gallery
node render.cjs render
ffmpeg -nostdin -n -i silent.mp4 -i audio/mix.wav -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -ar 48000 -movflags +faststart 咳嗽模拟实验室_成片.mp4
```

预览帧写入 `qa/preview/frame_毫秒.jpg`。播放 `index.html` 可拖动时间轴并同步试听音效。页面始终从本地读取文件。

`node render.cjs gallery` 从同一模型与骨骼导出正面、侧面、背面、斜侧以及手部细节图，写入 `delivery/蓝色教学人偶_模型细节.png`。全片播放器在 GLB 加载完成后才开放画面与拖动操作，模型缺失或骨骼不符会立即报错。

`node workflow/compare.cjs <参考原片MP4> <V2成片MP4> <V3成片MP4> <输出PNG>` 从三个实际视频分别抽取 0 秒和 33.15 秒，生成相同尺寸的三列两行人物比较图。脚本不使用原片作成片素材，只对照造型和姿态。

`workflow/example_config.json` 是独立行为示例“上车先握稳扶杆”的配置，可编辑标题、字幕、强调色、3.5–12 秒时长、`preset` 动作和 `propType` 道具。`workflow/action_presets.js` 包含站立到抓握、转身、遮挡、互动和表情预设。默认画面有黄色防滑握柄和两端固定座，握柄颜色跟随强调色，可用 `propColor` 单独设置。运行 `node workflow/example_render.cjs preview 2.2` 预览，再运行 `node workflow/example_render.cjs render` 导出独立视频。该示例没有咳嗽、橙色颗粒和咳嗽音效。`workflow/SKILL.md` 和配套脚本可由项目所有者打包为独立的 `$kepu-behavior` 技能。

工程已附带 `bundle.js` 和 `audio/mix.wav`。解压整个目录后，直接在 Chrome 中离线打开 `index.html` 即可播放和拖动，无需重建依赖。制作新画面时才需要执行下面的依赖恢复与导出步骤。

用 `node storyboard.cjs 咳嗽模拟实验室_成片.mp4 六段分镜.png` 可从实际成片抽取六段各一帧，生成两列三行、带中文标题和时间条的联系表。默认取 1.8、7.3、10.85、20.7、28.32、32.95 秒。需要调整抽帧时，在 PowerShell 先设置 `$env:TIMES='1.8,7.3,10.85,20.7,28.32,32.95'` 再运行命令。每格保留完整视频画面，画面之外单独绘制标题。

可按整帧区间单独渲染，如 `node render.cjs render --start-frame 504 --end-frame 726`。起点包含、终点不包含，全片是 0～2015 帧。分段文件带起止帧编号。脚本遇到浏览器错误、缺帧或编码失败时立即报错，输出渲染进度。

本机已验证的依赖版本为 Three.js 0.187.0、esbuild 0.28.2、Playwright Core 1.63.0，精确版本写在 `package.json`。需要重建时，在本目录执行 `npm install`，另需 Chrome、ffmpeg、Python、numpy、scipy。`render.cjs` 和 `storyboard.cjs` 优先查本目录 `node_modules`，然后查 `E:/astra_test/CitrusRush/node_modules`。独立行为示例仅从当前目录的 `node_modules` 或显式指定的 `BEHAVIOR_NODE_MODULES` 查找依赖，不需要咳嗽项目的绝对路径。Chrome 不在默认路径时设置环境变量 `CHROME_PATH` 为实际 `chrome.exe` 路径。已有源码依赖、音频和 `bundle.js` 后，预览与导出阶段无需联网。

音效由 `audio/make_audio.py` 生成，保留环境声、人物与接触拟音、界面反馈三个独立音轨及 `mix.wav`。`wave.json` 由实际混音每秒采样 240 点供动画波形使用。三次握杆的触碰音分别位于 2.90、26.96、32.15 秒，最后一次与 32.35 秒的确认音分开。混音为 48 kHz 立体声、33.600 秒，实际响度和真峰值在重新生成时由脚本报告。

真实咳嗽来源为 Wikimedia Commons 上 ezwa 的 [Cough -1](https://commons.wikimedia.org/wiki/File:Cough_1.ogg)，许可为 public domain，核验日期为 2026-12-22，无需署名。工程内文件为 `audio/Cough_1.ogg`，只使用其中 2.330–2.630 秒、4.497–4.820 秒、5.641–5.940 秒的三个单咳片段，交替放在画面咳嗽时刻。转场、界面和车厢音效均由本地脚本原创制作。

## 画面时间轴与医学说明

成片依次为 0–4.1 秒习惯动作、4.1–8.4 秒追踪飞沫、8.4–12.1 秒三种姿势同步对照、12.1–25 秒遮挡演示、25–29.2 秒扶手接触对照、29.2–33.6 秒回到开场。主要画面动作与音效拍点在 2.90、9.20、11.00、17.20、20.55、26.96、32.15 和 32.35 秒。

手上与扶杆上的橙色标记只演示分泌物可能经接触移动的路线，不表示实际病毒数量，也不表示接触后必然感染。遮住口鼻、弃用纸巾、及时清洁双手的建议依据是[美国疾控中心呼吸道卫生指南](https://www.cdc.gov/respiratory-viruses/prevention/hygiene.html)和[烟台市政府刊载的《咳嗽有礼仪，洗手有方法》](https://www.yantai.gov.cn/art/2023/12/13/art_86866_3170076.html)。
