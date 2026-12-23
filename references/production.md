# 行为科普制作参考

## 拆解参考片与模型验收

先记录参考片各段的时长和占比、同屏分栏方式、人物与道具的相对位置、动作开始与接触的时间点，以及每个动作对应的拟音。保存原片链接与实际使用素材的来源、作者和许可，不把参考片画面直接带入新片。本案例的主要拍点包括 0.80、1.28 秒的两次咳嗽，2.90 秒抓杆，9.20 秒三栏同拍，11.00 秒定格，26.96 秒车厢握杆，以及 32.15 秒结尾接触。

模型先做同尺寸的正面、侧面、背面和四分之三视角图，再逐项比较表情、材质层次、人体轮廓与轮廓光、手指关节，最后检查手指和杆体是否真实接触。动作预览按站立、抬手、抓握、松开和回位的时间顺序查看，发现穿模、漂浮标注或手掌挡住握柄时先修正人物或机位，再渲染全片。

## 两个已验证入口

独立示例“上车先握稳扶杆”由 `workflow/example_config.json` 配置。修改标题、主字幕、强调色和 3.5–12 秒时长后，在案例根目录运行 `node workflow/example_render.cjs preview 2.2` 看画面，再运行 `node workflow/example_render.cjs render` 导出。渲染器先加载 GLB，初始化失败会报错，不应交付空镜头。录音和咳嗽粒子不参与此例。

该示例默认使用 `propType=door_grip`，在银色扶杆上绘制黄色防滑握柄、两端固定座与螺钉，始终由演员返回的扶杆接触点定位并位于人物手后方。`accent` 改变界面与握柄主题色，若希望分开指定则加入 `propColor`；改为 `propType=plain_rail` 可去掉握柄。预设 `stand_reach_grip_settle` 按站立、伸手、抓握、站稳依次推进，切换 `preset` 为 `turn_away`、`cover_palm`、`cover_elbow`、`interact` 或 `expression` 可复用转身、遮挡、互动和表情动作，函数在 `workflow/action_presets.js`。例如需要“进入车厢回头示意”，设置 `"preset":"turn_away"`、`"propType":"plain_rail"` 并改标题和字幕。左右机位在 `workflow/example_stage.js` 的 `layeredActor` 调用处指定为 `body`、`hand` 或 `close`，新增道具可复制 `railWithGrip` 并让它使用 `anchors.contact` 定位。动作函数输出 `actor` 参数，包含 `turn`、`raise`、`grab`、`next`、`thumb`、`mood` 和 `mode`。例如肘窝遮挡使用 `mode:'elbow'` 和逐渐增至 1 的 `raise`，转身使用逐渐增至 1 的 `turn`。在脱离咳嗽主题的短片里不加载咳嗽声与橙色颗粒。

咳嗽案例以 `index.html` 离线拖动预览。`node render.cjs preview 9.2 11.6 18.7 26.96 32.95` 导出重点预览帧，`node render.cjs render` 生成 33.600 秒、60 帧的无声画面，随后与 `audio/mix.wav` 混流。`node render.cjs gallery` 导出正面、侧面、背面、四分之三和手部细节。`node storyboard.cjs` 从实际成片抽取六段联系表。

## 咳嗽案例的可修改结构

现有六段分别是 0–4.1 秒的习惯动作，4.1–8.4 秒的粒子追踪，8.4–12.1 秒的三栏同步对照，12.1–25 秒的五步动作，25–29.2 秒的车厢接触，29.2–33.6 秒的首尾呼应。分屏位置、粒子、波形、字体、中文主字幕及英文短标注在 `stage.js`。全身、侧面、手部、扶杆、垃圾桶和洗手机位由 `actor.js` 统一返回。可换成别的行为，但应重新设计字幕和动作时点，让所见变化和音效相符。

人物渲染前调用 `prepareActor()`，然后使用同步的 `createActor()`。演员接收 `view`、`mode`、`t`、`raise`、`breath`、`cough`、`grab`、`exit`、`next`、`turn`、`thumb`、`progress` 等数值参数。每帧由骨骼和对象地标投影返回 `mouth`、`palm`、`elbow`、`pole`、`contact`、`airOrigin`、`tissue`，让标线和示意粒子跟随位置。动作示意应保持骨骼长度不变。

## 逐镜验收

先看正、侧、背、斜侧、脸和手的静帧，再看动作过渡。重点核对手是否绕住道具、肘窝是否覆盖口鼻、纸巾是否落进桶内、双手洗手是否入框，以及人物离场后标记是否保持在接触处。整片导出后使用 ffprobe 核对 1920×1080、60fps、帧数和音轨，再完整解码并抽查每个段落的首尾帧和切点。画面、声音、可播、通过技术检查与创意认可分别记录。

可运行 `python scripts/check_export.py <视频.mp4> --duration 33.6 --fps 60 --size 1920x1080 --audio required --json <报告.json> --cuts 4.1,8.4,12.1,25,29.2 --qa-dir <新QA目录>` 自动校验真实首末帧、完整解码及黑帧并导出切点前后帧，无声行为示例使用 `--audio absent`。

涉及医学或安全建议时核对当前可靠资料。示意粒子不呈现未经测量的病毒量、传播概率或精准距离。音乐、录音和其他素材使用许可按当前项目核对，不沿用别的作品的授权结论。
