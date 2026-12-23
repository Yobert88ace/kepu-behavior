---
name: kepu-behavior
description: 用可编辑蓝色教学人偶制作行为动作科普动画。适合咳嗽、扶杆、洗手等需要人物姿势、道具接触和分屏对比的短视频，不用于单纯文案写作或器官剖面视频。
---

# 行为科普动画

制作时先确定一个观众能看懂的行为问题，并把动作的起点、接触、变化和结果落到具体镜头。保留有趣的节奏和清晰的视觉证据。蓝色教学人偶使用 Blender 可编辑源文件和同源 GLB，镜头和字幕由离线 Three.js 项目渲染。

可从本技能的母版开始。在空目录运行 `python scripts/init_project.py example <新目录>` 可生成独立的“上车先握稳扶杆”示例。运行 `python scripts/init_project.py cough <新目录>` 可复制完整六段咳嗽案例。示例在 `workflow/example_config.json` 修改题目、字幕、颜色、时长、`propType` 道具和 `preset` 动作，预设实现见 `workflow/action_presets.js`，再执行 `npm install` 和 `node workflow/example_render.cjs render`。克隆案例时按任务改角色动作与镜头文案，保留必要的事实核验。

镜头、动作参数、制作命令和验收见 [制作参考](references/production.md)。修改角色外观或骨骼时，从 `model/actor.blend` 与建模脚本开始，导出 `model/actor.glb` 后同步检查全部镜头。输出要能真实解码，并回看接触、遮挡和切点。视觉橙点只表示原理示意，不自动代表病原体数量或风险比例。

成片质检运行 `python scripts/check_export.py <视频.mp4> --duration 33.6 --fps 60 --size 1920x1080 --audio required`，无声示例改用 `--audio absent`，可加 `--json <报告.json> --cuts 4.1,8.4 --qa-dir <新QA目录>` 保存报告与真实切点前后帧。

尊重当前任务关于参考片、声音、素材许可和发布权限的指示。工作区有更具体的视频规则时继续适用，母版不会扩大对账号、购买或发布的授权。
